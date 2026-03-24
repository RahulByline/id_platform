/**
 * Approximate USD cost from Google Gemini token usage (input / output per 1M tokens).
 * Rates align with public tiers at ai.google.dev/pricing — verify for your billing plan.
 * Not a substitute for Google Cloud billing invoices.
 */

const DEFAULT = { inputPerMillion: 0.1, outputPerMillion: 0.4 };

/** model id substring (lowercase) → { inputPerMillion, outputPerMillion } USD */
const RATES = [
  { match: /gemini-2\.5-flash/, inputPerMillion: 0.15, outputPerMillion: 0.6 },
  { match: /gemini-2\.5-pro/, inputPerMillion: 1.25, outputPerMillion: 10.0 },
  { match: /gemini-2\.0-flash/, inputPerMillion: 0.1, outputPerMillion: 0.4 },
  { match: /gemini-2\.0-pro/, inputPerMillion: 1.25, outputPerMillion: 10.0 },
  { match: /gemini-1\.5-flash-8b/, inputPerMillion: 0.0375, outputPerMillion: 0.15 },
  { match: /gemini-1\.5-flash/, inputPerMillion: 0.075, outputPerMillion: 0.3 },
  { match: /gemini-1\.5-pro/, inputPerMillion: 1.25, outputPerMillion: 5.0 },
  { match: /gemini-1\.0-pro/, inputPerMillion: 0.5, outputPerMillion: 1.5 },
  { match: /gemini/, inputPerMillion: 0.1, outputPerMillion: 0.4 },
];

export function normalizeGeminiModelId(model) {
  if (!model) return 'gemini';
  return String(model)
    .replace(/^models\//, '')
    .trim()
    .toLowerCase();
}

export function getGeminiRatesForModel(modelId) {
  const id = normalizeGeminiModelId(modelId);
  for (const row of RATES) {
    if (row.match.test(id)) {
      return { inputPerMillion: row.inputPerMillion, outputPerMillion: row.outputPerMillion };
    }
  }
  return { ...DEFAULT };
}

/**
 * @param {string} modelId
 * @param {number} promptTokens
 * @param {number} candidatesTokens
 * @returns {number} estimated USD
 */
export function estimateGeminiCostUsd(modelId, promptTokens, candidatesTokens) {
  const pt = Math.max(0, Number(promptTokens) || 0);
  const ct = Math.max(0, Number(candidatesTokens) || 0);
  const { inputPerMillion, outputPerMillion } = getGeminiRatesForModel(modelId);
  return (pt / 1_000_000) * inputPerMillion + (ct / 1_000_000) * outputPerMillion;
}
