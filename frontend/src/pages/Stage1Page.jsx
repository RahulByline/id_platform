import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/client';

function toRichBold(text) {
  let s = String(text || '');
  // Convert inline single-star emphasis: *text*  -> **text**
  // Avoid touching **bold** by ensuring the wrapping * isn't adjacent to another '*'.
  s = s.replace(/(^|[^*])\*([^*\n]+)\*(?=[^*]|$)/g, (_m, p1, p2) => `${p1}**${p2}**`);
  return s;
}

function stripMarkdownForDisplay(text) {
  // Show clean text in textarea (no '*' markers), while bold can still be expressed
  // via **...** in the saved value used later by Stage 2/IDD rendering.
  let s = String(text || '');
  s = s.replace(/```[\s\S]*?```/g, '');
  // Replace bullet lines like "* item" -> "• item" (no stars).
  s = s.replace(/^\s*\*\s+/gm, '• ');
  // Remove **bold** markers.
  s = s.replace(/\*\*(.+?)\*\*/g, '$1');
  // Remove any remaining isolated '*' characters.
  s = s.replace(/\*/g, '');
  return s.trim();
}

const SECTIONS = [
  { key: 'targetAudience', label: 'Target Audience', num: '01' },
  { key: 'trainingFunction', label: 'Training Function', num: '02' },
  { key: 'natureOfBusiness', label: 'Nature of Business', num: '03' },
  { key: 'learningObjectives', label: 'Learning Objectives', num: '05' },
  { key: 'instructionalTreatment', label: 'Instructional Treatment', num: '07' },
  { key: 'instructionalMethodologies', label: 'Instructional Methodologies', num: '08' },
  { key: 'durationSeatTime', label: 'Duration / Seat Time', num: '09' },
  { key: 'language', label: 'Language', num: '11' },
  { key: 'regionLocale', label: 'Region / Locale', num: '12' },
];

const FRONTEND_TO_API = {
  targetAudience: 'targetAudience',
  trainingFunction: 'trainingFunction',
  natureOfBusiness: 'natureOfBusiness',
  learningObjectives: 'learningObjectivesJson',
  instructionalTreatment: 'instructionalTreatmentJson',
  instructionalMethodologies: 'instructionalMethodologiesJson',
  durationSeatTime: 'durationSeatTimeJson',
  language: 'languageJson',
  regionLocale: 'regionLocaleJson',
};

function parseJsonField(val) {
  if (val == null || val === '') return '';
  if (typeof val !== 'string') return String(val);
  try {
    const parsed = JSON.parse(val);
    return Array.isArray(parsed) ? parsed.join('\n') : String(parsed);
  } catch {
    return val;
  }
}

function apiToFrontend(apiData) {
  if (!apiData) return {};
  const result = {};
  for (const [frontKey, apiKey] of Object.entries(FRONTEND_TO_API)) {
    const val = apiData[apiKey];
    if (val != null && val !== '') {
      result[frontKey] = apiKey.endsWith('Json') ? parseJsonField(val) : String(val);
    }
  }
  return result;
}

function frontendToApi(params) {
  const result = {};
  for (const [frontKey, apiKey] of Object.entries(FRONTEND_TO_API)) {
    const val = params[frontKey];
    if (val != null && val !== '') {
      result[apiKey] = apiKey.endsWith('Json') ? (typeof val === 'string' ? val : JSON.stringify(val)) : val;
    } else {
      result[apiKey] = null;
    }
  }
  return result;
}

