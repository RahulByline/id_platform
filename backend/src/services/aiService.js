/**
 * AI Service - Supports Gemini API and Ollama
 * Uses AI_PROVIDER, AI_API_KEY from environment or DB settings (AI Management)
 * Never exposes API key to frontend - all AI calls from backend only
 */

import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';
import { getRuntimeAiConfig, buildSystemPromptFromSettings } from './aiConfigService.js';
import { recordGeminiUsage } from './aiUsageService.js';

const AI_TIMEOUT = config.ai?.timeout || 60000;
const MAX_RETRIES = config.ai?.maxRetries || 2;

const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

function isOllamaGenerateEndpoint(url) {
  if (!url) return false;
  const path = new URL(url, 'http://localhost').pathname;
  return path.endsWith('/generate') || path.endsWith('/generate/');
}

function getMockResponse(stage) {
  const stageKey = (stage || '').replace(/-/g, '_');
  if (stageKey === 'parameters_suggest') {
    return { text: 'Mock AI suggestion for this field. Enable real AI by setting AI_API_URL.', json: null };
  }
  const mockJson = {
    content_brief: {
      topicSummary: 'Mock content summary for testing when AI is unavailable.',
      keyThemes: ['Theme 1', 'Theme 2', 'Theme 3'],
      complexityLevel: 'Intermediate',
      seatTimeEstimate: '~45 mins',
      structuralAssessment: 'Mock assessment',
      identifiedGaps: [],
      smeDependencyFlags: [],
      toneStyle: 'Professional',
    },
    outline: {
      modules: [
        { moduleNo: 1, title: 'Introduction', description: 'Overview', learningObjectives: ['Learn basics'], seatTimeMinutes: 15, assessmentType: 'Quiz', topics: [{ topicNo: 1, title: 'Welcome', keyLearningPoints: ['Point 1'], suggestedActivity: 'Discussion', sourceReference: null, gapFlag: null }] },
      ],
    },
    idd: {
      projectOverview: 'Mock IDD project overview.',
      learningArchitecture: 'Mock learning architecture.',
      instructionalStrategy: 'Mock instructional strategy.',
    },
    mockup_spec: { spec: {}, promptText: 'Mock visual prompt' },
  };
  const json = mockJson[stageKey] || mockJson.content_brief;
  const text = typeof json === 'string' ? json : JSON.stringify(json);
  return { text, json: typeof json === 'object' ? json : null };
}

export async function generateContent(prompt, context = {}, stage = 'unknown', options = {}) {
  const runtimeConfig = await getRuntimeAiConfig();
  const customSystemPrompt = buildSystemPromptFromSettings(runtimeConfig);
  const systemPrompt = options.systemPrompt ?? (customSystemPrompt || getDefaultSystemPrompt());
  const { temperature = 0.7, maxTokens = 4096 } = options;

  if (runtimeConfig.mockMode || config.ai?.mockMode) {
    logger.warn('AI mock mode - returning synthetic response for stage:', stage);
    return getMockResponse(stage);
  }

  const useGemini = runtimeConfig.provider === 'gemini';
  if (useGemini) {
    if (!runtimeConfig.apiKey) {
      throw new Error('Gemini API requires AI_API_KEY. Configure it in AI Management or environment.');
    }
    const result = await callGeminiApi(
      prompt,
      context,
      systemPrompt,
      temperature,
      maxTokens,
      stage,
      options,
      runtimeConfig
    );
    if (result.usage) {
      await recordGeminiUsage({
        model: result.usage.model,
        promptTokenCount: result.usage.promptTokenCount,
        candidatesTokenCount: result.usage.candidatesTokenCount,
        totalTokenCount: result.usage.totalTokenCount,
        stageName: stage,
      });
    }
    return { text: result.text, json: result.json, usage: result.usage };
  }

  // Ollama / custom endpoint
  if (!runtimeConfig.apiUrl) {
    logger.warn('AI API not configured - AI_API_URL required for Ollama');
    throw new Error('AI service not configured. Set API URL in AI Management or use provider=gemini.');
  }

  const userContent = buildUserMessage(prompt, context);
  const useOllamaFormat = isOllamaGenerateEndpoint(runtimeConfig.apiUrl);
  const modelName = options.model || runtimeConfig.model || 'default';
  const body = useOllamaFormat
    ? {
        model: modelName,
        prompt: userContent,
        system: systemPrompt,
        stream: false,
        options: { temperature, num_predict: maxTokens },
      }
    : {
        model: modelName,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent },
        ],
        temperature,
        max_tokens: maxTokens,
      };

  const headers = {
    'Content-Type': 'application/json',
    ...(runtimeConfig.apiKey && {
      Authorization: `Bearer ${runtimeConfig.apiKey}`,
      'X-API-Key': runtimeConfig.apiKey,
    }),
  };

  let lastError;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), runtimeConfig.timeout || AI_TIMEOUT);

      const response = await fetch(runtimeConfig.apiUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errText = await response.text();
        logger.error(`AI API error ${response.status} for stage ${stage}:`, errText?.slice(0, 200));
        throw new Error(`AI API error: ${response.status} - ${errText?.slice(0, 100)}`);
      }

      const data = await response.json();
      const text =
        (useOllamaFormat && data.response) ||
        data.choices?.[0]?.message?.content ||
        data.content?.[0]?.text ||
        data.output?.text ||
        (typeof data.text === 'string' ? data.text : null);

      if (!text) throw new Error('No content in AI response');
      const parsed = tryParseJson(text);
      return { text, json: parsed };
    } catch (err) {
      lastError = err;
      if (attempt < MAX_RETRIES) {
        logger.warn(`AI request failed (attempt ${attempt + 1}), retrying...`);
        await sleep(1000 * (attempt + 1));
      }
    }
  }

  logger.error('AI generation failed after retries:', lastError?.message);
  throw lastError || new Error('AI generation failed');
}

