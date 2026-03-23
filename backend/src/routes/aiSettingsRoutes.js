import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { requireRole } from '../middleware/auth.js';
import { clearCache } from '../services/aiConfigService.js';

const router = Router();

router.use(requireRole('admin'));

function maskApiKey(key) {
  if (!key || key.length < 8) return key ? '••••••••' : null;
  return '••••••••' + key.slice(-4);
}

router.get('/', async (req, res) => {
  try {
    let settings = await prisma.aiSettings.findFirst({ orderBy: { id: 'desc' } });
    if (!settings) {
      settings = await prisma.aiSettings.create({
        data: {
          provider: 'gemini',
          model: 'gemini-1.5-flash',
        },
      });
    }
    const { apiKey, ...rest } = settings;
    return res.json({
      ...rest,
      apiKeyMasked: maskApiKey(apiKey),
      hasApiKey: !!apiKey,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/', async (req, res) => {
  try {
    const {
      provider,
      model,
      apiKey,
      apiUrl,
      systemPrompt,
      includeInstructions,
      excludeInstructions,
    } = req.body;

    let settings = await prisma.aiSettings.findFirst({ orderBy: { id: 'desc' } });
    if (!settings) {
      settings = await prisma.aiSettings.create({
        data: {
          provider: provider || 'gemini',
          model: model || 'gemini-1.5-flash',
          apiKey: apiKey || null,
          apiUrl: apiUrl || null,
          systemPrompt: systemPrompt || null,
          includeInstructions: includeInstructions || null,
          excludeInstructions: excludeInstructions || null,
          updatedBy: req.user.id,
        },
      });
    } else {
      const updateData = {
        updatedBy: req.user.id,
        ...(provider !== undefined && { provider }),
        ...(model !== undefined && { model }),
        ...(apiUrl !== undefined && { apiUrl }),
        ...(systemPrompt !== undefined && { systemPrompt }),
        ...(includeInstructions !== undefined && { includeInstructions }),
        ...(excludeInstructions !== undefined && { excludeInstructions }),
      };
      if (apiKey !== undefined && apiKey !== '') {
        updateData.apiKey = apiKey;
      }
      settings = await prisma.aiSettings.update({
        where: { id: settings.id },
        data: updateData,
      });
    }
    clearCache();

    const { apiKey: key, ...rest } = settings;
    return res.json({
      ...rest,
      apiKeyMasked: maskApiKey(key),
      hasApiKey: !!key,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
