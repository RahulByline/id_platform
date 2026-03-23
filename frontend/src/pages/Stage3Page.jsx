import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/client';
import GraphsOrTablesRenderer from '../components/GraphsOrTablesRenderer';

function stripHtml(str) {
  if (!str || typeof str !== 'string') return str ?? '';
  return str
    .replace(/<\/(h[1-6]|p|div|li|ul|ol|tr)/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function cleanScreenContent(s) {
  if (!s) return s;
  return {
    ...s,
    ostText: stripHtml(s.ostText ?? ''),
    voScript: stripHtml(s.voScript ?? ''),
    developerNotes: stripHtml(s.developerNotes ?? ''),
    visualDesignNotes: stripHtml(s.visualDesignNotes ?? ''),
    imageGenerationPrompt: stripHtml(s.imageGenerationPrompt ?? ''),
    imageAltText: stripHtml(s.imageAltText ?? ''),
    graphsOrTablesPrompt: stripHtml(s.graphsOrTablesPrompt ?? ''),
  };
}

export default function Stage3Page() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [screens, setScreens] = useState([]);
  const [active, setActive] = useState(null);
  const [screenData, setScreenData] = useState({});
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [regeneratingScreen, setRegeneratingScreen] = useState(null);
  const [hasOutline, setHasOutline] = useState(false);

  useEffect(() => {
    Promise.all([
      api.get(`/projects/${id}/storyboard`).then(({ data }) => data.screens || []),
      api.get(`/projects/${id}/outline`).then(({ data }) => (data.modules?.length || 0) > 0).catch(() => false),
    ])
      .then(([s, has]) => {
        const cleaned = (s || []).map(cleanScreenContent);
        setScreens(cleaned);
        setHasOutline(has);
        if (cleaned?.length) {
          setActive(cleaned[0]);
          setScreenData(cleaned[0]);
        }
      })
      .catch(() => setScreens([]))
      .finally(() => setLoading(false));
  }, [id]);

  const generateStoryboard = async () => {
    if (!hasOutline) {
      alert('Generate the content outline first. Go to Stage 2 and click "Regenerate Outline".');
      navigate(`/projects/${id}/stage2`);
      return;
    }
    setGenerating(true);
    try {
      const { data } = await api.post(`/projects/${id}/generate-storyboard-with-content`, {}, { timeout: 300000 });
      const cleaned = (data.screens || []).map(cleanScreenContent);
      setScreens(cleaned);
      if (cleaned?.length) {
        setActive(cleaned[0]);
        setScreenData(cleaned[0]);
      }
    } catch (err) {
      const msg = err.response?.data?.error || 'Generation failed';
      alert(msg);
      if (msg.includes('outline')) navigate(`/projects/${id}/stage2`);
    }
    setGenerating(false);
  };

  const selectScreen = (s) => {
    setActive(s);
    setScreenData(s);
  };

  const updateScreen = async (field, value) => {
    if (!active) return;
    const next = { ...screenData, [field]: value };
    setScreenData(next);
    try {
      await api.put(`/storyboard/screens/${active.id}`, { [field]: value });
    } catch {
      // revert on error
      setScreenData(screenData);
    }
  };

  const emptyCount = screens.filter((s) => !s.ostText?.trim() && !s.voScript?.trim()).length;

  const regenerateScreenContent = async () => {
    if (!active) return;
    setRegeneratingScreen(active.id);
    try {
      const { data } = await api.post(`/storyboard/screens/${active.id}/generate-content`, {}, { timeout: 60000 });
      const cleaned = cleanScreenContent(data);
      setScreenData(cleaned);
      setScreens((prev) => prev.map((s) => (s.id === active.id ? cleaned : s)));
    } catch (err) {
      alert(err.response?.data?.error || 'Re-generation failed');
    }
    setRegeneratingScreen(null);
  };

  const regenerateEmptyContent = async () => {
    if (emptyCount === 0) return;
    setRegenerating(true);
    try {
      const { data } = await api.post(`/projects/${id}/regenerate-empty-content`, {}, { timeout: 300000 });
      const cleaned = (data.screens || []).map(cleanScreenContent);
      setScreens(cleaned);
      if (active && cleaned?.length) {
        const updated = cleaned.find((s) => s.id === active.id);
        if (updated) setScreenData(updated);
      }
    } catch (err) {
      alert(err.response?.data?.error || 'Regeneration failed');
    }
    setRegenerating(false);
  };

  const exportStoryboard = async () => {
    try {
      const { data } = await api.post(`/projects/${id}/export/storyboard-docx`);
      alert(`Exported: ${data.filename}`);
    } catch (err) {
      alert(err.response?.data?.error || 'Export failed');
    }
  };

  if (loading) return <div className="p-12">Loading...</div>;

  if (!screens.length) {
    return (
      <div>
        <div className="px-12 py-10 border-b border-cream bg-white">
          <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-sage flex items-center gap-2 mb-2">
            <span className="w-6 h-px bg-sage" />
            Stage 3
          </div>
          <h1 className="font-serif text-4xl text-ink mb-2">
            Detailed <span className="italic text-sage">Storyboard</span>
          </h1>
          <p className="text-mist text-sm max-w-xl">
            Generate storyboard from outline and IDD. Screen-by-screen storyboard with OST, Voice-Over, Developer Notes, and Visual Design guidance.
          </p>
        </div>
        <div className="p-12 flex flex-col items-center justify-center min-h-[400px]">
          {!hasOutline ? (
            <>
              <p className="text-mist mb-2 text-center max-w-md">
                Generate the content outline first in Stage 2.
              </p>
              <p className="text-sm text-slate mb-4">Go to Stage 2 → click &quot;Regenerate Outline&quot; → return here.</p>
              <button
                onClick={() => navigate(`/projects/${id}/stage2`)}
                className="px-5 py-2.5 bg-ink text-paper font-semibold rounded-lg hover:bg-slate"
              >
                Go to Stage 2 →
              </button>
            </>
          ) : (
            <>
              <p className="text-mist mb-4">No storyboard yet. Generate one with AI content for all screens.</p>
              <button
                onClick={generateStoryboard}
                disabled={generating}
                className="px-5 py-2.5 bg-sage text-white font-semibold rounded-lg hover:bg-sage/90 disabled:opacity-50"
              >
                {generating ? 'Generating storyboard & content...' : 'Generate Storyboard'}
              </button>
            </>
          )}
        </div>
        <div className="px-12 py-5 bg-white border-t border-cream">
          <button onClick={() => navigate(`/projects/${id}/stage2`)} className="px-5 py-2.5 border border-cream rounded-lg font-semibold hover:border-ink">
            ↩ Back to Stage 2
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="px-12 py-10 border-b border-cream bg-white">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-sage flex items-center gap-2 mb-2">
          <span className="w-6 h-px bg-sage" />
          Stage 3
        </div>
        <h1 className="font-serif text-4xl text-ink mb-2">
          Detailed <span className="italic text-sage">Storyboard</span>
        </h1>
        <p className="text-mist text-sm max-w-xl">
          Screen-by-screen storyboard with OST, Voice-Over, Developer Notes, and Visual Design guidance.
        </p>
      </div>
      <div className="flex border border-cream rounded-2xl overflow-hidden bg-white min-h-[600px]">
        <div className="w-[280px] border-r border-cream bg-paper overflow-y-auto">
          <div className="font-mono text-[9px] uppercase tracking-wider text-mist px-4 py-3 border-b border-cream">
            Screens
          </div>
          {screens.map((s) => (
            <div
              key={s.id}
              onClick={() => selectScreen(s)}
              className={`px-4 py-2.5 flex items-center gap-2 cursor-pointer border-l-[3px] transition ${
                active?.id === s.id ? 'bg-sage/10 border-sage' : 'border-transparent hover:bg-cream'
              }`}
            >
              <span className="font-mono text-[10px] text-mist w-7">{s.screenNo}</span>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-ink truncate">{s.screenTitle}</div>
                <div className="text-[10px] text-mist">{s.screenType} · {s.bloomLevel || s.estimatedTimeSeconds}s</div>
              </div>
              <span
                className={`w-2 h-2 rounded-full ${
                  s.reviewStatus === 'approved' ? 'bg-sage' : s.reviewStatus === 'in_review' ? 'bg-gold' : 'bg-mist'
                }`}
              />
            </div>
          ))}
        </div>
        <div className="flex-1 p-8 overflow-y-auto">
          {active && (
            <>
              <div className="flex justify-between items-start pb-4 border-b border-cream mb-6">
                <div>
                  <h3 className="font-serif text-xl text-ink">{active.screenTitle}</h3>
                  <div className="flex flex-wrap items-center gap-2 mt-2">
                    <span className="px-2 py-0.5 bg-cream rounded text-[9px] font-mono uppercase">{active.screenType}</span>
                    {active.bloomLevel && (
                      <span className="px-2 py-0.5 bg-sage/10 text-sage rounded text-[9px] font-mono uppercase">
                        {active.bloomLevel}
                      </span>
                    )}
                    <span className="px-2 py-0.5 bg-gold/10 text-gold/80 rounded text-[9px] font-mono">
                      ⏱ {active.estimatedTimeSeconds}s
                    </span>
                    <button
                      onClick={regenerateScreenContent}
                      disabled={regeneratingScreen === active.id}
                      className="px-3 py-1.5 border border-sage text-sage rounded text-xs font-medium hover:bg-sage hover:text-white disabled:opacity-50"
                    >
                      {regeneratingScreen === active.id ? 'Re-generating...' : 'Re-generate'}
                    </button>
                  </div>
                </div>
                <select
                  value={screenData.reviewStatus}
                  onChange={(e) => updateScreen('reviewStatus', e.target.value)}
                  className="px-3 py-1.5 border border-cream rounded text-xs"
                >
                  <option value="draft">Draft</option>
                  <option value="in_review">In Review</option>
                  <option value="approved">Approved</option>
                </select>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-mist mb-2">On-Screen Text (OST)</label>
                  <textarea
                    value={screenData.ostText || ''}
                    onChange={(e) => updateScreen('ostText', e.target.value)}
                    className="w-full px-4 py-3 border border-cream rounded-lg bg-paper text-ink min-h-[120px] resize-y focus:border-sage outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-mist mb-2">Voice-Over Script</label>
                  <textarea
                    value={screenData.voScript || ''}
                    onChange={(e) => updateScreen('voScript', e.target.value)}
                    className="w-full px-4 py-3 border border-cream rounded-lg bg-paper text-ink min-h-[100px] resize-y focus:border-sage outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-mist mb-2">Developer Notes</label>
                  <textarea
                    value={screenData.developerNotes || ''}
                    onChange={(e) => updateScreen('developerNotes', e.target.value)}
                    className="w-full px-4 py-3 border border-cream rounded-lg bg-ink/5 font-mono text-sm min-h-[80px] resize-y focus:border-ink outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-mist mb-2">Visual Design Notes</label>
                  <textarea
                    value={screenData.visualDesignNotes || ''}
                    onChange={(e) => updateScreen('visualDesignNotes', e.target.value)}
                    className="w-full px-4 py-3 border border-cream rounded-lg bg-paper text-ink min-h-[80px] resize-y focus:border-sage outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-mist mb-2">Image Generation Prompt</label>
                  <textarea
                    value={screenData.imageGenerationPrompt || ''}
                    onChange={(e) => updateScreen('imageGenerationPrompt', e.target.value)}
                    className="w-full px-4 py-3 border border-cream rounded-lg bg-paper text-ink min-h-[100px] resize-y focus:border-sage outline-none"
                    placeholder="AI prompt for generating an image for this screen (when an image would enhance the content)"
                  />
                  <label className="block text-[11px] font-semibold uppercase text-mist mt-3 mb-2">Image Alt Text</label>
                  <input
                    type="text"
                    value={screenData.imageAltText || ''}
                    onChange={(e) => updateScreen('imageAltText', e.target.value)}
                    className="w-full px-4 py-2.5 border border-cream rounded-lg bg-paper text-ink focus:border-sage outline-none"
                    placeholder="Accessibility description for the image (max 125 chars)"
                    maxLength={500}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase text-mist mb-2">Graphs or Tables (when needed)</label>
                  {(() => {
                    const raw = screenData.graphsOrTablesPrompt || '';
                    let parsed = null;
                    try {
                      parsed = raw ? JSON.parse(raw) : null;
                    } catch {
                      parsed = null;
                    }
                    const hasValidData = parsed && typeof parsed === 'object' && parsed.type;
                    return hasValidData ? (
                      <div className="rounded-lg border border-cream bg-paper p-4">
                        <GraphsOrTablesRenderer dataJson={raw} className="min-h-[120px]" />
                      </div>
                    ) : (
                      <div className="text-sm text-mist italic py-4 px-4 rounded-lg border border-cream bg-cream/20">
                        {raw ? 'Invalid or unsupported format. Re-generate to create a graph or table.' : 'Only generated when a graph, chart, or table would add value. Re-generate the screen to create one.'}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
      <div className="px-12 py-5 bg-white border-t border-cream flex flex-wrap gap-3 items-center">
        <button onClick={() => navigate(`/projects/${id}/stage2`)} className="px-5 py-2.5 border border-cream rounded-lg font-semibold hover:border-ink">
          ↩ Back
        </button>
        <button
          onClick={() => navigate(`/projects/${id}/stage4`)}
          className="px-5 py-2.5 bg-ink text-paper font-semibold rounded-lg hover:bg-slate"
        >
          Proceed to Visual Mockups →
        </button>
        {emptyCount > 0 && (
          <button
            onClick={regenerateEmptyContent}
            disabled={regenerating}
            className="px-5 py-2.5 border border-sage text-sage rounded-lg font-semibold hover:bg-sage hover:text-white disabled:opacity-50"
          >
            {regenerating ? 'Generating...' : `✨ Generate content for ${emptyCount} empty screen${emptyCount > 1 ? 's' : ''}`}
          </button>
        )}
        <button onClick={exportStoryboard} className="ml-auto px-5 py-2.5 border border-sage text-sage rounded-lg font-semibold hover:bg-sage hover:text-white">
          ↓ Export Storyboard .docx
        </button>
      </div>
    </div>
  );
}
