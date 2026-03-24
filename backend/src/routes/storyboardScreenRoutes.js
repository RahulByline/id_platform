import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { queryOne, execute, query } from '../lib/db.js';
import * as aiService from '../services/aiService.js';
import { logger } from '../utils/logger.js';
import { stripHtml } from '../utils/htmlUtils.js';
import { parseFile } from '../services/fileParserService.js';
import path from 'path';

const router = Router();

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

const PROJECT_MIN = `p.id AS project_id, p.organization_id AS project_organizationId, p.created_by AS project_createdBy,
  p.title AS project_title, p.description AS project_description, p.status AS project_status,
  p.current_stage AS project_currentStage, p.primary_language AS project_primaryLanguage,
  p.locale_region AS project_localeRegion, p.ai_content_brief_status AS project_aiContentBriefStatus,
  p.created_at AS project_createdAt, p.updated_at AS project_updatedAt`;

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

function mapProjectFromJoin(row) {
  return {
    id: row.project_id,
    organizationId: row.project_organizationId,
    createdBy: row.project_createdBy,
    title: row.project_title,
    description: row.project_description,
    status: row.project_status,
    currentStage: row.project_currentStage,
    primaryLanguage: row.project_primaryLanguage,
    localeRegion: row.project_localeRegion,
    aiContentBriefStatus: row.project_aiContentBriefStatus,
    createdAt: row.project_createdAt,
    updatedAt: row.project_updatedAt,
  };
}

function mapScreenJoinRow(row) {
  const screen = {};
  for (const k of Object.keys(row)) {
    if (!k.startsWith('module_') && !k.startsWith('topic_') && !k.startsWith('project_')) {
      screen[k] = row[k];
    }
  }
  return {
    ...screen,
    project: mapProjectFromJoin(row),
    module: mapModuleFromJoin(row),
    topic: mapTopicFromJoin(row),
  };
}