async function callGeminiApi(prompt, context, systemPrompt, temperature, maxTokens, stage, options, runtimeConfig) {
  const userContent = buildUserMessage(prompt, context);
  const modelName = options.model || runtimeConfig?.model || config.ai?.model || 'gemini-1.5-flash';
  const apiKey = runtimeConfig?.apiKey || config.ai?.apiKey;
  const url = `${GEMINI_BASE_URL}/${modelName}:generateContent?key=${apiKey}`;

  const body = {
    contents: [{ parts: [{ text: userContent }] }],
    systemInstruction: { parts: [{ text: systemPrompt }] },
    generationConfig: {
      temperature,
      maxOutputTokens: maxTokens,
      topP: 0.95,
      topK: 40,
    },
  };

  let lastError;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), AI_TIMEOUT);

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errText = await response.text();
        logger.error(`Gemini API error ${response.status} for stage ${stage}:`, errText?.slice(0, 200));
        throw new Error(`Gemini API error: ${response.status} - ${errText?.slice(0, 100)}`);
      }

      const data = await response.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;

      if (!text) {
        const blockReason = data.promptFeedback?.blockReason || 'Unknown';
        throw new Error(`Gemini returned no text. Block reason: ${blockReason}`);
      }

      const parsed = tryParseJson(text);
      const um = data.usageMetadata || {};
      const promptTokenCount = Number(um.promptTokenCount) || 0;
      const candidatesTokenCount = Number(um.candidatesTokenCount) || 0;
      const thoughtsTokenCount = Number(um.thoughtsTokenCount) || 0;
      let totalTokenCount = Number(um.totalTokenCount) || 0;
      if (!totalTokenCount && (promptTokenCount || candidatesTokenCount || thoughtsTokenCount)) {
        totalTokenCount = promptTokenCount + candidatesTokenCount + thoughtsTokenCount;
      }

      const usage = {
        model: modelName,
        promptTokenCount,
        candidatesTokenCount,
        totalTokenCount,
        thoughtsTokenCount,
        cachedContentTokenCount: Number(um.cachedContentTokenCount) || 0,
      };

      return { text, json: parsed, usage };
    } catch (err) {
      lastError = err;
      if (attempt < MAX_RETRIES) {
        logger.warn(`Gemini request failed (attempt ${attempt + 1}), retrying...`);
        await sleep(1000 * (attempt + 1));
      }
    }
  }

  logger.error('Gemini generation failed after retries:', lastError?.message);
  throw lastError || new Error('AI generation failed');
}

function getDefaultSystemPrompt() {
  return `You are an expert instructional designer. Respond in structured JSON when possible.
Format responses clearly. For JSON, use valid JSON only, no markdown code blocks.
Be concise and professional.`;
}

function buildUserMessage(prompt, context) {
  if (Object.keys(context).length === 0) return prompt;
  return `${prompt}\n\nContext:\n${JSON.stringify(context, null, 2)}`;
}

