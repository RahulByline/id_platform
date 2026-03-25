import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { queryOne, execute } from '../lib/db.js';
import * as aiService from '../services/aiService.js';
import { logger } from '../utils/logger.js';

const router = Router({ mergeParams: true });

const SECTIONS = [
  'target_audience',
  'training_function',
  'client_information',
  'nature_of_business',
  'learning_objectives',
  'expected_final_output',
  'instructional_treatment',
  'instructional_methodologies',
  'duration_seat_time',
  'assessment_strategy',
  'language',
  'region_locale',
];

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

const PARAM_ROW = `id, project_id AS projectId, target_audience AS targetAudience, training_function AS trainingFunction,
  client_information_json AS clientInformationJson, nature_of_business AS natureOfBusiness,
  learning_objectives_json AS learningObjectivesJson, expected_final_output_json AS expectedFinalOutputJson,
  instructional_treatment_json AS instructionalTreatmentJson, instructional_methodologies_json AS instructionalMethodologiesJson,
  duration_seat_time_json AS durationSeatTimeJson, assessment_strategy_json AS assessmentStrategyJson,
  language_json AS languageJson, region_locale_json AS regionLocaleJson, ai_generated_flags_json AS aiGeneratedFlagsJson,
  version_no AS versionNo, created_at AS createdAt, updated_at AS updatedAt`;

const BRIEF_ROW = `topic_summary AS topicSummary, key_themes_json AS keyThemesJson`;

