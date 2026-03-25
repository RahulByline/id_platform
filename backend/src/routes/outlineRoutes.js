import { Router } from 'express';
import { query, queryOne, execute } from '../lib/db.js';
import * as aiService from '../services/aiService.js';
import { logger } from '../utils/logger.js';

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

const MODULE_ROW = `id, project_id AS projectId, module_no AS moduleNo, title, description,
  learning_objectives_json AS learningObjectivesJson, seat_time_minutes AS seatTimeMinutes,
  assessment_type AS assessmentType, created_at AS createdAt, updated_at AS updatedAt`;

const TOPIC_ROW = `id, module_id AS moduleId, topic_no AS topicNo, title, key_learning_points_json AS keyLearningPointsJson,
  suggested_activity AS suggestedActivity, source_reference AS sourceReference, gap_flags_json AS gapFlagsJson,
  created_at AS createdAt, updated_at AS updatedAt`;

async function loadModulesWithTopics(projectId) {
  const modules = await query(
    `SELECT ${MODULE_ROW} FROM Module WHERE project_id = ? ORDER BY module_no ASC`,
    [projectId]
  );
  const mids = modules.map((m) => m.id);
  if (!mids.length) return modules;
  const placeholders = mids.map(() => '?').join(',');
  const topics = await query(
    `SELECT ${TOPIC_ROW} FROM Topic WHERE module_id IN (${placeholders}) ORDER BY topic_no ASC`,
    mids
  );
  const byMod = new Map();
  for (const t of topics) {
    if (!byMod.has(t.moduleId)) byMod.set(t.moduleId, []);
    byMod.get(t.moduleId).push(t);
  }
  for (const m of modules) {
    m.topics = byMod.get(m.id) || [];
  }
  return modules;
}

