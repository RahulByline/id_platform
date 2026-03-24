import { Router } from 'express';
import { query, queryOne, execute } from '../lib/db.js';
import * as aiService from '../services/aiService.js';
import { logger } from '../utils/logger.js';
import { stripHtml } from '../utils/htmlUtils.js';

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

router.post('/generate-storyboard', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const [modules, idd] = await Promise.all([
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
    const [modules, idd] = await Promise.all([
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
          const prompt = aiService.buildStoryboardPrompt(fullScreen, outline, idd);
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
            return true;
          }
        } catch (aiErr) {
          logger.warn(`AI content failed for screen ${screen.screenNo} (attempt ${attempt}/${retries}):`, aiErr.message);
          if (attempt === retries) return false;
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
      return false;
    };

    for (const screen of created) {
      await generateForScreen(screen);
    }

    await execute(`UPDATE Project SET current_stage = 'stage3' WHERE id = ?`, [projectId]);

    const result = await listScreensWithRelations(projectId);
    return res.json({ screens: result });
  } catch (err) {
    logger.error('Storyboard with content generation error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

router.post('/regenerate-empty-content', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const [modules, idd, screens] = await Promise.all([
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
    ]);
    const emptyScreens = screens.filter((s) => !s.ostText?.trim() && !s.voScript?.trim());
    if (emptyScreens.length === 0) {
      return res.json({ screens, message: 'All screens already have content.' });
    }

    const generateForScreen = async (screen, retries = 2) => {
      for (let attempt = 1; attempt <= retries; attempt++) {
        try {
          const fullScreen = await findScreenWithRelations(screen.id);
          const prompt = aiService.buildStoryboardPrompt(fullScreen, modules, idd);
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
            return true;
          }
        } catch (aiErr) {
          logger.warn(`AI content failed for screen ${screen.screenNo} (attempt ${attempt}/${retries}):`, aiErr.message);
          if (attempt === retries) return false;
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
