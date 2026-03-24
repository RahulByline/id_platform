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
  const cleaned = text.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// --- Stage-specific prompt builders ---

export function buildContentBriefPrompt(corpusText, fileNames = [], guidance = {}, options = {}) {
  const raw = String(corpusText || '');
  // Keep much more context for multi-file analysis while protecting request size.
  const MAX_CORPUS_CHARS = 180000;
  let limitedCorpus = raw;
  if (raw.length > MAX_CORPUS_CHARS) {
    const head = raw.slice(0, Math.floor(MAX_CORPUS_CHARS * 0.7));
    const tail = raw.slice(-Math.floor(MAX_CORPUS_CHARS * 0.3));
    limitedCorpus = `${head}\n\n[... CONTENT TRUNCATED FOR TOKEN LIMIT ...]\n\n${tail}`;
  }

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
- Prefer specific, evidence-based points over generic statements.
- Respect the uploader guidelines and required data list above when producing the brief.

Respond with a JSON object containing:
- topicSummary: string (2-3 sentence summary)
- keyThemes: string[] (6-10 key themes)
- complexityLevel: string (e.g. "Beginner", "Intermediate", "Advanced")
- seatTimeEstimate: string (e.g. "~45 mins")
- structuralAssessment: string (assessment of source structure)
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
Return plain text only, 1-3 paragraphs.`;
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
      "description": "string",
      "learningObjectives": ["string"],
      "seatTimeMinutes": number,
      "assessmentType": "string",
      "topics": [
        {
          "topicNo": 1,
          "title": "string",
          "keyLearningPoints": ["string"],
          "suggestedActivity": "string",
          "sourceReference": "string",
          "gapFlag": "string or null"
        }
      ]
    }
  ]
}

Return ONLY valid JSON.`;
}

export function buildIDDPrompt(contentBrief, projectParams, outline) {
  return `Create an Instructional Design Document (IDD) based on:

Content Brief: ${JSON.stringify(contentBrief, null, 2)}
Project Parameters: ${JSON.stringify(projectParams, null, 2)}
Content Outline: ${JSON.stringify(outline, null, 2)}

Respond with a JSON object containing:
- projectOverview: string (use bullet points with • or - for key items: target audience, seat time, objectives)
- learningArchitecture: array of { module: string, duration: string, description: string } for each module
- instructionalStrategy: array of { module: string, strategy: string } for each module's instructional approach
- learnerJourneyMap: object/array
- assessmentBlueprint: array of { objective, questionType, bloomLevel, question, passMark }
- contentGapReport: array
- smeClientRegister: array
- accessibilityLocalization: string
- technicalDeliveryNotes: string

Return ONLY valid JSON.`;
}

export function buildStoryboardPrompt(screen, outline, idd, guidelineContext = {}) {
  const topic = screen.topic;
  const module = screen.module;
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
- Topic: ${topic?.title || 'N/A'}
- Key learning points for this topic: ${JSON.stringify(keyLearningPoints)}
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

Respond with JSON. Use PLAIN TEXT only - NO HTML tags (no <h2>, <ul>, <li>, <p>, etc). Use newlines for line breaks.
{
  "ostText": "Concise on-screen text that learners will see (headlines, bullet points as plain text with newlines - aligned with the topic content)",
  "voScript": "Voice-over narration script that explains the content (matches OST, professional tone, ~${Math.round((screen.estimatedTimeSeconds || 60) / 2)} words)",
  "developerNotes": "Technical implementation notes for the course developer (interactions, triggers, branching, media requirements)",
  "visualDesignNotes": "Visual design guidance (layout, imagery, animations, UI elements - specific to this screen's content)",
  "imageGenerationPrompt": "Detailed prompt for AI image generation - describe the exact image needed for this screen (style: professional e-learning, subject matter, composition, colors, mood). Use when an image would enhance the screen. If no image needed, use empty string.",
  "imageAltText": "Concise alt text for the image (accessibility - describes the image in 1 short sentence, max 125 chars)",
  "imagePlacement": "When imageGenerationPrompt is set, include placement. Format: {\"size\":\"800×450px\",\"alignment\":\"center\"|\"left\"|\"right\"}. Size: common e-learning sizes like 800×450px, 960×540px, 1200×675px. Alignment: where image sits relative to text.",
  "graphsOrTables": "ONLY when this screen would benefit from a graph, chart, or table. Return a JSON object, or null if not needed. Format: For TABLE: {\"type\":\"table\",\"title\":\"string\",\"headers\":[\"Col1\",\"Col2\"],\"rows\":[[\"val1\",\"val2\"],[\"val3\",\"val4\"]]}. For BAR CHART: {\"type\":\"bar\",\"title\":\"string\",\"labels\":[\"A\",\"B\",\"C\"],\"values\":[80,60,40]}. For PIE CHART: {\"type\":\"pie\",\"title\":\"string\",\"labels\":[\"A\",\"B\"],\"values\":[60,40]}. For FLOWCHART: {\"type\":\"flowchart\",\"title\":\"string\",\"mermaid\":\"flowchart TD\\\\n  A[Start]-->B[Step 1]\\\\n  B-->C[Step 2]\"}. Use mermaid flowchart syntax. Leave null if no graph/table adds value.",
  "estimatedTimeSeconds": ${screen.estimatedTimeSeconds || 60}
}

Return ONLY valid JSON. All text fields must be plain text with no HTML markup.`;
}

export function buildVisualMockupPrompt(branding, screenType, storyboardScreen) {
  const st = (screenType || '').toLowerCase();
  const isIntro = st.includes('intro') || st.includes('title');
  return `Generate a design spec for a visual mockup that matches professional e-learning PPT slide format.

Branding: ${JSON.stringify(branding)}
Screen type: ${screenType}
Storyboard screen: ${JSON.stringify(storyboardScreen)}

LAYOUT TYPES - choose ONE based on content:
1. "title" - Introduction/Title slides: Large curved yellow shape on left with title, featured image rectangle on right, "Select START to begin", START button.
2. "topic" - Topic slides with bullet points: Yellow header bar (module title) + blue icons. ORANGE tab below with topic/slide title (rounded right). Main: left = bullet points in white boxes with checkmarks (✓), right = rectangular image. Footer: BACK, NEXT.
3. "contentWithTitle" - Content with blue title bar: Yellow header + blue icons. BLUE bar below with slide title in white. Main: left = bullet list (diamond bullets), right = circular flow diagram or chart. Footer: BACK, NEXT.
4. "process" - Process/steps flow: Yellow header + blue icons. Main: diagonal stepped layout - 4+ items, each = circle (image placeholder) + attached grey label box. Footer: instructional text "Select [first step] to proceed" in red + BACK, NEXT.
5. "content" - Default: Yellow header + blue icons. Main: two columns, text left, circular image right. Footer: BACK, NEXT.

STRUCTURAL REQUIREMENTS:
- Header: accent/yellow bar with MODULE or course title (bold black). Right = secondary/blue bar with icons: speaker, CC, home.
- Footer: Thin blue line. BACK (left), NEXT (right) - blue pill buttons.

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