function tryParseJson(text) {
  if (text == null) return null;
  const cleaned = String(text).replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
  if (!cleaned) return null;

  const direct = cleaned.trim();
  // Fast path: direct JSON parse.
  if ((direct.startsWith('{') && direct.endsWith('}')) || (direct.startsWith('[') && direct.endsWith(']'))) {
    try {
      return JSON.parse(direct);
    } catch {
      // Fall through to extraction.
    }
  }

  // Fallback: extract the first top-level JSON object/array substring.
  const firstBrace = direct.indexOf('{');
  const lastBrace = direct.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    const candidate = direct.slice(firstBrace, lastBrace + 1);
    try {
      return JSON.parse(candidate);
    } catch {
      // ignore
    }
  }

  const firstBracket = direct.indexOf('[');
  const lastBracket = direct.lastIndexOf(']');
  if (firstBracket !== -1 && lastBracket !== -1 && lastBracket > firstBracket) {
    const candidate = direct.slice(firstBracket, lastBracket + 1);
    try {
      return JSON.parse(candidate);
    } catch {
      // ignore
    }
  }

  return null;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// --- Stage-specific prompt builders ---

export function buildContentBriefPrompt(corpusText, fileNames = [], guidance = {}, options = {}) {
  const raw = String(corpusText || '');
  // Keep much more context for multi-file analysis while protecting request size.
  // Important: when very large, truncate per-file blocks so Gemini still sees *every* uploaded source file.
  const MAX_CORPUS_CHARS = 240000;
  const limitBySourceBlocks = (text, maxChars) => {
    if (text.length <= maxChars) return text;

    // Match our corpus marker format: "===== SOURCE FILE: <name> ====="
    const markerRe = /===== SOURCE FILE:\s*([^=]+?)\s*=====\s*/g;
    const matches = [];
    let m;
    while ((m = markerRe.exec(text)) !== null) {
      matches.push({ index: m.index, name: String(m[1] || '').trim() });
    }

    if (matches.length <= 1) {
      // Fallback: preserve head/tail if markers are missing/unparseable.
      const head = text.slice(0, Math.floor(maxChars * 0.7));
      const tail = text.slice(-Math.floor(maxChars * 0.3));
      return `${head}\n\n[... CONTENT TRUNCATED FOR TOKEN LIMIT ...]\n\n${tail}`;
    }

    // Slice the full blocks (from marker to next marker) then allocate budget per block.
    const blocks = matches.map((mm, i) => {
      const start = mm.index;
      const end = i + 1 < matches.length ? matches[i + 1].index : text.length;
      return text.slice(start, end).trim();
    });

    const perBlockBudget = Math.max(5000, Math.floor(maxChars / blocks.length));
    const limitedBlocks = blocks.map((b) => {
      if (b.length <= perBlockBudget) return b;
      const head = b.slice(0, Math.floor(perBlockBudget * 0.7));
      const tail = b.slice(-Math.floor(perBlockBudget * 0.3));
      return `${head}\n\n[... SOURCE FILE CONTENT TRUNCATED ...]\n\n${tail}`;
    });

    return limitedBlocks.join('\n\n');
  };

  const limitedCorpus = limitBySourceBlocks(raw, MAX_CORPUS_CHARS);

  const guidelines = String(guidance?.uploadGuidelines || '').trim();
  const requiredData = String(guidance?.requiredData || '').trim();
  const instructionCorpusRaw = String(options?.instructionCorpus || '').trim();
  const instructionSourceFiles = Array.isArray(options?.instructionSourceFiles)
    ? options.instructionSourceFiles
    : [];

  let instructionCorpus = instructionCorpusRaw;
  if (instructionCorpus.length > 40000) {
    instructionCorpus = instructionCorpus.slice(0, 40000);
  }

  return `Analyze the following instructional content corpus and generate a structured Content Brief.

Content source files (facts must come only from these): ${fileNames.join(', ') || 'Unknown'}
Instruction/guideline files (constraints only): ${instructionSourceFiles.join(', ') || 'None'}

Uploader guidelines (must follow if provided):
${guidelines || 'None provided'}

Required data points to extract/check:
${requiredData || 'None provided'}

Content corpus:
---
${limitedCorpus || 'No content'}
---

Instruction corpus (use only for rules/style/format; not for factual content):
---
${instructionCorpus || 'None provided'}
---

CRITICAL QUALITY RULES:
- Use ONLY facts present in the CONTENT corpus. Do not invent details.
- Use instruction corpus only for constraints/style/guidance, never as factual source.
- Merge and reconcile information across content source files only.
- If information is missing or conflicting, explicitly say so.
- Coverage: Use EVERY content source file you were given (do not ignore any source file section). If a file section contains no extracted content, do not infer facts from it; explicitly note that extraction was unavailable.
- Prefer specific, evidence-based points over generic statements.
- Respect the uploader guidelines and required data list above when producing the brief.

Respond with a JSON object containing:
- topicSummary: string (5-7 sentence detailed summary). Must reflect the combined scope across ALL provided content source files.
- keyThemes: string[] (6-12 key themes). Each theme must be specific and derived from the content excerpts.
- complexityLevel: string (e.g. "Beginner", "Intermediate", "Advanced")
- seatTimeEstimate: string (e.g. "~45 mins")
- structuralAssessment: string (1-2 paragraphs). Describe the source structure/flow and how the corpus is organized across files.
- identifiedGaps: array of { type: "content"|"sme"|"legal", text: string }
- smeDependencyFlags: string[] (items needing SME input)
- toneStyle: string (tone of source material)

Return ONLY valid JSON, no other text.`;
}

