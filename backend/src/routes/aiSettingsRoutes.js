import { Router } from 'express';
import { queryOne, execute } from '../lib/db.js';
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
    let settings = await queryOne(
      `SELECT id, provider, api_key AS apiKey, model, api_url AS apiUrl, system_prompt AS systemPrompt,
              include_instructions AS includeInstructions, exclude_instructions AS excludeInstructions,
              updated_at AS updatedAt, updated_by AS updatedBy
       FROM AiSettings ORDER BY id DESC LIMIT 1`
    );
    if (!settings) {
      const ins = await execute(
        `INSERT INTO AiSettings (provider, model) VALUES ('gemini', 'gemini-1.5-flash')`
      );
      settings = await queryOne(
        `SELECT id, provider, api_key AS apiKey, model, api_url AS apiUrl, system_prompt AS systemPrompt,
                include_instructions AS includeInstructions, exclude_instructions AS excludeInstructions,
                updated_at AS updatedAt, updated_by AS updatedBy
         FROM AiSettings WHERE id = ?`,
        [ins.insertId]
      );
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

    let settings = await queryOne(
      `SELECT id, provider, api_key AS apiKey, model, api_url AS apiUrl, system_prompt AS systemPrompt,
              include_instructions AS includeInstructions, exclude_instructions AS excludeInstructions,
              updated_at AS updatedAt, updated_by AS updatedBy
       FROM AiSettings ORDER BY id DESC LIMIT 1`
    );
    if (!settings) {
      const ins = await execute(
        `INSERT INTO AiSettings (provider, model, api_key, api_url, system_prompt, include_instructions, exclude_instructions, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          provider || 'gemini',
          model || 'gemini-1.5-flash',
          apiKey || null,
          apiUrl || null,
          systemPrompt || null,
          includeInstructions || null,
          excludeInstructions || null,
          req.user.id,
        ]
      );
      settings = await queryOne(
        `SELECT id, provider, api_key AS apiKey, model, api_url AS apiUrl, system_prompt AS systemPrompt,
                include_instructions AS includeInstructions, exclude_instructions AS excludeInstructions,
                updated_at AS updatedAt, updated_by AS updatedBy
         FROM AiSettings WHERE id = ?`,
        [ins.insertId]
      );
    } else {
      const sets = ['updated_by = ?'];
      const vals = [req.user.id];
      if (provider !== undefined) {
        sets.push('provider = ?');
        vals.push(provider);
      }
      if (model !== undefined) {
        sets.push('model = ?');
        vals.push(model);
      }
      if (apiUrl !== undefined) {
        sets.push('api_url = ?');
        vals.push(apiUrl);
      }
      if (systemPrompt !== undefined) {
        sets.push('system_prompt = ?');
        vals.push(systemPrompt);
      }
      if (includeInstructions !== undefined) {
        sets.push('include_instructions = ?');
        vals.push(includeInstructions);
      }
      if (excludeInstructions !== undefined) {
        sets.push('exclude_instructions = ?');
        vals.push(excludeInstructions);
      }
      if (apiKey !== undefined && apiKey !== '') {
        sets.push('api_key = ?');
        vals.push(apiKey);
      }
      vals.push(settings.id);
      await execute(`UPDATE AiSettings SET ${sets.join(', ')} WHERE id = ?`, vals);
      settings = await queryOne(
        `SELECT id, provider, api_key AS apiKey, model, api_url AS apiUrl, system_prompt AS systemPrompt,
                include_instructions AS includeInstructions, exclude_instructions AS excludeInstructions,
                updated_at AS updatedAt, updated_by AS updatedBy
         FROM AiSettings WHERE id = ?`,
        [settings.id]
      );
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
