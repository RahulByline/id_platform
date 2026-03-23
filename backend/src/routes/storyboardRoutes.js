import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { prisma } from '../lib/prisma.js';
import * as aiService from '../services/aiService.js';
import { logger } from '../utils/logger.js';
import { stripHtml } from '../utils/htmlUtils.js';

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

router.post('/generate-storyboard', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const [modules, idd] = await Promise.all([
      prisma.module.findMany({
        where: { projectId },
        include: { topics: true },
        orderBy: { moduleNo: 'asc' },
      }),
      prisma.iddDocument.findFirst({
        where: { projectId },
        orderBy: { versionNo: 'desc' },
      }),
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
    await prisma.storyboardScreen.deleteMany({ where: { projectId } });
    for (const s of screens) {
      await prisma.storyboardScreen.create({ data: s });
    }
    await prisma.project.update({
      where: { id: projectId },
      data: { currentStage: 'stage3' },
    });
    const result = await prisma.storyboardScreen.findMany({
      where: { projectId },
      orderBy: { screenNo: 'asc' },
    });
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
      prisma.module.findMany({
        where: { projectId },
        include: { topics: true },
        orderBy: { moduleNo: 'asc' },
      }),
      prisma.iddDocument.findFirst({
        where: { projectId },
        orderBy: { versionNo: 'desc' },
      }),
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

    await prisma.storyboardScreen.deleteMany({ where: { projectId } });
    const created = [];
    for (const s of screens) {
      const screen = await prisma.storyboardScreen.create({ data: s });
      created.push(screen);
    }

    const outline = modules;
    const generateForScreen = async (screen, retries = 2) => {
      for (let attempt = 1; attempt <= retries; attempt++) {
        try {
          const fullScreen = await prisma.storyboardScreen.findUnique({
            where: { id: screen.id },
            include: { module: true, topic: true },
          });
          const prompt = aiService.buildStoryboardPrompt(fullScreen, outline, idd);
          const { json } = await aiService.generateContent(prompt, {}, 'storyboard_screen');
          if (json?.ostText != null || json?.voScript != null) {
            await prisma.storyboardScreen.update({
              where: { id: screen.id },
              data: {
                ostText: stripHtml(String(json.ostText ?? '')),
                voScript: stripHtml(String(json.voScript ?? '')),
                developerNotes: stripHtml(String(json.developerNotes ?? '')),
                visualDesignNotes: stripHtml(String(json.visualDesignNotes ?? '')),
                imageGenerationPrompt: stripHtml(String(json.imageGenerationPrompt ?? '')),
                imageAltText: stripHtml(String(json.imageAltText ?? '')).slice(0, 500),
                mediaPlaceholdersJson: json.imagePlacement ? JSON.stringify({ image: json.imagePlacement }) : null,
                graphsOrTablesPrompt: json.graphsOrTables != null ? JSON.stringify(json.graphsOrTables) : '',
                estimatedTimeSeconds: json.estimatedTimeSeconds ?? screen.estimatedTimeSeconds,
              },
            });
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

    await prisma.project.update({
      where: { id: projectId },
      data: { currentStage: 'stage3' },
    });

    const result = await prisma.storyboardScreen.findMany({
      where: { projectId },
      include: { module: true, topic: true },
      orderBy: { screenNo: 'asc' },
    });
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
      prisma.module.findMany({
        where: { projectId },
        include: { topics: true },
        orderBy: { moduleNo: 'asc' },
      }),
      prisma.iddDocument.findFirst({
        where: { projectId },
        orderBy: { versionNo: 'desc' },
      }),
      prisma.storyboardScreen.findMany({
        where: { projectId },
        include: { module: true, topic: true },
        orderBy: { screenNo: 'asc' },
      }),
    ]);
    const emptyScreens = screens.filter(
      (s) => !s.ostText?.trim() && !s.voScript?.trim()
    );
    if (emptyScreens.length === 0) {
      return res.json({ screens, message: 'All screens already have content.' });
    }

    const generateForScreen = async (screen, retries = 2) => {
      for (let attempt = 1; attempt <= retries; attempt++) {
        try {
          const fullScreen = await prisma.storyboardScreen.findUnique({
            where: { id: screen.id },
            include: { module: true, topic: true },
          });
          const prompt = aiService.buildStoryboardPrompt(fullScreen, modules, idd);
          const { json } = await aiService.generateContent(prompt, {}, 'storyboard_screen');
          if (json?.ostText != null || json?.voScript != null) {
            await prisma.storyboardScreen.update({
              where: { id: screen.id },
              data: {
                ostText: stripHtml(String(json.ostText ?? '')),
                voScript: stripHtml(String(json.voScript ?? '')),
                developerNotes: stripHtml(String(json.developerNotes ?? '')),
                visualDesignNotes: stripHtml(String(json.visualDesignNotes ?? '')),
                imageGenerationPrompt: stripHtml(String(json.imageGenerationPrompt ?? '')),
                imageAltText: stripHtml(String(json.imageAltText ?? '')).slice(0, 500),
                mediaPlaceholdersJson: json.imagePlacement ? JSON.stringify({ image: json.imagePlacement }) : null,
                graphsOrTablesPrompt: json.graphsOrTables != null ? JSON.stringify(json.graphsOrTables) : '',
                estimatedTimeSeconds: json.estimatedTimeSeconds ?? screen.estimatedTimeSeconds,
              },
            });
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

    const result = await prisma.storyboardScreen.findMany({
      where: { projectId },
      include: { module: true, topic: true },
      orderBy: { screenNo: 'asc' },
    });
    return res.json({ screens: result });
  } catch (err) {
    logger.error('Regenerate empty content error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

router.get('/storyboard', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const screens = await prisma.storyboardScreen.findMany({
      where: { projectId },
      include: { module: true, topic: true },
      orderBy: { screenNo: 'asc' },
    });
    return res.json({ screens });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
