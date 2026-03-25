import { useEffect, useState } from 'react';
import mermaid from 'mermaid';

mermaid.initialize({
  startOnLoad: false,
  theme: 'neutral',
  securityLevel: 'loose',
});

function normalizeMermaidDefinition(input) {
  let src = String(input || '').trim();
  if (!src) return src;

  // Remove common code fences if they were included by the AI or stored as text.
  src = src.replace(/^\s*```(?:mermaid)?\s*/i, '').replace(/```\s*$/i, '').trim();
  // If fences were inserted in the middle, strip remaining backticks too.
  src = src.replace(/```/g, '').trim();

  // If the whole diagram is wrapped in quotes, strip them.
  src = src.replace(/^["']([\s\S]+)["']$/g, '$1').trim();

  // If mermaid was stored with escaped newlines (common from JSON/string escaping),
  // convert them back to real newlines so Mermaid can parse it.
  src = src.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\r/g, '\r');
  // Handle double-escaped sequences (e.g. "\\n" after parsing already).
  src = src.replace(/\\\\r\\\\n/g, '\n').replace(/\\\\n/g, '\n').replace(/\\\\t/g, '\t').replace(/\\\\r/g, '\r');

  // Remove trailing stray backslashes which can cause "Syntax error in text".
  src = src.replace(/\\+$/g, '').trim();
  // Also remove trailing backslashes per-line (common when the text was split/escaped).
  src = src
    .split('\n')
    .map((line) => String(line).replace(/\\+$/g, '').trimEnd())
    .join('\n')
    .trim();

  // Remove leading "mermaid" token without fences.
  src = src.replace(/^mermaid\s+/i, '').trim();

  // Extract the first mermaid-like block if AI included extra commentary.
  const idx = src.search(/(^|\n)\s*(graph|flowchart)\s+/i);
  if (idx > 0) {
    src = src.slice(idx).trim();
  }

  // If only direction is provided, prepend graph.
  if (/^(TD|LR|RL|BT)\b/i.test(src)) return `graph ${src}`;

  // Common AI typo like "rr TD ..." / "gr TD ..." -> normalize.
  if (/^[a-z]{2,}\s+(TD|LR|RL|BT)\b/i.test(src)) {
    return src.replace(/^[a-z]{2,}\s+(TD|LR|RL|BT)\b/i, 'graph $1');
  }

  // Typical valid starts
  if (/^(graph|flowchart)\s+/i.test(src)) return src;

  return src;
}

function tryUnescapeQuotedMermaid(input) {
  const raw = String(input || '').trim();
  if (!raw) return null;
  // If it's a JSON-string-like quoted value, unescape it.
  // Example: "graph TD\\nA-->B"
  if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
    try {
      // Replace single quotes with double quotes only for the JSON parse attempt.
      const jsonLike = raw.startsWith("'") ? `"${raw.slice(1, -1)}"` : raw;
      const parsed = JSON.parse(jsonLike);
      if (typeof parsed === 'string') return parsed;
    } catch {
      // ignore
    }
  }
  return null;
}

function buildMermaidCandidates(rawMermaid) {
  const unescaped = tryUnescapeQuotedMermaid(rawMermaid);
  const base = unescaped ?? rawMermaid;
  const n1 = normalizeMermaidDefinition(base);

  // Candidate 2: extract starting from graph/flowchart within the string.
  const idx = String(n1 || '').search(/(graph|flowchart)\s+/i);
  const extracted = idx >= 0 ? String(n1).slice(idx).trim() : n1;
  const n2 = normalizeMermaidDefinition(extracted);

  // Candidate 3: replace HTML entities sometimes produced by renderers.
  const entityReplaced = String(n2 || '')
    .replace(/&quot;/g, '"')
    .replace(/&#34;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<');
  const n3 = normalizeMermaidDefinition(entityReplaced);

  // De-dupe while preserving order.
  const seen = new Set();
  const out = [];
  for (const cand of [n1, n2, n3]) {
    const s = String(cand || '').trim();
    if (!s) continue;
    if (seen.has(s)) continue;
    seen.add(s);
    out.push(s);
  }
  return out;
}

function extractFlowSteps(mermaidText) {
  const src = String(mermaidText || '');
  if (!src.trim()) return [];
  const lines = src
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .filter((l) => !/^(graph|flowchart)\b/i.test(l))
    .filter((l) => !/^%%/.test(l));

  const labels = [];
  const seen = new Set();

  const add = (txt) => {
    const v = String(txt || '').replace(/^["']|["']$/g, '').trim();
    if (!v) return;
    if (seen.has(v)) return;
    seen.add(v);
    labels.push(v);
  };

  for (const line of lines) {
    const quoted = line.match(/"([^"]+)"/g);
    if (quoted?.length) {
      quoted.forEach((q) => add(q));
      continue;
    }
    const bracketed = [...line.matchAll(/\[(.*?)\]|\((.*?)\)|\{(.*?)\}/g)];
    if (bracketed.length) {
      bracketed.forEach((m) => add(m[1] || m[2] || m[3]));
      continue;
    }
    const plainNodes = line
      .replace(/-->|->|---|==>|=>/g, ' ')
      .split(/\s+/)
      .map((p) => p.trim())
      .filter((p) => /^[A-Za-z0-9_]+$/.test(p));
    plainNodes.forEach((n) => add(n));
  }

  return labels.slice(0, 12);
}

export default function GraphsOrTablesRenderer({ dataJson, className = '', branding = {} }) {
  const primary = branding.primaryColor || '#3C1053';
  const secondary = branding.secondaryColor || '#44A5B8';
  const accent = branding.accentColor || '#F5A623';
  const headerColor = branding.headerColor || '#111827';
  const textColor = branding.textColor || '#1F2937';
  const chartColors = [secondary, primary, accent, headerColor, textColor];
  const [error, setError] = useState(null);
  const [svg, setSvg] = useState(null);

  let data = null;
  try {
    data = dataJson && typeof dataJson === 'string' ? JSON.parse(dataJson) : dataJson;
  } catch {
    return null;
  }

  if (!data || typeof data !== 'object') return null;

  const { type, title } = data;

  useEffect(() => {
    if (type === 'flowchart' && data.mermaid) {
      const id = 'mermaid-' + Math.random().toString(36).slice(2);
      const raw = String(data.mermaid || '');
      const candidates = buildMermaidCandidates(raw);

      setError(null);
      setSvg(null);

      const tryRender = async (i = 0) => {
        if (i >= candidates.length) return;
        const prevError = console.error;
        const prevWarn = console.warn;
        const prevLog = console.log;
        // Mermaid may log "Syntax error in text" to console before rejecting.
        // Suppress that noise while we attempt normalization-based recovery.
        console.error = () => {};
        console.warn = () => {};
        console.log = () => {};
        try {
          const { svg: s } = await mermaid.render(`${id}-${i}`, candidates[i]);
          setSvg(s);
        } catch (err) {
          if (i === candidates.length - 1) setError(err?.message || 'Mermaid render failed');
          else await tryRender(i + 1);
        } finally {
          console.error = prevError;
          console.warn = prevWarn;
          console.log = prevLog;
        }
      };

      tryRender(0);
    }
  }, [type, data?.mermaid]);

  if (type === 'table') {
    const { headers = [], rows = [] } = data;
    return (
      <div className={`overflow-x-auto rounded-lg ${className}`} style={{ border: `1px solid ${secondary}40` }}>
        {title && <div className="px-4 py-2 font-semibold text-sm" style={{ color: headerColor }}>{title}</div>}
        <table className="w-full text-sm">
          {headers.length > 0 && (
            <thead>
              <tr style={{ background: `${secondary}20` }}>
                {headers.map((h, i) => (
                  <th key={i} className="text-left py-2 px-4 font-semibold" style={{ color: headerColor }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {rows.map((row, ri) => (
              <tr key={ri} style={{ borderTop: `1px solid ${secondary}30` }}>
                {row.map((cell, ci) => (
                  <td key={ci} className="py-2 px-4" style={{ color: textColor }}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (type === 'bar') {
    const { labels = [], values = [] } = data;
    const max = Math.max(...values, 1);
    return (
      <div className={`space-y-2 ${className}`}>
        {title && <div className="font-semibold text-sm" style={{ color: headerColor }}>{title}</div>}
        <div className="space-y-3">
          {labels.map((label, i) => (
            <div key={i} className="flex items-center gap-3">
              <span className="w-24 text-xs truncate" style={{ color: textColor }}>{label}</span>
              <div className="flex-1 h-6 rounded overflow-hidden" style={{ background: `${primary}15` }}>
                <div
                  className="h-full rounded transition-all"
                  style={{ width: `${(values[i] || 0) / max * 100}%`, background: chartColors[i % chartColors.length] }}
                />
              </div>
              <span className="text-xs font-mono w-8" style={{ color: textColor, opacity: 0.7 }}>{values[i] ?? 0}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (type === 'pie') {
    const { labels = [], values = [] } = data;
    const total = values.reduce((a, b) => a + b, 0) || 1;
    let acc = 0;
    const segments = values.map((v, i) => {
      const pct = (v / total) * 100;
      const start = acc;
      acc += pct;
      return { label: labels[i], pct, start };
    });
    return (
      <div className={`space-y-4 ${className}`}>
        {title && <div className="font-semibold text-sm" style={{ color: headerColor }}>{title}</div>}
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <div
            className="w-32 h-32 rounded-full shrink-0"
            style={{
              background: `conic-gradient(${segments
                .map((s, i) => `${chartColors[i % chartColors.length]} ${s.start}% ${s.start + s.pct}%`)
                .join(', ')})`,
            }}
          />
          <div className="flex flex-wrap gap-2">
            {segments.map((s, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ background: chartColors[i % chartColors.length] }}
                  />
                  <span className="text-xs" style={{ color: textColor }}>{s.label} ({s.pct.toFixed(0)}%)</span>
                </div>
              ))}
          </div>
        </div>
      </div>
    );
  }

  if (type === 'flowchart' && data.mermaid) {
    return (
      <div className={`overflow-x-auto rounded-lg bg-white p-4 ${className}`} style={{ border: `1px solid ${secondary}40` }}>
        {title && <div className="font-semibold text-sm mb-4" style={{ color: headerColor }}>{title}</div>}
        <div className="flex justify-center [&_svg]:max-w-full">
          {svg ? <div dangerouslySetInnerHTML={{ __html: svg }} /> : null}
        </div>
        {error ? (
          <div className="mt-3 text-xs text-rose-700" style={{ whiteSpace: 'pre-wrap' }}>
            Mermaid invalid: {error}
          </div>
        ) : null}
      </div>
    );
  }

  return null;
}
