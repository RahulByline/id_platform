import { Router } from 'express';
import { query, queryOne, execute } from '../lib/db.js';
import * as aiService from '../services/aiService.js';
import { logger } from '../utils/logger.js';
import { stripHtml } from '../utils/htmlUtils.js';
import { parseFile } from '../services/fileParserService.js';
import path from 'path';

const router = Router({ mergeParams: true });

async function ensureProjectAccess(req, res, next) {
  const projectId = parseInt(req.params.id, 10);
  const project = await queryOne(
    `SELECT id FROM Project WHERE id = ? AND created_by = ?`,
    [projectId, req.user.id]
  );
  if (!project) return res.status(404).json({ error: 'Project not found' });
  req.project = project;
  next();
}

router.use(ensureProjectAccess);

function toArraySafe(raw) {
  if (raw == null) return [];
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function buildFunFactScreen(mod, topics) {
  const topicTitles = (topics || [])
    .map((t) => String(t?.title || '').trim())
    .filter(Boolean)
    .slice(0, 4);
  const objectiveHints = toArraySafe(mod?.learningObjectivesJson)
    .map((v) => String(v || '').trim())
    .filter(Boolean)
    .slice(0, 3);
  const subtitle = topicTitles.length
    ? `Key insight from ${topicTitles.join(', ')}`
    : objectiveHints.length
      ? `Key insight: ${objectiveHints[0]}`
      : `Key insight from ${mod?.title || 'this module'}`;
  return {
    projectId: mod.projectId,
    moduleId: mod.id,
    topicId: null,
    screenNo: `${mod.moduleNo}.98`,
    screenTitle: `${mod.title} - Fun Fact`,
    screenType: 'Fun Fact',
    bloomLevel: null,
    estimatedTimeSeconds: 45,
    ostText: `Fun Fact:\n${subtitle}`,
    voScript: null,
    developerNotes: null,
    visualDesignNotes: null,
    reviewStatus: 'draft',
    gapFlag: false,
  };
}

function buildCourseRecapScreen(projectId, modules) {
  const toList = (raw) => {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    try {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const moduleBlocks = (modules || []).map((mod) => {
    const modNo = mod?.moduleNo ?? '?';
    const modTitle = String(mod?.title || '').trim() || `Module ${modNo}`;
    const topicLines = [];
    for (const topic of mod?.topics || []) {
      const topicTitle = String(topic?.title || '').trim();
      if (!topicTitle) continue;
      topicLines.push(`- ${topicTitle}`);
      const points = toList(topic?.keyLearningPointsJson)
        .map((p) => String(p || '').trim())
        .filter(Boolean)
        .slice(0, 3);
      for (const point of points) {
        topicLines.push(`  • ${point}`);
      }
    }
    return [
      `Module ${modNo}: ${modTitle}`,
      ...(topicLines.length ? topicLines : ['- Key concepts reviewed and reinforced']),
    ];
  });

  const ostText = [
    'Course Recap - Complete Learning Summary',
    '',
    'This course covered the following modules and learning points:',
    '',
    ...moduleBlocks.flatMap((b) => [...b, '']),
    'Review these highlights before final completion and assessment.',
  ].join('\n');

  const voScript = [
    'This is your complete course recap.',
    ...moduleBlocks.map((b) => b[0]),
    'Please review the key topic points to reinforce learning outcomes before moving ahead.',
  ].join(' ');

  return {
    projectId,
    moduleId: null,
    topicId: null,
    screenNo: '999.0',
    screenTitle: 'Course Recap - All Modules',
    screenType: 'Recap',
    bloomLevel: null,
    estimatedTimeSeconds: 120,
    ostText,
    voScript,
    developerNotes: 'Auto-generated recap screen summarizing all modules.',
    visualDesignNotes: 'Use clear recap layout with concise module-wise summary points.',
    reviewStatus: 'draft',
    gapFlag: false,
  };
}

function buildStoryboardFallbackPayload(screen) {
  const title = String(screen?.screenTitle || 'Storyboard Screen').trim();
  const type = String(screen?.screenType || 'Content').trim();
  const baseOst = [
    `${title}`,
    `${type} screen content summary`,
    'Key learning point 1',
    'Key learning point 2',
  ].join('\n');
  const baseVo = `This screen covers ${title}. It explains the core points clearly and supports learner understanding.`;
  return {
    ostText: baseOst,
    voScript: baseVo,
    developerNotes: `Implement as a ${type.toLowerCase()} screen with clear progression and interactions if needed.`,
    visualDesignNotes: 'Use clean layout, strong hierarchy, and accessible visual contrast.',
    imageGenerationPrompt: `Create a professional e-learning visual for "${title}" related to ${type}.`,
    imageAltText: `${title} visual aid`.slice(0, 125),
    imagePlacement: { size: '800×450px', alignment: 'center' },
    graphsOrTables: null,
    estimatedTimeSeconds: screen?.estimatedTimeSeconds || 60,
  };
}

function normalizeStoryboardPayload(screen, json) {
  const fallback = buildStoryboardFallbackPayload(screen);
  const safe = json && typeof json === 'object' ? json : {};
  const imgAlt = stripHtml(String(safe.imageAltText ?? fallback.imageAltText)).slice(0, 125);
  return {
    ostText: stripHtml(String(safe.ostText ?? fallback.ostText)),
    voScript: stripHtml(String(safe.voScript ?? fallback.voScript)),
    developerNotes: stripHtml(String(safe.developerNotes ?? fallback.developerNotes)),
    visualDesignNotes: stripHtml(String(safe.visualDesignNotes ?? fallback.visualDesignNotes)),
    imageGenerationPrompt: stripHtml(String(safe.imageGenerationPrompt ?? fallback.imageGenerationPrompt)),
    imageAltText: imgAlt,
    mediaPlaceholdersJson: (safe.imagePlacement ?? fallback.imagePlacement)
      ? JSON.stringify({ image: safe.imagePlacement ?? fallback.imagePlacement })
      : null,
    graphsOrTablesPrompt: safe.graphsOrTables != null ? JSON.stringify(safe.graphsOrTables) : '',
    estimatedTimeSeconds: safe.estimatedTimeSeconds ?? fallback.estimatedTimeSeconds,
  };
}

const SCREEN_SELECT = `ss.id, ss.project_id AS projectId, ss.module_id AS moduleId, ss.topic_id AS topicId, ss.screen_no AS screenNo,
  ss.screen_title AS screenTitle, ss.screen_type AS screenType, ss.bloom_level AS bloomLevel,
  ss.estimated_time_seconds AS estimatedTimeSeconds, ss.ost_text AS ostText, ss.vo_script AS voScript,
  ss.developer_notes AS developerNotes, ss.visual_design_notes AS visualDesignNotes,
  ss.image_generation_prompt AS imageGenerationPrompt, ss.image_alt_text AS imageAltText,
  ss.graphs_or_tables_prompt AS graphsOrTablesPrompt, ss.branching_logic_json AS branchingLogicJson,
  ss.media_placeholders_json AS mediaPlaceholdersJson, ss.accessibility_notes AS accessibilityNotes,
  ss.review_status AS reviewStatus, ss.gap_flag AS gapFlag, ss.version_no AS versionNo,
  ss.created_at AS createdAt, ss.updated_at AS updatedAt`;

const MODULE_MIN = `m.id AS module_id, m.project_id AS module_projectId, m.module_no AS module_moduleNo,
  m.title AS module_title, m.description AS module_description, m.learning_objectives_json AS module_learningObjectivesJson,
  m.seat_time_minutes AS module_seatTimeMinutes, m.assessment_type AS module_assessmentType,
  m.created_at AS module_createdAt, m.updated_at AS module_updatedAt`;

const TOPIC_MIN = `t.id AS topic_id, t.module_id AS topic_moduleId, t.topic_no AS topic_topicNo,
  t.title AS topic_title, t.key_learning_points_json AS topic_keyLearningPointsJson,
  t.suggested_activity AS topic_suggestedActivity, t.source_reference AS topic_sourceReference,
  t.gap_flags_json AS topic_gapFlagsJson, t.created_at AS topic_createdAt, t.updated_at AS topic_updatedAt`;

function mapModuleFromJoin(row) {
  if (!row.module_id) return null;
  return {
    id: row.module_id,
    projectId: row.module_projectId,
    moduleNo: row.module_moduleNo,
    title: row.module_title,
    description: row.module_description,
    learningObjectivesJson: row.module_learningObjectivesJson,
    seatTimeMinutes: row.module_seatTimeMinutes,
    assessmentType: row.module_assessmentType,
    createdAt: row.module_createdAt,
    updatedAt: row.module_updatedAt,
  };
}

function mapTopicFromJoin(row) {
  if (!row.topic_id) return null;
  return {
    id: row.topic_id,
    moduleId: row.topic_moduleId,
    topicNo: row.topic_topicNo,
    title: row.topic_title,
    keyLearningPointsJson: row.topic_keyLearningPointsJson,
    suggestedActivity: row.topic_suggestedActivity,
    sourceReference: row.topic_sourceReference,
    gapFlagsJson: row.topic_gapFlagsJson,
    createdAt: row.topic_createdAt,
    updatedAt: row.topic_updatedAt,
  };
}

function mapScreenJoinRow(row) {
  const { ...rest } = row;
  const screen = {};
  for (const k of Object.keys(rest)) {
    if (!k.startsWith('module_') && !k.startsWith('topic_')) {
      screen[k] = rest[k];
    }
  }
  return {
    ...screen,
    module: mapModuleFromJoin(row),
    topic: mapTopicFromJoin(row),
  };
}

async function findScreenWithRelations(screenId) {
  const row = await queryOne(
    `SELECT ${SCREEN_SELECT}, ${MODULE_MIN}, ${TOPIC_MIN}
     FROM StoryboardScreen ss
     LEFT JOIN Module m ON m.id = ss.module_id
     LEFT JOIN Topic t ON t.id = ss.topic_id
     WHERE ss.id = ?`,
    [screenId]
  );
  return row ? mapScreenJoinRow(row) : null;
}

async function listScreensWithRelations(projectId) {
  const rows = await query(
    `SELECT ${SCREEN_SELECT}, ${MODULE_MIN}, ${TOPIC_MIN}
     FROM StoryboardScreen ss
     LEFT JOIN Module m ON m.id = ss.module_id
     LEFT JOIN Topic t ON t.id = ss.topic_id
     WHERE ss.project_id = ?
     ORDER BY ss.screen_no ASC`,
    [projectId]
  );
  return rows.map(mapScreenJoinRow);
}

async function loadGuidelineContext(projectId) {
  const row = await queryOne(
    `SELECT accessibility_guideline_path AS accessibilityGuidelinePath,
            accessibility_guideline_name AS accessibilityGuidelineName,
            content_guideline_path AS contentGuidelinePath,
            content_guideline_name AS contentGuidelineName
     FROM Project WHERE id = ? LIMIT 1`,
    [projectId]
  );

  const toList = (value) => {
    if (!value) return [];
    if (Array.isArray(value)) return value.filter(Boolean);
    const raw = String(value).trim();
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map((v) => String(v || '').trim()).filter(Boolean);
    } catch {}
    return [raw];
  };

  const parseGuideline = async (filePathOrList) => {
    const filePaths = toList(filePathOrList);
    if (!filePaths.length) return '';
    try {
      const allTexts = [];
      for (const fp of filePaths) {
        const ext = path.extname(fp || '').toLowerCase();
        const chunks = await parseFile(fp, ext);
        const text = (chunks || [])
          .map((c) => String(c?.text || '').trim())
          .filter(Boolean)
          .join('\n\n');
        if (text) allTexts.push(text);
      }
      return allTexts.join('\n\n---\n\n').slice(0, 30000);
    } catch (err) {
      logger.warn('Guideline parse failed:', err.message);
      return '';
    }
  };

  const [accessibilityGuidelineText, designGuidelineText] = await Promise.all([
    parseGuideline(row?.accessibilityGuidelinePath),
    parseGuideline(row?.contentGuidelinePath),
  ]);

  return {
    accessibilityGuidelineName: toList(row?.accessibilityGuidelineName).join(', ') || null,
    designGuidelineName: toList(row?.contentGuidelineName).join(', ') || null,
    accessibilityGuidelineText,
    designGuidelineText,
  };
}

router.post('/generate-storyboard', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const [modules, idd, guidelineContext] = await Promise.all([
      (async () => {
        const mods = await query(
          `SELECT id, project_id AS projectId, module_no AS moduleNo, title, description,
                  learning_objectives_json AS learningObjectivesJson, seat_time_minutes AS seatTimeMinutes,
                  assessment_type AS assessmentType, created_at AS createdAt, updated_at AS updatedAt
           FROM Module WHERE project_id = ? ORDER BY module_no ASC`,
          [projectId]
        );
        for (const mod of mods) {
          mod.topics = await query(
            `SELECT id, module_id AS moduleId, topic_no AS topicNo, title, key_learning_points_json AS keyLearningPointsJson,
                    suggested_activity AS suggestedActivity, source_reference AS sourceReference,
                    gap_flags_json AS gapFlagsJson, created_at AS createdAt, updated_at AS updatedAt
             FROM Topic WHERE module_id = ? ORDER BY topic_no ASC`,
            [mod.id]
          );
        }
        return mods;
      })(),
      queryOne(
        `SELECT id FROM IddDocument WHERE project_id = ? ORDER BY version_no DESC LIMIT 1`,
        [projectId]
      ),
    ]);
    if (!modules.length) {
      return res.status(400).json({
        error: 'Generate outline first. Go to Stage 2, click "Regenerate Outline", then return here.',
      });
    }
    const screens = [];
    let screenNo = 1;
    for (const mod of modules) {
      screens.push({
        projectId,
        moduleId: mod.id,
        topicId: null,
        screenNo: `${mod.moduleNo}.0`,
        screenTitle: `${mod.title} - Introduction`,
        screenType: 'Introduction',
        bloomLevel: null,
        estimatedTimeSeconds: 60,
        ostText: null,
        voScript: null,
        developerNotes: null,
        visualDesignNotes: null,
        reviewStatus: 'draft',
        gapFlag: false,
      });
      if (mod.topics) {
        mod.topics.forEach((topic, idx) => {
          screenNo++;
          screens.push({
            projectId,
            moduleId: mod.id,
            topicId: topic.id,
            screenNo: `${mod.moduleNo}.${idx + 1}`,
            screenTitle: topic.title,
            screenType: 'Content',
            bloomLevel: null,
            estimatedTimeSeconds: 120,
            ostText: null,
            voScript: null,
            developerNotes: null,
            visualDesignNotes: null,
            reviewStatus: 'draft',
            gapFlag: !!topic.gapFlagsJson,
          });
        });
      }
      // Add one auto-generated "Fun Fact" screen per module so storyboard
      // and downstream mockups include an engaging break/interlude slide.
      screens.push(buildFunFactScreen(mod, mod.topics || []));
      screenNo++;
      screens.push({
        projectId,
        moduleId: mod.id,
        topicId: null,
        screenNo: `${mod.moduleNo}.99`,
        screenTitle: `${mod.title} - Summary`,
        screenType: 'Summary',
        bloomLevel: null,
        estimatedTimeSeconds: 60,
        ostText: null,
        voScript: null,
        developerNotes: null,
        visualDesignNotes: null,
        reviewStatus: 'draft',
        gapFlag: false,
      });
    }
    // Add one final recap screen at the end with all module summaries.
    screens.push(buildCourseRecapScreen(projectId, modules));
    await execute(`DELETE FROM StoryboardScreen WHERE project_id = ?`, [projectId]);
    for (const s of screens) {
      await execute(
        `INSERT INTO StoryboardScreen (
          project_id, module_id, topic_id, screen_no, screen_title, screen_type, bloom_level,
          estimated_time_seconds, ost_text, vo_script, developer_notes, visual_design_notes,
          review_status, gap_flag
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)`,
        [
          s.projectId,
          s.moduleId,
          s.topicId,
          s.screenNo,
          s.screenTitle,
          s.screenType,
          s.bloomLevel,
          s.estimatedTimeSeconds,
          s.ostText,
          s.voScript,
          s.developerNotes,
          s.visualDesignNotes,
          s.gapFlag ? 1 : 0,
        ]
      );
    }
    await execute(`UPDATE Project SET current_stage = 'stage3' WHERE id = ?`, [projectId]);
    const result = await query(
      `SELECT id, project_id AS projectId, module_id AS moduleId, topic_id AS topicId, screen_no AS screenNo,
              screen_title AS screenTitle, screen_type AS screenType, bloom_level AS bloomLevel,
              estimated_time_seconds AS estimatedTimeSeconds, ost_text AS ostText, vo_script AS voScript,
              developer_notes AS developerNotes, visual_design_notes AS visualDesignNotes,
              image_generation_prompt AS imageGenerationPrompt, image_alt_text AS imageAltText,
              graphs_or_tables_prompt AS graphsOrTablesPrompt, branching_logic_json AS branchingLogicJson,
              media_placeholders_json AS mediaPlaceholdersJson, accessibility_notes AS accessibilityNotes,
              review_status AS reviewStatus, gap_flag AS gapFlag, version_no AS versionNo,
              created_at AS createdAt, updated_at AS updatedAt
       FROM StoryboardScreen WHERE project_id = ? ORDER BY screen_no ASC`,
      [projectId]
    );
    return res.json({ screens: result });
  } catch (err) {
    logger.error('Storyboard generation error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

router.post('/generate-storyboard-with-content', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const [modules, idd, guidelineContext] = await Promise.all([
      (async () => {
        const mods = await query(
          `SELECT id, project_id AS projectId, module_no AS moduleNo, title, description,
                  learning_objectives_json AS learningObjectivesJson, seat_time_minutes AS seatTimeMinutes,
                  assessment_type AS assessmentType, created_at AS createdAt, updated_at AS updatedAt
           FROM Module WHERE project_id = ? ORDER BY module_no ASC`,
          [projectId]
        );
        for (const mod of mods) {
          mod.topics = await query(
            `SELECT id, module_id AS moduleId, topic_no AS topicNo, title, key_learning_points_json AS keyLearningPointsJson,
                    suggested_activity AS suggestedActivity, source_reference AS sourceReference,
                    gap_flags_json AS gapFlagsJson, created_at AS createdAt, updated_at AS updatedAt
             FROM Topic WHERE module_id = ? ORDER BY topic_no ASC`,
            [mod.id]
          );
        }
        return mods;
      })(),
      queryOne(
        `SELECT * FROM IddDocument WHERE project_id = ? ORDER BY version_no DESC LIMIT 1`,
        [projectId]
      ),
      loadGuidelineContext(projectId),
    ]);
    if (!modules.length) {
      return res.status(400).json({
        error: 'Generate outline first. Click "Regenerate Outline" above, then try again.',
      });
    }

    const screens = [];
    for (const mod of modules) {
      screens.push({
        projectId,
        moduleId: mod.id,
        topicId: null,
        screenNo: `${mod.moduleNo}.0`,
        screenTitle: `${mod.title} - Introduction`,
        screenType: 'Introduction',
        bloomLevel: null,
        estimatedTimeSeconds: 60,
        ostText: null,
        voScript: null,
        developerNotes: null,
        visualDesignNotes: null,
        reviewStatus: 'draft',
        gapFlag: false,
      });
      if (mod.topics) {
        mod.topics.forEach((topic, idx) => {
          screens.push({
            projectId,
            moduleId: mod.id,
            topicId: topic.id,
            screenNo: `${mod.moduleNo}.${idx + 1}`,
            screenTitle: topic.title,
            screenType: 'Content',
            bloomLevel: null,
            estimatedTimeSeconds: 120,
            ostText: null,
            voScript: null,
            developerNotes: null,
            visualDesignNotes: null,
            reviewStatus: 'draft',
            gapFlag: !!topic.gapFlagsJson,
          });
        });
      }
      // Add one auto-generated "Fun Fact" screen per module so storyboard
      // and downstream mockups include an engaging break/interlude slide.
      screens.push(buildFunFactScreen(mod, mod.topics || []));

      // Add module-level Activity / Assignment / Quiz / Wrap-up screens so mockups include them explicitly.
      screens.push({
        projectId,
        moduleId: mod.id,
        topicId: null,
        screenNo: `${mod.moduleNo}.90`,
        screenTitle: `${mod.title} - Activities`,
        screenType: 'Activity',
        bloomLevel: null,
        estimatedTimeSeconds: 120,
        ostText: 'Module Activity:\nComplete the guided practice for this module topics.',
        voScript: null,
        developerNotes: null,
        visualDesignNotes: null,
        reviewStatus: 'draft',
        gapFlag: false,
      });
      screens.push({
        projectId,
        moduleId: mod.id,
        topicId: null,
        screenNo: `${mod.moduleNo}.91`,
        screenTitle: `${mod.title} - Assignment`,
        screenType: 'Assignment',
        bloomLevel: null,
        estimatedTimeSeconds: 120,
        ostText: 'Module Assignment:\nComplete the assignment to apply concepts from this module.',
        voScript: null,
        developerNotes: null,
        visualDesignNotes: null,
        reviewStatus: 'draft',
        gapFlag: false,
      });
      screens.push({
        projectId,
        moduleId: mod.id,
        topicId: null,
        screenNo: `${mod.moduleNo}.92`,
        screenTitle: `${mod.title} - Quiz`,
        screenType: 'Quiz',
        bloomLevel: null,
        estimatedTimeSeconds: 120,
        ostText: 'Module Quiz:\nAnswer the knowledge check questions for this module.',
        voScript: null,
        developerNotes: null,
        visualDesignNotes: null,
        reviewStatus: 'draft',
        gapFlag: false,
      });
      screens.push({
        projectId,
        moduleId: mod.id,
        topicId: null,
        screenNo: `${mod.moduleNo}.93`,
        screenTitle: `${mod.title} - Wrap-up & Revision`,
        screenType: 'Wrap-up',
        bloomLevel: null,
        estimatedTimeSeconds: 120,
        ostText: 'Module Wrap-up & Revision:\nReview key points, common mistakes, and prepare to proceed.',
        voScript: null,
        developerNotes: null,
        visualDesignNotes: null,
        reviewStatus: 'draft',
        gapFlag: false,
      });

      screens.push({
        projectId,
        moduleId: mod.id,
        topicId: null,
        screenNo: `${mod.moduleNo}.99`,
        screenTitle: `${mod.title} - Summary`,
        screenType: 'Summary',
        bloomLevel: null,
        estimatedTimeSeconds: 60,
        ostText: null,
        voScript: null,
        developerNotes: null,
        visualDesignNotes: null,
        reviewStatus: 'draft',
        gapFlag: false,
      });
    }
    // Add one final recap screen at the end with all module summaries.
    screens.push(buildCourseRecapScreen(projectId, modules));

    await execute(`DELETE FROM StoryboardScreen WHERE project_id = ?`, [projectId]);
    const created = [];
    for (const s of screens) {
      const ins = await execute(
        `INSERT INTO StoryboardScreen (
          project_id, module_id, topic_id, screen_no, screen_title, screen_type, bloom_level,
          estimated_time_seconds, ost_text, vo_script, developer_notes, visual_design_notes,
          review_status, gap_flag
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)`,
        [
          s.projectId,
          s.moduleId,
          s.topicId,
          s.screenNo,
          s.screenTitle,
          s.screenType,
          s.bloomLevel,
          s.estimatedTimeSeconds,
          s.ostText,
          s.voScript,
          s.developerNotes,
          s.visualDesignNotes,
          s.gapFlag ? 1 : 0,
        ]
      );
      const screen = await queryOne(
        `SELECT id, project_id AS projectId, module_id AS moduleId, topic_id AS topicId, screen_no AS screenNo,
                screen_title AS screenTitle, screen_type AS screenType, bloom_level AS bloomLevel,
                estimated_time_seconds AS estimatedTimeSeconds, ost_text AS ostText, vo_script AS voScript,
                developer_notes AS developerNotes, visual_design_notes AS visualDesignNotes,
                review_status AS reviewStatus, gap_flag AS gapFlag, version_no AS versionNo,
                created_at AS createdAt, updated_at AS updatedAt
         FROM StoryboardScreen WHERE id = ?`,
        [ins.insertId]
      );
      created.push(screen);
    }

    const outline = modules;
    const generateForScreen = async (screen, retries = 2) => {
      for (let attempt = 1; attempt <= retries; attempt++) {
        try {
          const fullScreen = await findScreenWithRelations(screen.id);
          const prompt = aiService.buildStoryboardPrompt(fullScreen, outline, idd, guidelineContext);
          const { json } = await aiService.generateContent(prompt, {}, 'storyboard_screen');
          const payload = normalizeStoryboardPayload(screen, json);
          await execute(
            `UPDATE StoryboardScreen SET
              ost_text = ?, vo_script = ?, developer_notes = ?, visual_design_notes = ?,
              image_generation_prompt = ?, image_alt_text = ?, media_placeholders_json = ?,
              graphs_or_tables_prompt = ?, estimated_time_seconds = ?
             WHERE id = ?`,
            [
              payload.ostText,
              payload.voScript,
              payload.developerNotes,
              payload.visualDesignNotes,
              payload.imageGenerationPrompt,
              payload.imageAltText,
              payload.mediaPlaceholdersJson,
              payload.graphsOrTablesPrompt,
              payload.estimatedTimeSeconds,
              screen.id,
            ]
          );
          return true;
        } catch (aiErr) {
          logger.warn(`AI content failed for screen ${screen.screenNo} (attempt ${attempt}/${retries}):`, aiErr.message);
          if (attempt === retries) {
            const payload = normalizeStoryboardPayload(screen, null);
            try {
              await execute(
                `UPDATE StoryboardScreen SET
                  ost_text = ?, vo_script = ?, developer_notes = ?, visual_design_notes = ?,
                  image_generation_prompt = ?, image_alt_text = ?, media_placeholders_json = ?,
                  graphs_or_tables_prompt = ?, estimated_time_seconds = ?
                 WHERE id = ?`,
                [
                  payload.ostText,
                  payload.voScript,
                  payload.developerNotes,
                  payload.visualDesignNotes,
                  payload.imageGenerationPrompt,
                  payload.imageAltText,
                  payload.mediaPlaceholdersJson,
                  payload.graphsOrTablesPrompt,
                  payload.estimatedTimeSeconds,
                  screen.id,
                ]
              );
            } catch (dbErr) {
              logger.error(`DB fallback update failed for screen ${screen.screenNo}:`, dbErr.message);
              throw dbErr;
            }
            return false;
          }
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
      return false;
    };

    for (const screen of created) {
      // Keep recap deterministic and comprehensive; do not replace with shorter AI output.
      if (String(screen?.screenType || '').toLowerCase() === 'recap') continue;
      await generateForScreen(screen);
    }

    await execute(`UPDATE Project SET current_stage = 'stage3' WHERE id = ?`, [projectId]);

    const result = await listScreensWithRelations(projectId);
    return res.json({ screens: result });
  } catch (err) {
    logger.error('Storyboard with content generation error:', err);
    return res.status(500).json({
      error: err.message || 'Internal server error',
      code: err.code,
      stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
    });
  }
});

router.post('/regenerate-empty-content', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const [modules, idd, screens, guidelineContext] = await Promise.all([
      (async () => {
        const mods = await query(
          `SELECT id, project_id AS projectId, module_no AS moduleNo, title, description,
                  learning_objectives_json AS learningObjectivesJson, seat_time_minutes AS seatTimeMinutes,
                  assessment_type AS assessmentType, created_at AS createdAt, updated_at AS updatedAt
           FROM Module WHERE project_id = ? ORDER BY module_no ASC`,
          [projectId]
        );
        for (const mod of mods) {
          mod.topics = await query(
            `SELECT id, module_id AS moduleId, topic_no AS topicNo, title, key_learning_points_json AS keyLearningPointsJson,
                    suggested_activity AS suggestedActivity, source_reference AS sourceReference,
                    gap_flags_json AS gapFlagsJson, created_at AS createdAt, updated_at AS updatedAt
             FROM Topic WHERE module_id = ? ORDER BY topic_no ASC`,
            [mod.id]
          );
        }
        return mods;
      })(),
      queryOne(
        `SELECT * FROM IddDocument WHERE project_id = ? ORDER BY version_no DESC LIMIT 1`,
        [projectId]
      ),
      listScreensWithRelations(projectId),
      loadGuidelineContext(projectId),
    ]);
    const emptyScreens = screens.filter((s) => !s.ostText?.trim() && !s.voScript?.trim());
    if (emptyScreens.length === 0) {
      return res.json({ screens, message: 'All screens already have content.' });
    }

    const generateForScreen = async (screen, retries = 2) => {
      for (let attempt = 1; attempt <= retries; attempt++) {
        try {
          const fullScreen = await findScreenWithRelations(screen.id);
          const prompt = aiService.buildStoryboardPrompt(fullScreen, modules, idd, guidelineContext);
          const { json } = await aiService.generateContent(prompt, {}, 'storyboard_screen');
          const payload = normalizeStoryboardPayload(screen, json);
          await execute(
            `UPDATE StoryboardScreen SET
              ost_text = ?, vo_script = ?, developer_notes = ?, visual_design_notes = ?,
              image_generation_prompt = ?, image_alt_text = ?, media_placeholders_json = ?,
              graphs_or_tables_prompt = ?, estimated_time_seconds = ?
             WHERE id = ?`,
            [
              payload.ostText,
              payload.voScript,
              payload.developerNotes,
              payload.visualDesignNotes,
              payload.imageGenerationPrompt,
              payload.imageAltText,
              payload.mediaPlaceholdersJson,
              payload.graphsOrTablesPrompt,
              payload.estimatedTimeSeconds,
              screen.id,
            ]
          );
          return true;
        } catch (aiErr) {
          logger.warn(`AI content failed for screen ${screen.screenNo} (attempt ${attempt}/${retries}):`, aiErr.message);
          if (attempt === retries) {
            const payload = normalizeStoryboardPayload(screen, null);
            await execute(
              `UPDATE StoryboardScreen SET
                ost_text = ?, vo_script = ?, developer_notes = ?, visual_design_notes = ?,
                image_generation_prompt = ?, image_alt_text = ?, media_placeholders_json = ?,
                graphs_or_tables_prompt = ?, estimated_time_seconds = ?
               WHERE id = ?`,
              [
                payload.ostText,
                payload.voScript,
                payload.developerNotes,
                payload.visualDesignNotes,
                payload.imageGenerationPrompt,
                payload.imageAltText,
                payload.mediaPlaceholdersJson,
                payload.graphsOrTablesPrompt,
                payload.estimatedTimeSeconds,
                screen.id,
              ]
            );
            return false;
          }
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
      return false;
    };

    for (const screen of emptyScreens) {
      await generateForScreen(screen);
    }

    const result = await listScreensWithRelations(projectId);
    return res.json({ screens: result });
  } catch (err) {
    logger.error('Regenerate empty content error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

router.get('/storyboard', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const screens = await listScreensWithRelations(projectId);
    return res.json({ screens });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