export function buildProjectParametersSuggestionPrompt(section, contentBrief, existingParams = {}) {
  return `As an instructional designer, suggest content for the Project Parameters form.

Section: ${section}
Content Brief summary: ${contentBrief?.topicSummary || 'N/A'}
Key themes: ${JSON.stringify(contentBrief?.keyThemesJson || [])}

Existing parameters (for context): ${JSON.stringify(existingParams)}

Generate a concise, professional suggestion for the "${section}" field.

FORMAT REQUIREMENTS (VERY IMPORTANT):
- Return PLAIN TEXT only (no markdown, no lists, no tables).
- Do NOT use "*" bullets or any single-star list formatting.
- If you need emphasis, use ONLY "**bold**" markers (double-asterisk). Never use single "*".
- Avoid any symbols like "•", "-" at the start of lines; use regular paragraphs and line breaks.
- Return 1-3 short paragraphs.

Return plain text only.`;
}

export function buildContentOutlinePrompt(contentBrief, projectParams, moduleCount = 4) {
  const num = Math.min(8, Math.max(2, moduleCount || 4));
  return `Create a detailed content outline for an instructional design project.

Content Brief: ${JSON.stringify(contentBrief, null, 2)}
Project Parameters: ${JSON.stringify(projectParams, null, 2)}

IMPORTANT: Generate exactly ${num} modules. The "modules" array must contain exactly ${num} module objects.

Respond with a JSON object:
{
  "modules": [
    {
      "moduleNo": 1,
      "title": "string",
      "description": "string (3-5 sentences, specific to the module scope and derived from the content brief themes)",
      "learningObjectives": ["string (4-6 items, each objective should be measurable and action-oriented; no markdown)"],
      "seatTimeMinutes": number (integer, reasonable split across modules; sum can be approximate),
      "assessmentType": "string (e.g., scenario-based check, short quiz, practical walkthrough; explain what is assessed in 1 sentence)",
      "topics": [
        {
          "topicNo": 1,
          "title": "string (topic title should be specific and not generic)",
          "keyLearningPoints": ["string (6-10 items; each item should be a detailed learning point, not just a phrase; no markdown)"],
          "suggestedActivity": "string (1-2 sentences describing a learner activity that reinforces the topic; include a small time estimate like '10-15 mins')",
          "sourceReference": "string (derive from the content brief themes; if structuralAssessment mentions a missing area, reference that theme rather than inventing file names)",
          "gapFlag": "string or null (when identified_gaps_json indicates missing content for this area, set gapFlag to a short label; otherwise null)"
        }
      ]
    }
  ]
}

DEEP DETAIL REQUIREMENTS:
1. Use contentBrief.keyThemesJson and structuralAssessment as your primary guide for depth. Do not invent facts that are not implied by the brief content.
2. If contentBrief.identifiedGapsJson is present, incorporate those gaps into the most relevant topics by adding learning points that cover 'what learners should learn to compensate for missing details' and/or explicitly flag gapFlag.
3. Make module descriptions and topic keyLearningPoints substantially longer than a basic outline; treat this as a blueprint for writing content later.
4. Never use markdown, bullet markers (*, -, •) inside strings.

Return ONLY valid JSON.`;
}

