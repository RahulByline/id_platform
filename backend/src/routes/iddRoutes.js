import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { queryOne, execute, query } from '../lib/db.js';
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

const IDD_SELECT = `id, project_id AS projectId, version_no AS versionNo, project_overview AS projectOverview,
  learning_architecture AS learningArchitecture, instructional_strategy AS instructionalStrategy,
  learner_journey_map_json AS learnerJourneyMapJson, assessment_blueprint_json AS assessmentBlueprintJson,
  content_gap_report_json AS contentGapReportJson, sme_client_register_json AS smeClientRegisterJson,
  accessibility_localization AS accessibilityLocalization, technical_delivery_notes AS technicalDeliveryNotes,
  ai_generated AS aiGenerated, created_by AS createdBy, created_at AS createdAt, updated_at AS updatedAt`;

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

router.post('/generate-idd', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const [brief, params, modules] = await Promise.all([
      queryOne(
        `SELECT topic_summary AS topicSummary, key_themes_json AS keyThemesJson, complexity_level AS complexityLevel,
                seat_time_estimate AS seatTimeEstimate, structural_assessment AS structuralAssessment,
                identified_gaps_json AS identifiedGapsJson, sme_dependency_flags_json AS smeDependencyFlagsJson,
                tone_style AS toneStyle
         FROM ContentBrief WHERE project_id = ? ORDER BY version_no DESC LIMIT 1`,
        [projectId]
      ),
      queryOne(
        `SELECT target_audience AS targetAudience, training_function AS trainingFunction,
                client_information_json AS clientInformationJson, nature_of_business AS natureOfBusiness,
                learning_objectives_json AS learningObjectivesJson, expected_final_output_json AS expectedFinalOutputJson,
                instructional_treatment_json AS instructionalTreatmentJson, instructional_methodologies_json AS instructionalMethodologiesJson,
                duration_seat_time_json AS durationSeatTimeJson, assessment_strategy_json AS assessmentStrategyJson,
                language_json AS languageJson, region_locale_json AS regionLocaleJson
         FROM ProjectParameter WHERE project_id = ? ORDER BY version_no DESC LIMIT 1`,
        [projectId]
      ),
      loadModulesWithTopics(projectId),
    ]);
    if (!brief || !params) {
      return res.status(400).json({ error: 'Content brief and parameters required' });
    }
    const outline = modules.map((m) => ({
      ...m,
      topics: m.topics,
    }));
    const prompt = aiService.buildIDDPrompt(brief, params, outline);
    const { json } = await aiService.generateContent(prompt, {}, 'idd', { temperature: 0.6 });

    const toStr = (v) => (v == null ? null : typeof v === 'string' ? v : JSON.stringify(v));

    const ins = await execute(
      `INSERT INTO IddDocument (
        project_id, version_no, project_overview, learning_architecture, instructional_strategy,
        learner_journey_map_json, assessment_blueprint_json, content_gap_report_json, sme_client_register_json,
        accessibility_localization, technical_delivery_notes, ai_generated, created_by
      ) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      [
        projectId,
        toStr(json?.projectOverview),
        toStr(json?.learningArchitecture),
        toStr(json?.instructionalStrategy),
        json?.learnerJourneyMap ? JSON.stringify(json.learnerJourneyMap) : null,
        json?.assessmentBlueprint ? JSON.stringify(json.assessmentBlueprint) : null,
        json?.contentGapReport ? JSON.stringify(json.contentGapReport) : null,
        json?.smeClientRegister ? JSON.stringify(json.smeClientRegister) : null,
        toStr(json?.accessibilityLocalization),
        toStr(json?.technicalDeliveryNotes),
        req.user.id,
      ]
    );
    const idd = await queryOne(`SELECT ${IDD_SELECT} FROM IddDocument WHERE id = ?`, [ins.insertId]);
    return res.json(idd);
  } catch (err) {
    logger.error('IDD generation error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

router.get('/idd', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const idd = await queryOne(
      `SELECT ${IDD_SELECT} FROM IddDocument WHERE project_id = ? ORDER BY version_no DESC LIMIT 1`,
      [projectId]
    );
    return res.json(idd || null);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put(
  '/idd',
  [
    body('projectOverview').optional().trim(),
    body('learningArchitecture').optional().trim(),
    body('instructionalStrategy').optional().trim(),
    body('learnerJourneyMapJson').optional(),
    body('assessmentBlueprintJson').optional(),
    body('contentGapReportJson').optional(),
    body('smeClientRegisterJson').optional(),
    body('accessibilityLocalization').optional().trim(),
    body('technicalDeliveryNotes').optional().trim(),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
      const projectId = parseInt(req.params.id, 10);
      const existing = await queryOne(
        `SELECT version_no AS versionNo FROM IddDocument WHERE project_id = ? ORDER BY version_no DESC LIMIT 1`,
        [projectId]
      );
      const versionNo = (existing?.versionNo || 0) + 1;
      const data = {
        projectId,
        versionNo,
        aiGenerated: false,
        projectOverview: req.body.projectOverview,
        learningArchitecture: req.body.learningArchitecture,
        instructionalStrategy: req.body.instructionalStrategy,
        learnerJourneyMapJson: req.body.learnerJourneyMapJson
          ? JSON.stringify(req.body.learnerJourneyMapJson)
          : undefined,
        assessmentBlueprintJson: req.body.assessmentBlueprintJson
          ? JSON.stringify(req.body.assessmentBlueprintJson)
          : undefined,
        contentGapReportJson: req.body.contentGapReportJson
          ? JSON.stringify(req.body.contentGapReportJson)
          : undefined,
        smeClientRegisterJson: req.body.smeClientRegisterJson
          ? JSON.stringify(req.body.smeClientRegisterJson)
          : undefined,
        accessibilityLocalization: req.body.accessibilityLocalization,
        technicalDeliveryNotes: req.body.technicalDeliveryNotes,
      };
      const ins = await execute(
        `INSERT INTO IddDocument (
          project_id, version_no, project_overview, learning_architecture, instructional_strategy,
          learner_journey_map_json, assessment_blueprint_json, content_gap_report_json, sme_client_register_json,
          accessibility_localization, technical_delivery_notes, ai_generated
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        [
          data.projectId,
          data.versionNo,
          data.projectOverview ?? null,
          data.learningArchitecture ?? null,
          data.instructionalStrategy ?? null,
          data.learnerJourneyMapJson ?? null,
          data.assessmentBlueprintJson ?? null,
          data.contentGapReportJson ?? null,
          data.smeClientRegisterJson ?? null,
          data.accessibilityLocalization ?? null,
          data.technicalDeliveryNotes ?? null,
        ]
      );
      const idd = await queryOne(`SELECT ${IDD_SELECT} FROM IddDocument WHERE id = ?`, [ins.insertId]);
      return res.json(idd);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }
);

export default router;