router.get('/', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const params = await queryOne(
      `SELECT ${PARAM_ROW} FROM ProjectParameter WHERE project_id = ? ORDER BY version_no DESC LIMIT 1`,
      [projectId]
    );
    return res.json(params || null);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/ai-suggest/:section', async (req, res) => {
  try {
    const section = req.params.section;
    if (!SECTIONS.includes(section)) {
      return res.status(400).json({ error: 'Invalid section' });
    }
    const projectId = parseInt(req.params.id, 10);
    const [brief, params] = await Promise.all([
      queryOne(
        `SELECT ${BRIEF_ROW} FROM ContentBrief WHERE project_id = ? ORDER BY version_no DESC LIMIT 1`,
        [projectId]
      ),
      queryOne(
        `SELECT ${PARAM_ROW} FROM ProjectParameter WHERE project_id = ? ORDER BY version_no DESC LIMIT 1`,
        [projectId]
      ),
    ]);
    const contentBrief = brief ? { topicSummary: brief.topicSummary, keyThemesJson: brief.keyThemesJson } : {};
    const existingParams = params ? params : {};
    const prompt = aiService.buildProjectParametersSuggestionPrompt(
      section.replace(/_/g, ' '),
      contentBrief,
      existingParams
    );
    const { text } = await aiService.generateContent(prompt, {}, 'parameters_suggest');
    let suggestion = String(text || '');
    // Remove any accidental markdown code fences.
    suggestion = suggestion.replace(/```[\s\S]*?```/g, '').trim();

    // Convert inline single-asterisk emphasis (*text*) into **bold**.
    // Avoid touching **bold** by requiring the wrapping * to not be adjacent to another '*'.
    suggestion = suggestion.replace(/(^|[^*])\*([^*\n]+)\*(?=[^*]|$)/g, (_m, p1, p2) => `${p1}**${p2}**`);

    // Replace stray "* " bullet lines with a non-star bullet.
    // This keeps "**bold**" intact (double-asterisk won't match /^ *\*\s+/).
    suggestion = suggestion.replace(/^\s*\*\s+/gm, '• ');

    // Remove any remaining isolated '*' characters (but keep '**' intact).
    suggestion = suggestion.replace(/(^|[^*])\*(?=[^*]|$)/g, '$1');

    // Normalize excessive whitespace.
    suggestion = suggestion.replace(/\n{3,}/g, '\n\n').trim();
    return res.json({ suggestion });
  } catch (err) {
    logger.error('AI suggest error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

router.put(
  '/',
  [
    body('targetAudience').optional().trim(),
    body('trainingFunction').optional().trim(),
    body('clientInformationJson').optional(),
    body('natureOfBusiness').optional().trim(),
    body('learningObjectivesJson').optional(),
    body('expectedFinalOutputJson').optional(),
    body('instructionalTreatmentJson').optional(),
    body('instructionalMethodologiesJson').optional(),
    body('durationSeatTimeJson').optional(),
    body('assessmentStrategyJson').optional(),
    body('languageJson').optional(),
    body('regionLocaleJson').optional(),
    body('aiGeneratedFlagsJson').optional(),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
      const projectId = parseInt(req.params.id, 10);
      const existing = await queryOne(
        `SELECT version_no AS versionNo FROM ProjectParameter WHERE project_id = ? ORDER BY version_no DESC LIMIT 1`,
        [projectId]
      );
      const versionNo = (existing?.versionNo || 0) + 1;
      const data = {
        projectId,
        versionNo,
        targetAudience: req.body.targetAudience,
        trainingFunction: req.body.trainingFunction,
        clientInformationJson: req.body.clientInformationJson
          ? JSON.stringify(req.body.clientInformationJson)
          : undefined,
        natureOfBusiness: req.body.natureOfBusiness,
        learningObjectivesJson: req.body.learningObjectivesJson
          ? JSON.stringify(req.body.learningObjectivesJson)
          : undefined,
        expectedFinalOutputJson: req.body.expectedFinalOutputJson
          ? JSON.stringify(req.body.expectedFinalOutputJson)
          : undefined,
        instructionalTreatmentJson: req.body.instructionalTreatmentJson
          ? JSON.stringify(req.body.instructionalTreatmentJson)
          : undefined,
        instructionalMethodologiesJson: req.body.instructionalMethodologiesJson
          ? JSON.stringify(req.body.instructionalMethodologiesJson)
          : undefined,
        durationSeatTimeJson: req.body.durationSeatTimeJson
          ? JSON.stringify(req.body.durationSeatTimeJson)
          : undefined,
        assessmentStrategyJson: req.body.assessmentStrategyJson
          ? JSON.stringify(req.body.assessmentStrategyJson)
          : undefined,
        languageJson: req.body.languageJson ? JSON.stringify(req.body.languageJson) : undefined,
        regionLocaleJson: req.body.regionLocaleJson
          ? JSON.stringify(req.body.regionLocaleJson)
          : undefined,
        aiGeneratedFlagsJson: req.body.aiGeneratedFlagsJson
          ? JSON.stringify(req.body.aiGeneratedFlagsJson)
          : undefined,
      };
      const ins = await execute(
        `INSERT INTO ProjectParameter (
          project_id, version_no, target_audience, training_function, client_information_json, nature_of_business,
          learning_objectives_json, expected_final_output_json, instructional_treatment_json, instructional_methodologies_json,
          duration_seat_time_json, assessment_strategy_json, language_json, region_locale_json, ai_generated_flags_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          data.projectId,
          data.versionNo,
          data.targetAudience ?? null,
          data.trainingFunction ?? null,
          data.clientInformationJson ?? null,
          data.natureOfBusiness ?? null,
          data.learningObjectivesJson ?? null,
          data.expectedFinalOutputJson ?? null,
          data.instructionalTreatmentJson ?? null,
          data.instructionalMethodologiesJson ?? null,
          data.durationSeatTimeJson ?? null,
          data.assessmentStrategyJson ?? null,
          data.languageJson ?? null,
          data.regionLocaleJson ?? null,
          data.aiGeneratedFlagsJson ?? null,
        ]
      );
      await execute(`UPDATE Project SET current_stage = 'stage1' WHERE id = ?`, [projectId]);
      const params = await queryOne(`SELECT ${PARAM_ROW} FROM ProjectParameter WHERE id = ?`, [ins.insertId]);
      return res.json(params);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }
);

router.post(
  '/',
  [
    body('targetAudience').optional().trim(),
    body('trainingFunction').optional().trim(),
    body('clientInformationJson').optional(),
    body('natureOfBusiness').optional().trim(),
    body('learningObjectivesJson').optional(),
    body('expectedFinalOutputJson').optional(),
    body('instructionalTreatmentJson').optional(),
    body('instructionalMethodologiesJson').optional(),
    body('durationSeatTimeJson').optional(),
    body('assessmentStrategyJson').optional(),
    body('languageJson').optional(),
    body('regionLocaleJson').optional(),
    body('aiGeneratedFlagsJson').optional(),
  ],
  async (req, res) => {
    try {
      const projectId = parseInt(req.params.id, 10);
      const data = {
        projectId,
        versionNo: 1,
        targetAudience: req.body.targetAudience,
        trainingFunction: req.body.trainingFunction,
        clientInformationJson: req.body.clientInformationJson
          ? JSON.stringify(req.body.clientInformationJson)
          : null,
        natureOfBusiness: req.body.natureOfBusiness,
        learningObjectivesJson: req.body.learningObjectivesJson
          ? JSON.stringify(req.body.learningObjectivesJson)
          : null,
        expectedFinalOutputJson: req.body.expectedFinalOutputJson
          ? JSON.stringify(req.body.expectedFinalOutputJson)
          : null,
        instructionalTreatmentJson: req.body.instructionalTreatmentJson
          ? JSON.stringify(req.body.instructionalTreatmentJson)
          : null,
        instructionalMethodologiesJson: req.body.instructionalMethodologiesJson
          ? JSON.stringify(req.body.instructionalMethodologiesJson)
          : null,
        durationSeatTimeJson: req.body.durationSeatTimeJson
          ? JSON.stringify(req.body.durationSeatTimeJson)
          : null,
        assessmentStrategyJson: req.body.assessmentStrategyJson
          ? JSON.stringify(req.body.assessmentStrategyJson)
          : null,
        languageJson: req.body.languageJson ? JSON.stringify(req.body.languageJson) : null,
        regionLocaleJson: req.body.regionLocaleJson
          ? JSON.stringify(req.body.regionLocaleJson)
          : null,
        aiGeneratedFlagsJson: req.body.aiGeneratedFlagsJson
          ? JSON.stringify(req.body.aiGeneratedFlagsJson)
          : null,
      };
      const ins = await execute(
        `INSERT INTO ProjectParameter (
          project_id, version_no, target_audience, training_function, client_information_json, nature_of_business,
          learning_objectives_json, expected_final_output_json, instructional_treatment_json, instructional_methodologies_json,
          duration_seat_time_json, assessment_strategy_json, language_json, region_locale_json, ai_generated_flags_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          data.projectId,
          data.versionNo,
          data.targetAudience,
          data.trainingFunction,
          data.clientInformationJson,
          data.natureOfBusiness,
          data.learningObjectivesJson,
          data.expectedFinalOutputJson,
          data.instructionalTreatmentJson,
          data.instructionalMethodologiesJson,
          data.durationSeatTimeJson,
          data.assessmentStrategyJson,
          data.languageJson,
          data.regionLocaleJson,
          data.aiGeneratedFlagsJson,
        ]
      );
      await execute(`UPDATE Project SET current_stage = 'stage1' WHERE id = ?`, [projectId]);
      const params = await queryOne(`SELECT ${PARAM_ROW} FROM ProjectParameter WHERE id = ?`, [ins.insertId]);
      return res.status(201).json(params);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }
);

router.get('/summary', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const params = await queryOne(
      `SELECT ${PARAM_ROW} FROM ProjectParameter WHERE project_id = ? ORDER BY version_no DESC LIMIT 1`,
      [projectId]
    );
    return res.json(params || null);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
