import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { prisma } from '../lib/prisma.js';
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
  const project = await prisma.project.findFirst({
    where: { id: projectId, createdBy: req.user.id },
  });
  if (!project) return res.status(404).json({ error: 'Project not found' });
  req.project = project;
  next();
}

router.use(ensureProjectAccess);

router.get('/', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const params = await prisma.projectParameter.findFirst({
      where: { projectId },
      orderBy: { versionNo: 'desc' },
    });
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
      prisma.contentBrief.findFirst({
        where: { projectId },
        orderBy: { versionNo: 'desc' },
      }),
      prisma.projectParameter.findFirst({
        where: { projectId },
        orderBy: { versionNo: 'desc' },
      }),
    ]);
    const contentBrief = brief ? { topicSummary: brief.topicSummary, keyThemesJson: brief.keyThemesJson } : {};
    const existingParams = params ? params : {};
    const prompt = aiService.buildProjectParametersSuggestionPrompt(
      section.replace(/_/g, ' '),
      contentBrief,
      existingParams
    );
    const { text } = await aiService.generateContent(prompt, {}, 'parameters_suggest');
    return res.json({ suggestion: text });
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
      const existing = await prisma.projectParameter.findFirst({
        where: { projectId },
        orderBy: { versionNo: 'desc' },
      });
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
      const params = await prisma.projectParameter.create({
        data: { ...data, projectId },
      });
      await prisma.project.update({
        where: { id: projectId },
        data: { currentStage: 'stage1' },
      });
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
      const params = await prisma.projectParameter.create({ data });
      await prisma.project.update({
        where: { id: projectId },
        data: { currentStage: 'stage1' },
      });
      return res.status(201).json(params);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }
);

router.get('/summary', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const params = await prisma.projectParameter.findFirst({
      where: { projectId },
      orderBy: { versionNo: 'desc' },
    });
    return res.json(params || null);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