export function buildIDDPrompt(contentBrief, projectParams, outline) {
  return `Create a highly detailed Instructional Design Document (IDD) based on:

Content Brief: ${JSON.stringify(contentBrief, null, 2)}
Project Parameters: ${JSON.stringify(projectParams, null, 2)}
Content Outline: ${JSON.stringify(outline, null, 2)}

DEPTH + ACCURACY REQUIREMENTS:
1) Use the Content Outline as the source-of-truth structure (module count, topic titles, and their scope). Do not change its structure.
2) Use Project Parameters to tailor audience, tone, delivery modality, language/locale, and constraints.
3) Use Content Brief to ground scope, complexity, themes, and known gaps. Do not invent factual details not supported by these inputs.
4) Be detailed. This IDD should be ready to hand off to an instructional designer/developer without rework.
5) Output MUST be valid JSON only (no markdown fences, no extra text).

Respond with a JSON object containing EXACTLY these keys:
{
  "projectOverview": "string (10-18 lines; use plain text with newlines; include audience, business context, learning goal, constraints, delivery assumptions, seat time summary)",
  "learningArchitecture": [
    {
      "module": "string (Module X: Title)",
      "duration": "string (e.g. '25 mins')",
      "description": "string (5-8 sentences; include what is taught + how it is taught + where activities/assignments/quizzes appear + wrap-up/revision approach)"
    }
  ],
  "instructionalStrategy": [
    {
      "module": "string (Module X: Title)",
      "strategy": "string (8-14 sentences; include pedagogy, practice strategy, feedback, scenario use, assessment approach, accessibility considerations, and how wrap-up/revision is handled)"
    }
  ],
  "learnerJourneyMap": {
    "overview": "string (6-10 sentences describing the learner journey end-to-end)",
    "stages": [
      {
        "stage": "string (e.g. 'Onboarding', 'Practice', 'Application', 'Wrap-up')",
        "learnerActions": ["string (3-6 items)"],
        "systemResponses": ["string (3-6 items)"],
        "evidenceOfLearning": ["string (2-5 items)"]
      }
    ]
  },
  "assessmentBlueprint": [
    {
      "module": "string (Module X: Title)",
      "topic": "string (topic title from outline or 'Module wrap-up')",
      "objective": "string (measurable objective aligned to outline)",
      "questionType": "string (MCQ|MSQ|True/False|Scenario|Matching|Short Answer|Checklist)",
      "bloomLevel": "string (Remember|Understand|Apply|Analyze|Evaluate|Create)",
      "question": "string (the actual question text)",
      "options": ["string (2-6 items)"],
      "answerKey": "string (correct answer(s))",
      "rationale": "string (1-3 sentences)",
      "passMark": "string (e.g. '80% overall' or 'must get Q1-3 correct')"
    }
  ],
  "contentGapReport": [
    {
      "area": "string (module/topic/theme)",
      "gap": "string (what is missing/unclear)",
      "impact": "string (risk if not addressed)",
      "mitigation": "string (SME input needed or proposed workaround)"
    }
  ],
  "smeClientRegister": [
    {
      "item": "string (what must be confirmed)",
      "owner": "string (SME|Client|Legal|Ops)",
      "questions": ["string (2-6 items)"],
      "status": "string (Open|In progress|Resolved)"
    }
  ],
  "accessibilityLocalization": "string (2-4 paragraphs; include accessibility rules, reading level, alt-text expectations, localization/terminology guidance for the chosen language/locale)",
  "technicalDeliveryNotes": "string (2-4 paragraphs; include LMS assumptions, media formats, interactions, tracking, quiz settings, downloadable resources, and any constraints)"
}

Return ONLY valid JSON.`;
}