router.post('/generate-outline', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const [brief, params] = await Promise.all([
      queryOne(
        `SELECT id FROM ContentBrief WHERE project_id = ? ORDER BY version_no DESC LIMIT 1`,
        [projectId]
      ),
      queryOne(
        `SELECT id FROM ProjectParameter WHERE project_id = ? ORDER BY version_no DESC LIMIT 1`,
        [projectId]
      ),
    ]);
    if (!brief || !params) {
      return res.status(400).json({ error: 'Content brief and parameters required first' });
    }
    const briefRow = await queryOne(
      `SELECT topic_summary AS topicSummary, key_themes_json AS keyThemesJson, complexity_level AS complexityLevel,
              structural_assessment AS structuralAssessment, identified_gaps_json AS identifiedGapsJson, tone_style AS toneStyle
       FROM ContentBrief WHERE project_id = ? ORDER BY version_no DESC LIMIT 1`,
      [projectId]
    );
    const paramsRow = await queryOne(
      `SELECT target_audience AS targetAudience, training_function AS trainingFunction,
              learning_objectives_json AS learningObjectivesJson
       FROM ProjectParameter WHERE project_id = ? ORDER BY version_no DESC LIMIT 1`,
      [projectId]
    );
    const contentBrief = {
      topicSummary: briefRow.topicSummary,
      keyThemesJson: briefRow.keyThemesJson,
      complexityLevel: briefRow.complexityLevel,
      structuralAssessment: briefRow.structuralAssessment,
      identifiedGapsJson: briefRow.identifiedGapsJson,
      toneStyle: briefRow.toneStyle,
    };
    const projectParams = {
      targetAudience: paramsRow.targetAudience,
      trainingFunction: paramsRow.trainingFunction,
      learningObjectivesJson: paramsRow.learningObjectivesJson,
    };
    const moduleCount = Math.min(8, Math.max(2, parseInt(req.body?.moduleCount, 10) || 4));
    const prompt = aiService.buildContentOutlinePrompt(contentBrief, projectParams, moduleCount);
    let json;
    let aiText;
    try {
      const result = await aiService.generateContent(prompt, {}, 'outline', { temperature: 0.4, maxTokens: 8192 });
      aiText = result.text;
      json = result.json;
    } catch (aiErr) {
      logger.error('Outline generation AI error:', aiErr.message);
      return res.status(500).json({
        error: aiErr.message?.includes('aborted')
          ? 'AI request timed out. Try again.'
          : aiErr.message || 'AI generation failed',
      });
    }

    if (!json || !Array.isArray(json.modules) || json.modules.length === 0) {
      const tryParseFromText = (text) => {
        if (!text || typeof text !== 'string') return null;
        const cleaned = text
          .replace(/```json\s*/g, '')
          .replace(/```/g, '')
          .trim();
        try {
          return JSON.parse(cleaned);
        } catch {
          const start = cleaned.indexOf('{');
          const end = cleaned.lastIndexOf('}');
          if (start >= 0 && end > start) {
            const candidate = cleaned.slice(start, end + 1);
            try {
              return JSON.parse(candidate);
            } catch {
              return null;
            }
          }
          return null;
        }
      };

      const extracted = tryParseFromText(aiText);
      if (extracted?.modules && Array.isArray(extracted.modules) && extracted.modules.length > 0) {
        json = extracted;
      } else {
        const preview = String(aiText ?? '').slice(0, 1000);
        logger.error('Outline invalid JSON and fallback parse failed. Preview:', preview);
        return res.status(500).json({
          error: `AI returned invalid outline JSON. Regenerate and try again. Preview: ${preview}`,
        });
      }
    }

    const modulesData = json.modules;
    await execute(`DELETE FROM Module WHERE project_id = ?`, [projectId]);

    for (const m of modulesData) {
      const ins = await execute(
        `INSERT INTO Module (project_id, module_no, title, description, learning_objectives_json, seat_time_minutes, assessment_type)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          projectId,
          m.moduleNo || 1,
          m.title || 'Untitled',
          m.description ?? null,
          m.learningObjectives ? JSON.stringify(m.learningObjectives) : null,
          m.seatTimeMinutes ?? null,
          m.assessmentType ?? null,
        ]
      );
      const moduleId = ins.insertId;
      const topics = m.topics || [];
      for (let i = 0; i < topics.length; i++) {
        const t = topics[i];
        await execute(
          `INSERT INTO Topic (module_id, topic_no, title, key_learning_points_json, suggested_activity, source_reference, gap_flags_json)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            moduleId,
            t.topicNo ?? i + 1,
            t.title || 'Untitled',
            t.keyLearningPoints ? JSON.stringify(t.keyLearningPoints) : null,
            t.suggestedActivity ?? null,
            t.sourceReference ?? null,
            t.gapFlag ? JSON.stringify([t.gapFlag]) : null,
          ]
        );
      }
    }

    await execute(`UPDATE Project SET current_stage = 'stage2' WHERE id = ?`, [projectId]);

    const modules = await loadModulesWithTopics(projectId);
    return res.json({ modules });
  } catch (err) {
    logger.error('Outline generation error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

router.get('/outline', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const modules = await loadModulesWithTopics(projectId);
    return res.json({ modules });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/outline/module/:moduleId', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const moduleId = parseInt(req.params.moduleId, 10);
    const module = await queryOne(
      `SELECT id FROM Module WHERE id = ? AND project_id = ?`,
      [moduleId, projectId]
    );
    if (!module) return res.status(404).json({ error: 'Module not found' });
    const { title, description, seatTimeMinutes } = req.body;
    const sets = [];
    const vals = [];
    if (title !== undefined) {
      sets.push('title = ?');
      vals.push(title);
    }
    if (description !== undefined) {
      sets.push('description = ?');
      vals.push(description);
    }
    if (seatTimeMinutes !== undefined) {
      sets.push('seat_time_minutes = ?');
      vals.push(seatTimeMinutes);
    }
    if (sets.length) {
      vals.push(moduleId);
      await execute(`UPDATE Module SET ${sets.join(', ')} WHERE id = ?`, vals);
    }
    const updated = await queryOne(`SELECT ${MODULE_ROW} FROM Module WHERE id = ?`, [moduleId]);
    return res.json(updated);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/outline/topic/:topicId', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const topicId = parseInt(req.params.topicId, 10);
    const topic = await queryOne(
      `SELECT t.id FROM Topic t
       INNER JOIN Module m ON m.id = t.module_id
       WHERE t.id = ? AND m.project_id = ?`,
      [topicId, projectId]
    );
    if (!topic) return res.status(404).json({ error: 'Topic not found' });
    const { title, keyLearningPoints } = req.body;
    let keyLearningPointsJson;
    if (keyLearningPoints !== undefined) {
      const points = Array.isArray(keyLearningPoints)
        ? keyLearningPoints
        : typeof keyLearningPoints === 'string'
          ? keyLearningPoints.split('\n').map((s) => s.replace(/^[–\-]\s*/, '').trim()).filter(Boolean)
          : [];
      keyLearningPointsJson = JSON.stringify(points);
    }
    const sets = [];
    const vals = [];
    if (title !== undefined) {
      sets.push('title = ?');
      vals.push(title);
    }
    if (keyLearningPointsJson !== undefined) {
      sets.push('key_learning_points_json = ?');
      vals.push(keyLearningPointsJson);
    }
    if (sets.length) {
      vals.push(topicId);
      await execute(`UPDATE Topic SET ${sets.join(', ')} WHERE id = ?`, vals);
    }
    const updated = await queryOne(`SELECT ${TOPIC_ROW} FROM Topic WHERE id = ?`, [topicId]);
    return res.json(updated);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
