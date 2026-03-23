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

router.post('/analyze-content', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const contents = await prisma.extractedContent.findMany({
      where: { file: { projectId } },
      include: { file: true },
      orderBy: [{ fileId: 'asc' }, { sequenceNo: 'asc' }],
    });

    const corpusText = contents.map((c) => c.extractedText).join('\n\n');
    const fileNames = [...new Set(contents.map((c) => c.file?.originalName).filter(Boolean))];

    if (!corpusText.trim()) {
      return res.status(400).json({ error: 'No content to analyze. Upload and parse files first.' });
    }

    const prompt = aiService.buildContentBriefPrompt(corpusText, fileNames);
    let json;
    let rawText;
    try {
      const result = await aiService.generateContent(prompt, {}, 'content_brief', { temperature: 0.5 });
      json = result.json;
      rawText = result.text;
    } catch (aiErr) {
      logger.error('Content analysis AI error:', aiErr.message);
      const msg = aiErr.message?.includes('aborted')
        ? 'AI request timed out. Try again.'
        : aiErr.message || 'AI analysis failed';
      return res.status(500).json({ error: msg });
    }

    const brief = json || {};
    if (!brief.topicSummary && rawText) {
      brief.topicSummary = String(rawText).slice(0, 2000);
    }
    const record = await prisma.contentBrief.create({
      data: {
        projectId,
        topicSummary: brief.topicSummary,
        keyThemesJson: JSON.stringify(brief.keyThemes || []),
        complexityLevel: brief.complexityLevel,
        seatTimeEstimate: brief.seatTimeEstimate,
        structuralAssessment: brief.structuralAssessment,
        identifiedGapsJson: JSON.stringify(brief.identifiedGaps || []),
        smeDependencyFlagsJson: JSON.stringify(brief.smeDependencyFlags || []),
        toneStyle: brief.toneStyle,
        aiGenerated: true,
        versionNo: 1,
      },
    });

    await prisma.project.update({
      where: { id: projectId },
      data: { aiContentBriefStatus: 'generated', currentStage: 'pre' },
    });

    return res.json(record);
  } catch (err) {
    logger.error('Content analysis error:', err.message);
    return res.status(500).json({ error: err.message || 'AI analysis failed' });
  }
});

router.get('/content-brief', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const brief = await prisma.contentBrief.findFirst({
      where: { projectId },
      orderBy: { versionNo: 'desc' },
    });
    if (!brief) return res.status(404).json({ error: 'Content brief not found' });
    return res.json(brief);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put(
  '/content-brief',
  [
    body('topicSummary').optional().trim(),
    body('keyThemesJson').optional(),
    body('complexityLevel').optional().trim(),
    body('seatTimeEstimate').optional().trim(),
    body('structuralAssessment').optional().trim(),
    body('identifiedGapsJson').optional(),
    body('smeDependencyFlagsJson').optional(),
    body('toneStyle').optional().trim(),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
      const projectId = parseInt(req.params.id, 10);
      const existing = await prisma.contentBrief.findFirst({
        where: { projectId },
        orderBy: { versionNo: 'desc' },
      });
      const versionNo = (existing?.versionNo || 0) + 1;
      const data = {
        projectId,
        versionNo,
        aiGenerated: false,
        ...req.body,
        keyThemesJson: req.body.keyThemesJson
          ? JSON.stringify(req.body.keyThemesJson)
          : existing?.keyThemesJson,
        identifiedGapsJson: req.body.identifiedGapsJson
          ? JSON.stringify(req.body.identifiedGapsJson)
          : existing?.identifiedGapsJson,
        smeDependencyFlagsJson: req.body.smeDependencyFlagsJson
          ? JSON.stringify(req.body.smeDependencyFlagsJson)
          : existing?.smeDependencyFlagsJson,
      };
      const brief = await prisma.contentBrief.create({ data });
      return res.json(brief);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }
);

export default router;