export function buildStoryboardPrompt(screen, outline, idd, guidelineContext = {}) {
  const topic = screen.topic;
  const module = screen.module;
  const screenTypeRaw = String(screen?.screenType || '');
  const screenType = screenTypeRaw.toLowerCase();

  const moduleFromOutline = (() => {
    if (!Array.isArray(outline) || !module) return null;
    return (
      outline.find((m) => m?.id != null && m.id === module.id) ||
      outline.find((m) => m?.moduleNo != null && m.moduleNo === module.moduleNo) ||
      null
    );
  })();

  let keyLearningPoints = [];
  try {
    keyLearningPoints = topic?.keyLearningPointsJson
      ? (typeof topic.keyLearningPointsJson === 'string'
          ? JSON.parse(topic.keyLearningPointsJson)
          : topic.keyLearningPointsJson) || []
      : [];
  } catch {
    keyLearningPoints = [];
  }

  const topicSuggestedActivity = topic?.suggestedActivity ? String(topic.suggestedActivity) : '';
  const moduleAssessmentApproach = module?.assessmentType ? String(module.assessmentType) : '';

  let summaryWrapUpKeyLearningPoints = [];
  let summarySuggestedActivityPlans = [];

  const isModuleWrapType =
    screenType.includes('summary') ||
    screenType.includes('wrap-up') ||
    screenType.includes('wrap up') ||
    screenType.includes('wrapup') ||
    screenType.includes('revision') ||
    screenType.includes('activity') ||
    screenType.includes('assignment') ||
    screenType.includes('quiz');

  if (isModuleWrapType) {
    const topics = moduleFromOutline?.topics || [];
    const wrapUpCandidate =
      topics.find((t) => String(t?.title || '').toLowerCase().includes('wrap-up')) ||
      topics.find((t) => String(t?.title || '').toLowerCase().includes('revision')) ||
      topics[topics.length - 1] ||
      null;

    if (wrapUpCandidate?.keyLearningPointsJson) {
      try {
        summaryWrapUpKeyLearningPoints =
          typeof wrapUpCandidate.keyLearningPointsJson === 'string'
            ? JSON.parse(wrapUpCandidate.keyLearningPointsJson)
            : wrapUpCandidate.keyLearningPointsJson || [];
      } catch {
        summaryWrapUpKeyLearningPoints = [];
      }
    }

    if (!summaryWrapUpKeyLearningPoints.length) {
      // Fallback: aggregate from all topics (limit size)
      const allPoints = topics.flatMap((t) => {
        try {
          const raw = t?.keyLearningPointsJson;
          if (!raw) return [];
          return typeof raw === 'string' ? JSON.parse(raw) : raw;
        } catch {
          return [];
        }
      });
      summaryWrapUpKeyLearningPoints = allPoints.slice(0, 14);
    }

    summarySuggestedActivityPlans = topics
      .map((t) => t?.suggestedActivity)
      .filter(Boolean)
      .slice(0, 10)
      .map((s) => String(s));
  }

  const accessibilityRules = String(guidelineContext?.accessibilityGuidelineText || '').trim();
  const designRules = String(guidelineContext?.designGuidelineText || '').trim();
  const accessibilityGuidelineName = String(guidelineContext?.accessibilityGuidelineName || '').trim();
  const designGuidelineName = String(guidelineContext?.designGuidelineName || '').trim();

  return `You are an expert instructional designer. Generate accurate, content-specific storyboard content for this screen.
Content MUST strictly align with the screen title, topic, and key learning points. Do not use generic or off-topic text.

SCREEN CONTENT (must be accurate to this):
- Screen: ${screen.screenNo} - ${screen.screenTitle}
- Type: ${screen.screenType}
- Module: ${module?.title || 'N/A'}
- Module assessment approach: ${moduleAssessmentApproach || 'not provided'}
- Topic: ${topic?.title || (screenType.includes('summary') ? 'Module wrap-up (no single topic)' : 'N/A')}
- Key learning points for this screen:
${isModuleWrapType ? JSON.stringify(summaryWrapUpKeyLearningPoints) : JSON.stringify(keyLearningPoints)}
- Suggested activity plan for this screen:
${isModuleWrapType ? (summarySuggestedActivityPlans.length ? summarySuggestedActivityPlans.join('\n\n') : 'not provided') : (topicSuggestedActivity || 'not provided')}
- Estimated duration: ${screen.estimatedTimeSeconds || 60} seconds

OUTLINE (for context): ${JSON.stringify(outline, null, 2)}
IDD (for context): ${JSON.stringify(idd, null, 2)}

ACCESSIBILITY GUIDELINES (${accessibilityGuidelineName || 'not provided'}):
${accessibilityRules || 'No accessibility guideline file content provided.'}

DESIGN GUIDELINES (${designGuidelineName || 'not provided'}):
${designRules || 'No design guideline file content provided.'}

Generate content that is ACCURATE to the screen title, topic, and key learning points. Do not use generic text.
When guideline content is provided, follow those rules strictly for accessibility, language, and visual direction.
Never contradict accessibility or design guideline requirements.

OUTPUT REQUIREMENTS (VERY IMPORTANT):
- If this is a module-level Activity/Assignment/Quiz/Wrap-up/Summary screen, generate content that includes:
  1) activities,
  2) assignment guidance,
  3) quiz/check questions,
  4) revision/wrap-up instructions,
  aligned to the module topics and key learning points.
- If this is a Topic/Content screen, incorporate the topic suggested activity plan:
  - learners should see activity instructions in OST,
  - developerNotes MUST explain how to implement assignment + quiz/check referenced by the suggested activity plan.

Respond with JSON. Use PLAIN TEXT only - NO HTML tags (no <h2>, <ul>, <li>, <p>, etc). Use newlines for line breaks.
{
  "ostText": "Concise on-screen text that learners will see (headlines, bullet points as plain text with newlines - aligned with the topic content)",
  "voScript": "Voice-over narration script that explains the content (matches OST, professional tone, ~${Math.round((screen.estimatedTimeSeconds || 60) / 2)} words)",
  "developerNotes": "Technical implementation notes for the course developer (interactions, triggers, branching, media requirements). MUST include activity + assignment + quiz/check implementation details that match the suggested activity plan and explicitly reference which key learning points are assessed.",
  "visualDesignNotes": "Visual design guidance (layout, imagery, animations, UI elements - specific to this screen's content)",
  "imageGenerationPrompt": "Detailed prompt for AI image generation - describe the exact image needed for this screen (style: professional e-learning, subject matter, composition, colors, mood). Use when an image would enhance the screen. If no image needed, use empty string.",
  "imageAltText": "Concise alt text for the image (accessibility - describes the image in 1 short sentence, max 125 chars)",
  "imagePlacement": "When imageGenerationPrompt is set, include placement. Format: {\"size\":\"800×450px\",\"alignment\":\"center\"|\"left\"|\"right\"}. Size: common e-learning sizes like 800×450px, 960×540px, 1200×675px. Alignment: where image sits relative to text.",
  "graphsOrTables": "ONLY when this screen would benefit from a graph, chart, or table. Return a JSON object, or null if not needed. Format: For TABLE: {\"type\":\"table\",\"title\":\"string\",\"headers\":[\"Col1\",\"Col2\"],\"rows\":[[\"val1\",\"val2\"],[\"val3\",\"val4\"]]}. For BAR CHART: {\"type\":\"bar\",\"title\":\"string\",\"labels\":[\"A\",\"B\",\"C\"],\"values\":[80,60,40]}. For PIE CHART: {\"type\":\"pie\",\"title\":\"string\",\"labels\":[\"A\",\"B\"],\"values\":[60,40]}. For FLOWCHART: {\"type\":\"flowchart\",\"title\":\"string\",\"mermaid\":\"flowchart TD\\\\n  A[Start]-->B[Step 1]\\\\n  B-->C[Step 2]\"}. Use mermaid flowchart syntax. Leave null if no graph/table adds value.",
  "estimatedTimeSeconds": ${screen.estimatedTimeSeconds || 60}
}

Return ONLY valid JSON. All text fields must be plain text with no HTML markup.`;
}

