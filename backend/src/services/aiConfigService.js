/**
 * Provides runtime AI config by merging env vars with DB settings.
 * DB settings take precedence when present.
 */

import { queryOne } from '../lib/db.js';
import { config } from '../config/index.js';

let cachedSettings = null;
let cacheExpiry = 0;
const CACHE_MS = 5000;

async function getDbSettings() {
  if (cachedSettings && Date.now() < cacheExpiry) {
    return cachedSettings;
  }
  try {
    const row = await queryOne(
      `SELECT id, provider, api_key AS apiKey, model, api_url AS apiUrl, system_prompt AS systemPrompt,
              include_instructions AS includeInstructions, exclude_instructions AS excludeInstructions,
              updated_at AS updatedAt, updated_by AS updatedBy
       FROM AiSettings ORDER BY id DESC LIMIT 1`
    );
    cachedSettings = row;
    cacheExpiry = Date.now() + CACHE_MS;
    return row;
  } catch {
    return null;
  }
}

export function clearCache() {
  cachedSettings = null;
  cacheExpiry = 0;
}

export async function getRuntimeAiConfig() {
  const db = await getDbSettings();
  const env = config.ai || {};

  return {
    provider: (db?.provider && db.provider) || env.provider || 'gemini',
    apiKey: (db?.apiKey && db.apiKey.trim()) ? db.apiKey : (env.apiKey || null),
    model: (db?.model && db.model) || env.model || 'gemini-1.5-flash',
    apiUrl: (db?.apiUrl && db.apiUrl.trim()) ? db.apiUrl : (env.apiUrl || null),
    timeout: env.timeout || 60000,
    maxRetries: env.maxRetries || 2,
    mockMode: env.mockMode || false,
    systemPrompt: db?.systemPrompt || null,
    includeInstructions: db?.includeInstructions || null,
    excludeInstructions: db?.excludeInstructions || null,
  };
}

export function buildSystemPromptFromSettings(runtimeConfig) {
  const base = `You are an expert instructional designer. Respond in structured JSON when possible.
Format responses clearly. For JSON, use valid JSON only, no markdown code blocks.
Be concise and professional.`;

  const parts = [base];

  if (runtimeConfig.includeInstructions?.trim()) {
    parts.push(`\n\nThings to include / emphasize:\n${runtimeConfig.includeInstructions.trim()}`);
  }
  if (runtimeConfig.excludeInstructions?.trim()) {
    parts.push(`\n\nThings to avoid / not say:\n${runtimeConfig.excludeInstructions.trim()}`);
  }
  if (runtimeConfig.systemPrompt?.trim()) {
    parts.push(`\n\nAdditional instructions:\n${runtimeConfig.systemPrompt.trim()}`);
  }

  return parts.join('\n');
}
