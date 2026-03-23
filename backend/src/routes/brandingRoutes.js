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

router.get('/branding', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const branding = await prisma.brandingProfile.findFirst({
      where: { projectId },
    });
    if (!branding) {
      return res.json(null);
    }
    return res.json(branding);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put(
  '/branding',
  [
    body('logoPath').optional().trim(),
    body('logoPlacement').optional().trim(),
    body('primaryColor').optional().trim(),
    body('secondaryColor').optional().trim(),
    body('accentColor').optional().trim(),
    body('textColor').optional().trim(),
    body('headerColor').optional().trim(),
    body('backgroundPreference').optional().trim(),
    body('primaryFont').optional().trim(),
    body('secondaryFont').optional().trim(),
    body('headingFontSize').optional().trim(),
    body('subheadingFontSize').optional().trim(),
    body('bodyFontSize').optional().trim(),
    body('designPhilosophy').optional().trim(),
    body('imageryStyle').optional().trim(),
    body('characterStyle').optional().trim(),
    body('brandGuidelinesPath').optional().trim(),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
      const projectId = parseInt(req.params.id, 10);
      const data = {
        logoPath: req.body.logoPath,
        logoPlacement: req.body.logoPlacement,
        primaryColor: req.body.primaryColor,
        secondaryColor: req.body.secondaryColor,
        accentColor: req.body.accentColor,
        textColor: req.body.textColor,
        headerColor: req.body.headerColor,
        backgroundPreference: req.body.backgroundPreference,
        primaryFont: req.body.primaryFont,
        secondaryFont: req.body.secondaryFont,
        headingFontSize: req.body.headingFontSize,
        subheadingFontSize: req.body.subheadingFontSize,
        bodyFontSize: req.body.bodyFontSize,
        designPhilosophy: req.body.designPhilosophy,
        imageryStyle: req.body.imageryStyle,
        characterStyle: req.body.characterStyle,
        brandGuidelinesPath: req.body.brandGuidelinesPath,
      };
      const existing = await prisma.brandingProfile.findFirst({
        where: { projectId },
      });
      if (existing) {
        const updated = await prisma.brandingProfile.update({
          where: { id: existing.id },
          data,
        });
        return res.json(updated);
      }
      const created = await prisma.brandingProfile.create({
        data: { projectId, ...data },
      });
      return res.json(created);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }
);

router.post('/generate-mockup-specs', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const [branding, screens] = await Promise.all([
      prisma.brandingProfile.findFirst({ where: { projectId } }),
      prisma.storyboardScreen.findMany({
        where: { projectId },
        orderBy: { screenNo: 'asc' },
      }),
    ]);
    const brandingData = branding || {};
    await prisma.visualMockupSpec.deleteMany({ where: { projectId } });
    for (const screen of screens) {
      try {
        const prompt = aiService.buildVisualMockupPrompt(
          brandingData,
          screen.screenType || 'Content',
          screen
        );
        const { json } = await aiService.generateContent(prompt, {}, 'mockup_spec');
        const spec = json?.spec || {};
        const promptText = json?.promptText || '';
        await prisma.visualMockupSpec.create({
          data: {
            projectId,
            screenId: screen.id,
            screenType: screen.screenType,
            screenTitle: screen.screenTitle,
            specJson: JSON.stringify(spec),
            promptText,
            status: 'generated',
          },
        });
      } catch (err) {
        logger.warn('Mockup spec generation failed for screen', screen.id, err.message);
        await prisma.visualMockupSpec.create({
          data: {
            projectId,
            screenId: screen.id,
            screenType: screen.screenType,
            screenTitle: screen.screenTitle,
            specJson: null,
            promptText: null,
            status: 'pending',
          },
        });
      }
    }
    await prisma.project.update({
      where: { id: projectId },
      data: { currentStage: 'stage4' },
    });
    const specs = await prisma.visualMockupSpec.findMany({
      where: { projectId },
      include: { screen: { include: { module: true } } },
      orderBy: { id: 'asc' },
    });
    return res.json({ specs });
  } catch (err) {
    logger.error('Mockup spec generation error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

router.get('/mockup-specs', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const [specs, project] = await Promise.all([
      prisma.visualMockupSpec.findMany({
        where: { projectId },
        include: { screen: { include: { module: true } } },
        orderBy: { id: 'asc' },
      }),
      prisma.project.findUnique({ where: { id: projectId }, select: { title: true } }),
    ]);
    return res.json({ specs, projectTitle: project?.title || '' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
