import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { prisma } from '../lib/prisma.js';
import * as aiService from '../services/aiService.js';
import { logger } from '../utils/logger.js';

const router = Router({ mergeParams: true });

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

router.post('/generate-idd', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const [brief, params, modules] = await Promise.all([
      prisma.contentBrief.findFirst({
        where: { projectId },
        orderBy: { versionNo: 'desc' },
      }),
      prisma.projectParameter.findFirst({
        where: { projectId },
        orderBy: { versionNo: 'desc' },
      }),
      prisma.module.findMany({
        where: { projectId },
        include: { topics: true },
        orderBy: { moduleNo: 'asc' },
      }),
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

    const idd = await prisma.iddDocument.create({
      data: {
        projectId,
        versionNo: 1,
        projectOverview: toStr(json?.projectOverview),
        learningArchitecture: toStr(json?.learningArchitecture),
        instructionalStrategy: toStr(json?.instructionalStrategy),
        learnerJourneyMapJson: json?.learnerJourneyMap
          ? JSON.stringify(json.learnerJourneyMap)
          : null,
        assessmentBlueprintJson: json?.assessmentBlueprint
          ? JSON.stringify(json.assessmentBlueprint)
          : null,
        contentGapReportJson: json?.contentGapReport
          ? JSON.stringify(json.contentGapReport)
          : null,
        smeClientRegisterJson: json?.smeClientRegister
          ? JSON.stringify(json.smeClientRegister)
          : null,
        accessibilityLocalization: toStr(json?.accessibilityLocalization),
        technicalDeliveryNotes: toStr(json?.technicalDeliveryNotes),
        aiGenerated: true,
        createdBy: req.user.id,
      },
    });
    return res.json(idd);
  } catch (err) {
    logger.error('IDD generation error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

router.get('/idd', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const idd = await prisma.iddDocument.findFirst({
      where: { projectId },
      orderBy: { versionNo: 'desc' },
    });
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
      const existing = await prisma.iddDocument.findFirst({
        where: { projectId },
        orderBy: { versionNo: 'desc' },
      });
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
      const idd = await prisma.iddDocument.create({ data });
      return res.json(idd);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }
);

export default router;