async function findScreenFull(screenId) {
  const row = await queryOne(
    `SELECT ${SCREEN_SELECT}, ${MODULE_MIN}, ${TOPIC_MIN}, ${PROJECT_MIN}
     FROM StoryboardScreen ss
     INNER JOIN Project p ON p.id = ss.project_id
     LEFT JOIN Module m ON m.id = ss.module_id
     LEFT JOIN Topic t ON t.id = ss.topic_id
     WHERE ss.id = ?`,
    [screenId]
  );
  return row ? mapScreenJoinRow(row) : null;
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

  const parseGuideline = async (filePath) => {
    if (!filePath) return '';
    try {
      const ext = path.extname(filePath || '').toLowerCase();
      const chunks = await parseFile(filePath, ext);
      const text = (chunks || [])
        .map((c) => String(c?.text || '').trim())
        .filter(Boolean)
        .join('\n\n');
      return text.slice(0, 30000);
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
    accessibilityGuidelineName: row?.accessibilityGuidelineName || null,
    designGuidelineName: row?.contentGuidelineName || null,
    accessibilityGuidelineText,
    designGuidelineText,
  };
}

async function ensureScreenAccess(req, res, next) {
  const screenId = parseInt(req.params.screenId, 10);
  const screen = await findScreenFull(screenId);
  if (!screen) return res.status(404).json({ error: 'Screen not found' });
  if (!screen.project || screen.project.createdBy !== req.user.id) {
    return res.status(404).json({ error: 'Screen not found' });
  }
  req.screen = screen;
  next();
}

router.get('/:screenId', ensureScreenAccess, async (req, res) => {
  try {
    return res.json(req.screen);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put(
  '/:screenId',
  ensureScreenAccess,
  [
    body('screenTitle').optional().trim(),
    body('screenType').optional().trim(),
    body('bloomLevel').optional().trim(),
    body('estimatedTimeSeconds').optional().isInt(),
    body('ostText').optional().trim(),
    body('voScript').optional().trim(),
    body('developerNotes').optional().trim(),
    body('visualDesignNotes').optional().trim(),
    body('imageGenerationPrompt').optional().trim(),
    body('imageAltText').optional().trim(),
    body('graphsOrTablesPrompt').optional().trim(),
    body('reviewStatus').optional().isIn(['draft', 'in_review', 'approved']),
    body('gapFlag').optional().isBoolean(),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
      const screenId = parseInt(req.params.screenId, 10);
      const fieldMap = {
        screenTitle: 'screen_title',
        screenType: 'screen_type',
        bloomLevel: 'bloom_level',
        estimatedTimeSeconds: 'estimated_time_seconds',
        ostText: 'ost_text',
        voScript: 'vo_script',
        developerNotes: 'developer_notes',
        visualDesignNotes: 'visual_design_notes',
        imageGenerationPrompt: 'image_generation_prompt',
        imageAltText: 'image_alt_text',
        graphsOrTablesPrompt: 'graphs_or_tables_prompt',
        reviewStatus: 'review_status',
        gapFlag: 'gap_flag',
      };
      const sets = [];
      const vals = [];
      for (const f of Object.keys(fieldMap)) {
        if (req.body[f] !== undefined) {
          sets.push(`${fieldMap[f]} = ?`);
          vals.push(f === 'gapFlag' ? (req.body[f] ? 1 : 0) : req.body[f]);
        }
      }
      if (sets.length) {
        vals.push(screenId);
        await execute(`UPDATE StoryboardScreen SET ${sets.join(', ')} WHERE id = ?`, vals);
      }
      const screen = await queryOne(
        `SELECT id, project_id AS projectId, module_id AS moduleId, topic_id AS topicId, screen_no AS screenNo,
                screen_title AS screenTitle, screen_type AS screenType, bloom_level AS bloomLevel,
                estimated_time_seconds AS estimatedTimeSeconds, ost_text AS ostText, vo_script AS voScript,
                developer_notes AS developerNotes, visual_design_notes AS visualDesignNotes,
                image_generation_prompt AS imageGenerationPrompt, image_alt_text AS imageAltText,
                graphs_or_tables_prompt AS graphsOrTablesPrompt, branching_logic_json AS branchingLogicJson,
                media_placeholders_json AS mediaPlaceholdersJson, accessibility_notes AS accessibilityNotes,
                review_status AS reviewStatus, gap_flag AS gapFlag, version_no AS versionNo,
                created_at AS createdAt, updated_at AS updatedAt
         FROM StoryboardScreen WHERE id = ?`,
        [screenId]
      );
      return res.json(screen);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }
);

router.post(
  '/:screenId/generate-content',
  ensureScreenAccess,
  async (req, res) => {
    try {
      const screen = req.screen;
      const [outline, idd] = await Promise.all([
        (async () => {
          const modules = await query(
            `SELECT id, project_id AS projectId, module_no AS moduleNo, title, description,
                    learning_objectives_json AS learningObjectivesJson, seat_time_minutes AS seatTimeMinutes,
                    assessment_type AS assessmentType, created_at AS createdAt, updated_at AS updatedAt
             FROM Module WHERE project_id = ? ORDER BY module_no ASC`,
            [screen.projectId]
          );
          for (const mod of modules) {
            mod.topics = await query(
              `SELECT id, module_id AS moduleId, topic_no AS topicNo, title, key_learning_points_json AS keyLearningPointsJson,
                      suggested_activity AS suggestedActivity, source_reference AS sourceReference,
                      gap_flags_json AS gapFlagsJson, created_at AS createdAt, updated_at AS updatedAt
               FROM Topic WHERE module_id = ? ORDER BY topic_no ASC`,
              [mod.id]
            );
          }
          return modules;
        })(),
        queryOne(
          `SELECT * FROM IddDocument WHERE project_id = ? ORDER BY version_no DESC LIMIT 1`,
          [screen.projectId]
        ),
      ]);
      const guidelineContext = await loadGuidelineContext(screen.projectId);
      const fullScreen = await findScreenFull(screen.id);
      const prompt = aiService.buildStoryboardPrompt(fullScreen, outline, idd, guidelineContext);
      let updated = null;
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const { json } = await aiService.generateContent(prompt, {}, 'storyboard_screen');
          if (json?.ostText != null || json?.voScript != null) {
            await execute(
              `UPDATE StoryboardScreen SET
                ost_text = ?, vo_script = ?, developer_notes = ?, visual_design_notes = ?,
                image_generation_prompt = ?, image_alt_text = ?, media_placeholders_json = ?,
                graphs_or_tables_prompt = ?, estimated_time_seconds = ?
               WHERE id = ?`,
              [
                stripHtml(String(json.ostText ?? '')),
                stripHtml(String(json.voScript ?? '')),
                stripHtml(String(json.developerNotes ?? '')),
                stripHtml(String(json.visualDesignNotes ?? '')),
                stripHtml(String(json.imageGenerationPrompt ?? '')),
                stripHtml(String(json.imageAltText ?? '')).slice(0, 500),
                json.imagePlacement ? JSON.stringify({ image: json.imagePlacement }) : null,
                json.graphsOrTables != null ? JSON.stringify(json.graphsOrTables) : '',
                json.estimatedTimeSeconds ?? screen.estimatedTimeSeconds,
                screen.id,
              ]
            );
            updated = await queryOne(
              `SELECT id, project_id AS projectId, module_id AS moduleId, topic_id AS topicId, screen_no AS screenNo,
                      screen_title AS screenTitle, screen_type AS screenType, bloom_level AS bloomLevel,
                      estimated_time_seconds AS estimatedTimeSeconds, ost_text AS ostText, vo_script AS voScript,
                      developer_notes AS developerNotes, visual_design_notes AS visualDesignNotes,
                      image_generation_prompt AS imageGenerationPrompt, image_alt_text AS imageAltText,
                      graphs_or_tables_prompt AS graphsOrTablesPrompt, branching_logic_json AS branchingLogicJson,
                      media_placeholders_json AS mediaPlaceholdersJson, accessibility_notes AS accessibilityNotes,
                      review_status AS reviewStatus, gap_flag AS gapFlag, version_no AS versionNo,
                      created_at AS createdAt, updated_at AS updatedAt
               FROM StoryboardScreen WHERE id = ?`,
              [screen.id]
            );
            break;
          }
        } catch (aiErr) {
          logger.warn(`Screen content generation failed (attempt ${attempt}/2):`, aiErr.message);
          if (attempt === 2) throw aiErr;
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
      if (!updated) {
        updated = await queryOne(
          `SELECT id, project_id AS projectId, module_id AS moduleId, topic_id AS topicId, screen_no AS screenNo,
                  screen_title AS screenTitle, screen_type AS screenType, bloom_level AS bloomLevel,
                  estimated_time_seconds AS estimatedTimeSeconds, ost_text AS ostText, vo_script AS voScript,
                  developer_notes AS developerNotes, visual_design_notes AS visualDesignNotes,
                  image_generation_prompt AS imageGenerationPrompt, image_alt_text AS imageAltText,
                  graphs_or_tables_prompt AS graphsOrTablesPrompt, branching_logic_json AS branchingLogicJson,
                  media_placeholders_json AS mediaPlaceholdersJson, accessibility_notes AS accessibilityNotes,
                  review_status AS reviewStatus, gap_flag AS gapFlag, version_no AS versionNo,
                  created_at AS createdAt, updated_at AS updatedAt
           FROM StoryboardScreen WHERE id = ?`,
          [screen.id]
        );
      }
      return res.json(updated);
    } catch (err) {
      logger.error('Screen content generation error:', err.message);
      return res.status(500).json({ error: err.message });
    }
  }
);

router.post(
  '/:screenId/comments',
  [body('commentText').trim().notEmpty()],
  ensureScreenAccess,
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
      const ins = await execute(
        `INSERT INTO StoryboardComment (screen_id, user_id, comment_text) VALUES (?, ?, ?)`,
        [req.screen.id, req.user.id, req.body.commentText]
      );
      const row = await queryOne(
        `SELECT c.id, c.screen_id AS screenId, c.user_id AS userId, c.comment_text AS commentText,
                c.created_at AS createdAt, c.updated_at AS updatedAt,
                u.full_name AS userFullName, u.email AS userEmail
         FROM StoryboardComment c
         INNER JOIN User u ON u.id = c.user_id
         WHERE c.id = ?`,
        [ins.insertId]
      );
      const comment = {
        id: row.id,
        screenId: row.screenId,
        userId: row.userId,
        commentText: row.commentText,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        user: { fullName: row.userFullName, email: row.userEmail },
      };
      return res.status(201).json(comment);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }
);

router.get('/:screenId/comments', ensureScreenAccess, async (req, res) => {
  try {
    const rows = await query(
      `SELECT c.id, c.screen_id AS screenId, c.user_id AS userId, c.comment_text AS commentText,
              c.created_at AS createdAt, c.updated_at AS updatedAt,
              u.full_name AS userFullName, u.email AS userEmail
       FROM StoryboardComment c
       INNER JOIN User u ON u.id = c.user_id
       WHERE c.screen_id = ?
       ORDER BY c.created_at ASC`,
      [req.screen.id]
    );
    const comments = rows.map((row) => ({
      id: row.id,
      screenId: row.screenId,
      userId: row.userId,
      commentText: row.commentText,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      user: { fullName: row.userFullName, email: row.userEmail },
    }));
    return res.json(comments);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