export function buildBrandingFromDesignGuidelinesPrompt(guidelineCtx = {}) {
  const names = Array.isArray(guidelineCtx?.designGuidelineNames) ? guidelineCtx.designGuidelineNames : [];
  const textRaw = String(guidelineCtx?.designGuidelineText || '').trim();
  const text = textRaw.length > 60000 ? `${textRaw.slice(0, 60000)}\n\n[...TRUNCATED...]` : textRaw;

  return `You are a brand/design system extractor. Your job is to read the DESIGN GUIDELINES and extract the brand configuration fields EXACTLY as specified.

Design guideline files: ${names.join(', ') || 'Unknown'}

DESIGN GUIDELINES (source of truth):
---
${text || 'No guideline text provided'}
---

EXTRACTION RULES (CRITICAL):
- Only extract values that are explicitly stated in the guidelines.
- For colors: return hex strings in the form "#RRGGBB" (uppercase or lowercase is fine). If not specified, return null.
- For fonts: return the font name exactly as written (e.g. "Montserrat"). If not specified, return null.
- For logoPlacement: return one of: "top-left" | "top-center" | "top-right". If not specified, return null.
- backgroundPreference: if specified, return a short string (e.g. "light", "dark", "minimal", "image-forward"); else null.
- If guidelines define additional style direction (imagery style, character style, design philosophy), summarize them briefly in those fields; otherwise null.
- Output MUST be valid JSON ONLY. No markdown fences, no extra text.

Return JSON with EXACTLY these keys:
{
  "primaryColor": "#RRGGBB" | null,
  "secondaryColor": "#RRGGBB" | null,
  "accentColor": "#RRGGBB" | null,
  "textColor": "#RRGGBB" | null,
  "headerColor": "#RRGGBB" | null,
  "primaryFont": "string" | null,
  "secondaryFont": "string" | null,
  "logoPlacement": "top-left" | "top-center" | "top-right" | null,
  "backgroundPreference": "string" | null,
  "designPhilosophy": "string" | null,
  "imageryStyle": "string" | null,
  "characterStyle": "string" | null
}`;
}

