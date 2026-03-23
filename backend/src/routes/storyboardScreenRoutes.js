import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { prisma } from '../lib/prisma.js';
import * as aiService from '../services/aiService.js';
import { logger } from '../utils/logger.js';
import { stripHtml } from '../utils/htmlUtils.js';

const router = Router();

async function ensureScreenAccess(req, res, next) {
  const screenId = parseInt(req.params.screenId, 10);
  const screen = await prisma.storyboardScreen.findUnique({
    where: { id: screenId },
    include: { project: true, topic: true, module: true },
  });
  if (!screen) return res.status(404).json({ error: 'Screen not found' });
  const project = await prisma.project.findUnique({
    where: { id: screen.projectId },
  });
  if (!project || project.createdBy !== req.user.id) {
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
      const data = {};
      const fields = [
        'screenTitle',
        'screenType',
        'bloomLevel',
        'estimatedTimeSeconds',
        'ostText',
        'voScript',
        'developerNotes',
        'visualDesignNotes',
        'imageGenerationPrompt',
        'imageAltText',
        'graphsOrTablesPrompt',
        'reviewStatus',
        'gapFlag',
      ];
      for (const f of fields) {
        if (req.body[f] !== undefined) data[f] = req.body[f];
      }
      const screen = await prisma.storyboardScreen.update({
        where: { id: screenId },
        data,
      });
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
        prisma.module.findMany({
          where: { projectId: screen.projectId },
          include: { topics: true },
          orderBy: { moduleNo: 'asc' },
        }),
        prisma.iddDocument.findFirst({
          where: { projectId: screen.projectId },
          orderBy: { versionNo: 'desc' },
        }),
      ]);
      const fullScreen = await prisma.storyboardScreen.findUnique({
        where: { id: screen.id },
        include: { module: true, topic: true },
      });
      const prompt = aiService.buildStoryboardPrompt(fullScreen, outline, idd);
      let updated = null;
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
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
            updated = await prisma.storyboardScreen.findUnique({
              where: { id: screen.id },
            });
            break;
          }
        } catch (aiErr) {
          logger.warn(`Screen content generation failed (attempt ${attempt}/2):`, aiErr.message);
          if (attempt === 2) throw aiErr;
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
      if (!updated) {
        updated = await prisma.storyboardScreen.findUnique({
          where: { id: screen.id },
        });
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
      const comment = await prisma.storyboardComment.create({
        data: {
          screenId: req.screen.id,
          userId: req.user.id,
          commentText: req.body.commentText,
        },
        include: { user: { select: { fullName: true, email: true } } },
      });
      return res.status(201).json(comment);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }
);

router.get('/:screenId/comments', ensureScreenAccess, async (req, res) => {
  try {
    const comments = await prisma.storyboardComment.findMany({
      where: { screenId: req.screen.id },
      include: { user: { select: { fullName: true, email: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return res.json(comments);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
