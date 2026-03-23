import { Router } from 'express';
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

router.post('/generate-outline', async (req, res) => {
  try {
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
    if (!brief || !params) {
      return res.status(400).json({ error: 'Content brief and parameters required first' });
    }
    const contentBrief = {
      topicSummary: brief.topicSummary,
      keyThemesJson: brief.keyThemesJson,
      complexityLevel: brief.complexityLevel,
    };
    const projectParams = {
      targetAudience: params.targetAudience,
      trainingFunction: params.trainingFunction,
      learningObjectivesJson: params.learningObjectivesJson,
    };
    const moduleCount = Math.min(8, Math.max(2, parseInt(req.body?.moduleCount, 10) || 4));
    const prompt = aiService.buildContentOutlinePrompt(contentBrief, projectParams, moduleCount);
    let json;
    try {
      const result = await aiService.generateContent(prompt, {}, 'outline', { temperature: 0.6 });
      json = result.json;
    } catch (aiErr) {
      logger.error('Outline generation AI error:', aiErr.message);
      return res.status(500).json({
        error: aiErr.message?.includes('aborted')
          ? 'AI request timed out. Try again.'
          : aiErr.message || 'AI generation failed',
      });
    }

    const modulesData = Array.isArray(json?.modules) ? json.modules : [];
    await prisma.module.deleteMany({ where: { projectId } });

    for (const m of modulesData) {
      const module = await prisma.module.create({
        data: {
          projectId,
          moduleNo: m.moduleNo || 1,
          title: m.title || 'Untitled',
          description: m.description,
          learningObjectivesJson: m.learningObjectives
            ? JSON.stringify(m.learningObjectives)
            : null,
          seatTimeMinutes: m.seatTimeMinutes,
          assessmentType: m.assessmentType,
        },
      });
      const topics = m.topics || [];
      for (let i = 0; i < topics.length; i++) {
        const t = topics[i];
        await prisma.topic.create({
          data: {
            moduleId: module.id,
            topicNo: t.topicNo ?? i + 1,
            title: t.title || 'Untitled',
            keyLearningPointsJson: t.keyLearningPoints
              ? JSON.stringify(t.keyLearningPoints)
              : null,
            suggestedActivity: t.suggestedActivity,
            sourceReference: t.sourceReference,
            gapFlagsJson: t.gapFlag ? JSON.stringify([t.gapFlag]) : null,
          },
        });
      }
    }

    await prisma.project.update({
      where: { id: projectId },
      data: { currentStage: 'stage2' },
    });

    const modules = await prisma.module.findMany({
      where: { projectId },
      include: { topics: true },
      orderBy: { moduleNo: 'asc' },
    });
    return res.json({ modules });
  } catch (err) {
    logger.error('Outline generation error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

router.get('/outline', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const modules = await prisma.module.findMany({
      where: { projectId },
      include: { topics: true },
      orderBy: { moduleNo: 'asc' },
    });
    return res.json({ modules });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/outline/module/:moduleId', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const moduleId = parseInt(req.params.moduleId, 10);
    const module = await prisma.module.findFirst({
      where: { id: moduleId, projectId },
    });
    if (!module) return res.status(404).json({ error: 'Module not found' });
    const { title, description, seatTimeMinutes } = req.body;
    const updated = await prisma.module.update({
      where: { id: moduleId },
      data: {
        ...(title !== undefined && { title }),
        ...(description !== undefined && { description }),
        ...(seatTimeMinutes !== undefined && { seatTimeMinutes }),
      },
    });
    return res.json(updated);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/outline/topic/:topicId', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const topicId = parseInt(req.params.topicId, 10);
    const topic = await prisma.topic.findFirst({
      where: { id: topicId, module: { projectId } },
    });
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
    const data = {};
    if (title !== undefined) data.title = title;
    if (keyLearningPointsJson !== undefined) data.keyLearningPointsJson = keyLearningPointsJson;
    const updated = await prisma.topic.update({
      where: { id: topicId },
      data,
    });
    return res.json(updated);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