export function buildVisualMockupPrompt(branding, screenType, storyboardScreen) {
  const st = (screenType || '').toLowerCase();
  const isIntro = st.includes('intro') || st.includes('title');
  const designGuidelineNames = Array.isArray(arguments?.[3]?.designGuidelineNames)
    ? arguments[3].designGuidelineNames
    : [];
  const designGuidelineText = String(arguments?.[3]?.designGuidelineText || '').trim();
  const designGuidelineExcerpt =
    designGuidelineText.length > 30000 ? `${designGuidelineText.slice(0, 30000)}\n\n[...TRUNCATED...]` : designGuidelineText;

  return `Generate a design spec for a visual mockup that matches professional e-learning PPT slide format.

Branding: ${JSON.stringify(branding)}
Screen type: ${screenType}
Storyboard screen: ${JSON.stringify(storyboardScreen)}

Design guideline reference files (follow strictly if provided): ${designGuidelineNames.join(', ') || 'None'}
Design guideline template/rules excerpt (use as the PRIMARY template reference for slide design, shapes, spacing, header/footer, and overall style; do not invent a different template):
---
${designGuidelineExcerpt || 'None provided'}
---

LAYOUT TYPES - choose ONE based on content:
1. "title" - Introduction/Title slides: Large curved yellow shape on left with title, featured image rectangle on right, "Select START to begin", START button.
2. "topic" - Topic slides with bullet points: Yellow header bar (module title) + blue icons. ORANGE tab below with topic/slide title (rounded right). Main: left = bullet points in white boxes with checkmarks (✓), right = rectangular image. Footer: BACK, NEXT.
3. "contentWithTitle" - Content with blue title bar: Yellow header + blue icons. BLUE bar below with slide title in white. Main: left = bullet list (diamond bullets), right = circular flow diagram or chart. Footer: BACK, NEXT.
4. "process" - Process/steps flow: Yellow header + blue icons. Main: diagonal stepped layout - 4+ items, each = circle (image placeholder) + attached grey label box. Footer: instructional text "Select [first step] to proceed" in red + BACK, NEXT.
5. "content" - Default: Yellow header + blue icons. Main: two columns, text left, circular image right. Footer: BACK, NEXT.

STRUCTURAL REQUIREMENTS:
- Header: accent/yellow bar with MODULE or course title (bold black). Right = secondary/blue bar with icons: speaker, CC, home.
- Footer: Thin blue line. BACK (left), NEXT (right) - blue pill buttons.

IMPORTANT TEMPLATE RULE:
- If the design guideline excerpt specifies exact header/footer shapes, color schema, font sizing, spacing, logo placement, or slide template, those rules OVERRIDE the default layout descriptions above.
- Your output spec.layout, spec.imageFrame, and spec.bulletStyle MUST match the slide/template style described in the DESIGN GUIDELINES for this screen type.
- If the DESIGN GUIDELINES contain explicit instructions for the right-side image shape (circular vs rectangular) or the bullet style (checkmark vs diamond), follow them exactly. Do not choose random defaults.

Return JSON:
{
  "spec": {
    "layout": "title"|"topic"|"contentWithTitle"|"process"|"content",
    "topicTab": true (only for "topic" - orange tab with slide title),
    "blueTitleBar": true (only for "contentWithTitle" - blue bar with white text),
    "processSteps": ["Step1","Step2",...] (only for "process" - step labels),
    "instructionalPrompt": "Select X to proceed" (only for "process"),
    "bulletStyle": "checkmark"|"diamond"|"default",
    "imageFrame": "circular"|"rectangular"
  },
  "promptText": "Detailed image generation prompt. Use ONLY the brand colors from the configuration: primary, secondary, accent, text, header. No other colors."
}`;
}