export default function Stage1Page() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useState({});
  const [displayParams, setDisplayParams] = useState({});
  const [loading, setLoading] = useState(true);
  const [suggesting, setSuggesting] = useState(null);
  const [hasParams, setHasParams] = useState(false);

  useEffect(() => {
    api
      .get(`/projects/${id}/parameters`)
      .then(({ data }) => {
        const initial = apiToFrontend(data) || {};
        setParams(initial);
        setDisplayParams(initial);
        setHasParams(!!data?.id);
      })
      .catch(() => {
        setParams({});
        setDisplayParams({});
        setHasParams(false);
      })
      .finally(() => setLoading(false));
  }, [id]);

  const sectionToApi = (k) => k.replace(/([A-Z])/g, '_$1').toLowerCase().replace(/^_/, '');
  const suggestSection = async (section) => {
    setSuggesting(section);
    try {
      const apiKey = sectionToApi(section);
      const { data } = await api.post(`/projects/${id}/parameters/ai-suggest/${apiKey}`);
      const rich = toRichBold(data?.suggestion || '');
      const plainForTextarea = stripMarkdownForDisplay(rich);

      const newParams = { ...params, [section]: rich };
      const newDisplayParams = { ...displayParams, [section]: plainForTextarea };
      setParams(newParams);
      setDisplayParams(newDisplayParams);
      setHasParams(true);
      await persistParams(newParams);
    } catch {
      // ignore
    }
    setSuggesting(null);
  };

  const persistParams = async (paramsToSave = params) => {
    try {
      const payload = frontendToApi(paramsToSave);
      if (hasParams) {
        await api.put(`/projects/${id}/parameters`, payload);
      } else {
        await api.post(`/projects/${id}/parameters`, payload);
        setHasParams(true);
      }
    } catch (err) {
      throw err;
    }
  };

  const saveParams = async () => {
    try {
      await persistParams();
      navigate(`/projects/${id}/stage2`);
    } catch (err) {
      alert(err.response?.data?.error || 'Save failed');
    }
  };

  const saveDraft = async () => {
    try {
      await persistParams();
      alert('Draft saved.');
    } catch (err) {
      alert(err.response?.data?.error || 'Save failed');
    }
  };

  if (loading) return <div className="p-12">Loading...</div>;

  return (
    <div>
      <div className="px-12 py-10 border-b border-cream bg-white">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-sage flex items-center gap-2 mb-2">
          <span className="w-6 h-px bg-sage" />
          Stage 1
        </div>
        <h1 className="font-serif text-4xl text-ink mb-2">
          Project <span className="italic text-sage">Parameters</span>
        </h1>
        <p className="text-mist text-sm max-w-xl">
          Define the 12 core design parameters. Use AI Suggest to generate recommendations based on your content brief.
        </p>
      </div>
      <div className="p-12 space-y-8">
        {SECTIONS.map((s) => (
          <div key={s.key} className="bg-white border border-cream rounded-2xl overflow-hidden">
            <div className="px-7 py-5 border-b border-cream flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-ink text-sage2 font-mono text-xs flex items-center justify-center">
                {s.num}
              </div>
              <div>
                <div className="font-semibold text-ink">{s.label}</div>
              </div>
            </div>
            <div className="p-7">
              <div className="flex gap-2 items-start">
                <textarea
                  value={displayParams[s.key] || ''}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setParams((p) => ({ ...p, [s.key]: nextVal }));
                    setDisplayParams((p) => ({ ...p, [s.key]: nextVal }));
                  }}
                  className="flex-1 min-h-[120px] px-4 py-3 border border-cream rounded-lg bg-paper focus:border-sage focus:bg-white outline-none resize-y"
                  placeholder={`Enter ${s.label.toLowerCase()}...`}
                  rows={4}
                />
                <button
                  onClick={() => suggestSection(s.key)}
                  disabled={suggesting === s.key}
                  className="px-3 py-1.5 border border-sage rounded-lg text-sage font-mono text-[11px] uppercase hover:bg-sage hover:text-white transition disabled:opacity-60 shrink-0"
                >
                  {suggesting === s.key ? '...' : '✦ AI Suggest'}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="px-12 py-5 bg-white border-t border-cream flex gap-3">
        <button
          onClick={() => navigate('/')}
          className="px-5 py-2.5 border border-cream rounded-lg font-semibold hover:border-ink"
        >
          ↩ Back
        </button>
        <button
          onClick={saveDraft}
          className="px-5 py-2.5 border border-sage text-sage rounded-lg font-semibold hover:bg-sage/10"
        >
          Save draft
        </button>
        <button
          onClick={saveParams}
          className="px-5 py-2.5 bg-ink text-paper font-semibold rounded-lg hover:bg-slate"
        >
          Generate IDD & Content Outline →
        </button>
      </div>
    </div>
  );
}
