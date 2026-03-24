import { execute } from '../lib/db.js';
import { logger } from '../utils/logger.js';

/**
 * Persist one Gemini generateContent usage snapshot (from response usageMetadata).
 */
export async function recordGeminiUsage({
  model,
  promptTokenCount = 0,
  candidatesTokenCount = 0,
  totalTokenCount = 0,
  stageName = null,
}) {
  try {
    const pt = Math.max(0, parseInt(promptTokenCount, 10) || 0);
    const ct = Math.max(0, parseInt(candidatesTokenCount, 10) || 0);
    const tt =
      totalTokenCount != null && totalTokenCount !== ''
        ? Math.max(0, parseInt(totalTokenCount, 10) || 0)
        : pt + ct;

    await execute(
      `INSERT INTO AiUsageEvent (provider, model, prompt_tokens, candidates_tokens, total_tokens, stage_name)
       VALUES ('gemini', ?, ?, ?, ?, ?)`,
      [String(model || 'unknown').slice(0, 191), pt, ct, tt, stageName ? String(stageName).slice(0, 100) : null]
    );
  } catch (e) {
    logger.warn('recordGeminiUsage failed (non-fatal):', e.message);
  }
}
