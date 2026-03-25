import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/client';

/** Parse JSON safely; return null if invalid */
function tryParseJson(str) {
  if (!str || typeof str !== 'string') return null;
  try {
    return JSON.parse(str);
  } catch {
    return null;
  }
}

/** Render text with **bold** markers as highlighted spans */
function renderWithHighlights(text) {
  if (!text) return null;
  const parts = [];
  let remaining = String(text);
  let key = 0;
  while (remaining.length > 0) {
    const match = remaining.match(/\*\*(.+?)\*\*/);
    if (match) {
      const before = remaining.slice(0, match.index);
      if (before) parts.push(<span key={key++}>{before}</span>);
      parts.push(<strong key={key++} className="text-ink font-semibold">{match[1]}</strong>);
      remaining = remaining.slice(match.index + match[0].length);
    } else {
      parts.push(<span key={key++}>{remaining}</span>);
      break;
    }
  }
  return parts.length === 1 && typeof parts[0] === 'string' ? parts[0] : parts;
}

/** Structured IDD display with tables, bullets, and highlights */
function IddDisplay({ idd }) {
  const projectOverview = idd.projectOverview || '—';
  const learningArchitecture = idd.learningArchitecture || '—';
  const instructionalStrategy = idd.instructionalStrategy || '—';

  // Parse instructionalStrategy: may be JSON array [{module, strategy}] or text
  const strategyData = tryParseJson(instructionalStrategy);
  const isStrategyArray = Array.isArray(strategyData) && strategyData.length > 0;
  const strategyRows = isStrategyArray
    ? strategyData.map((row) => ({
        module: row.module ?? row.title ?? row.name ?? '—',
        strategy: row.strategy ?? row.description ?? row.content ?? '—',
      }))
    : [];

  // Parse learningArchitecture: may be JSON array [{module, duration, description}] or text
  const archData = tryParseJson(learningArchitecture);
  const isArchArray = Array.isArray(archData) && archData.length > 0;
  const archRows = isArchArray
    ? archData.map((row) => ({
        module: row.module ?? row.title ?? row.name ?? '—',
        duration: row.duration ?? row.seatTime ?? row.time ?? '',
        description: row.description ?? row.content ?? row.strategy ?? '—',
      }))
    : [];

  // Try to extract bullet points from project overview (lines starting with • or - or *)
  const overviewLines = typeof projectOverview === 'string'
    ? projectOverview.split(/\n+/).map((s) => s.trim()).filter(Boolean)
    : [];

  return (
    <div className="space-y-8">
      {/* Project Overview */}
      <section>
        <h3 className="font-semibold text-slate mb-3 flex items-center gap-2">
          <span className="w-1 h-5 bg-sage rounded" />
          Project Overview
        </h3>
        <div className="text-sm text-slate leading-relaxed min-h-[160px] py-2">
          {overviewLines.length > 1 ? (
            <ul className="list-disc list-inside space-y-2 pl-1">
              {overviewLines.map((line, i) => (
                <li key={i}>{renderWithHighlights(line.replace(/^[•\-*]\s*/, ''))}</li>
              ))}
            </ul>
          ) : (
            <p>{renderWithHighlights(projectOverview)}</p>
          )}
        </div>
      </section>

      {/* Learning Architecture */}
      <section>
        <h3 className="font-semibold text-slate mb-3 flex items-center gap-2">
          <span className="w-1 h-5 bg-sage rounded" />
          Learning Architecture
        </h3>
        {isArchArray ? (
          <div className="overflow-x-auto rounded-lg border border-cream">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-sage/10">
                  <th className="text-left py-3 px-4 font-semibold text-ink">Module</th>
                  <th className="text-left py-3 px-4 font-semibold text-ink w-28">Duration</th>
                  <th className="text-left py-3 px-4 font-semibold text-ink">Description</th>
                </tr>
              </thead>
              <tbody>
                {archRows.map((row, i) => (
                  <tr key={i} className="border-t border-cream hover:bg-cream/30">
                    <td className="py-3 px-4 font-medium text-ink">{row.module}</td>
                    <td className="py-3 px-4 text-sage font-mono text-xs">{row.duration}</td>
                    <td className="py-3 px-4 text-slate">{row.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
        <div className="text-sm text-slate leading-relaxed min-h-[160px] py-2">
            {archRows.length === 0 && typeof learningArchitecture === 'string' && learningArchitecture.includes('\n') ? (
              <ul className="list-disc list-inside space-y-2 pl-1">
                {learningArchitecture.split(/\n+/).map((line, i) => (
                  <li key={i}>{renderWithHighlights(line.trim().replace(/^[•\-*]\s*/, ''))}</li>
                ))}
              </ul>
            ) : (
              <p>{renderWithHighlights(learningArchitecture)}</p>
            )}
          </div>
        )}
      </section>

      {/* Instructional Strategy */}
      <section>
        <h3 className="font-semibold text-slate mb-3 flex items-center gap-2">
          <span className="w-1 h-5 bg-sage rounded" />
          Instructional Strategy
        </h3>
        {strategyRows.length > 0 ? (
          <div className="overflow-x-auto rounded-lg border border-cream">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-sage/10">
                  <th className="text-left py-3 px-4 font-semibold text-ink w-48">Module</th>
                  <th className="text-left py-3 px-4 font-semibold text-ink">Strategy</th>
                </tr>
              </thead>
              <tbody>
                {strategyRows.map((row, i) => (
                  <tr key={i} className="border-t border-cream hover:bg-cream/30">
                    <td className="py-3 px-4 font-medium text-ink align-top">{row.module}</td>
                    <td className="py-3 px-4 text-slate align-top">{row.strategy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
        <div className="text-sm text-slate leading-relaxed min-h-[160px] py-2">
            {typeof instructionalStrategy === 'string' && instructionalStrategy.includes('\n') ? (
              <ul className="list-disc list-inside space-y-2 pl-1">
                {instructionalStrategy.split(/\n+/).map((line, i) => (
                  <li key={i}>{renderWithHighlights(line.trim().replace(/^[•\-*]\s*/, ''))}</li>
                ))}
              </ul>
            ) : (
              <p>{renderWithHighlights(instructionalStrategy)}</p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

export default function Stage2Page() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [tab, setTab] = useState('outline');
  const [modules, setModules] = useState([]);
  const [idd, setIdd] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [expanded, setExpanded] = useState({});
  const [moduleCount, setModuleCount] = useState(4);
  const [proceeding, setProceeding] = useState(false);
  const [guidelineStatus, setGuidelineStatus] = useState({
    accessibilityGuidelineName: null,
    contentGuidelineName: null,
  });

  useEffect(() => {
    Promise.all([
      api.get(`/projects/${id}/outline`).then((r) => r.data.modules || []),
      api.get(`/projects/${id}/idd`).then((r) => r.data).catch(() => null),
      api.get(`/projects/${id}/guidelines`).then((r) => r.data || {}).catch(() => ({})),
    ])
      .then(([mods, iddData, guidelines]) => {
        setModules(mods);
        setIdd(iddData);
        setGuidelineStatus({
          accessibilityGuidelineName: guidelines?.accessibilityGuidelineName || null,
          contentGuidelineName: guidelines?.contentGuidelineName || null,
        });
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id]);

  const hasUploadedGuidelines =
    String(guidelineStatus.accessibilityGuidelineName || '').trim().length > 0 &&
    String(guidelineStatus.contentGuidelineName || '').trim().length > 0;

  const generateOutline = async () => {
    setGenerating(true);
    try {
      await api.post(`/projects/${id}/generate-outline`, { moduleCount });
      const { data } = await api.get(`/projects/${id}/outline`);
      setModules(data.modules || []);
    } catch (err) {
      alert(err.response?.data?.error || 'Generation failed');
    }
    setGenerating(false);
  };

  const generateIdd = async () => {
    setGenerating(true);
    try {
      const { data } = await api.post(`/projects/${id}/generate-idd`);
      setIdd(data);
    } catch (err) {
      alert(err.response?.data?.error || 'Generation failed');
    }
    setGenerating(false);
  };

  const proceedToStoryboard = async () => {
    setProceeding(true);
    try {
      await api.post(`/projects/${id}/generate-storyboard-with-content`, {}, { timeout: 300000 });
      navigate(`/projects/${id}/stage3`);
    } catch (err) {
      const msg = err.response?.data?.error || 'Generation failed';
      alert(msg);
    }
    setProceeding(false);
  };

  const exportIdd = async () => {
    try {
      const { data } = await api.post(`/projects/${id}/export/idd-docx`);
      alert(`Exported: ${data.filename}`);
    } catch (err) {
      alert(err.response?.data?.error || 'Export failed');
    }
  };

  const toggleModule = (num) => setExpanded((e) => ({ ...e, [num]: !e[num] }));

  const updateModule = async (moduleId, field, value) => {
    try {
      await api.put(`/projects/${id}/outline/module/${moduleId}`, { [field]: value });
      setModules((prev) =>
        prev.map((m) => (m.id === moduleId ? { ...m, [field]: value } : m))
      );
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to save');
    }
  };

  const saveOutlineChanges = async () => {
    setSaving(true);
    try {
      for (const m of modules) {
        await api.put(`/projects/${id}/outline/module/${m.id}`, {
          title: m.title,
          description: m.description,
          seatTimeMinutes: m.seatTimeMinutes,
        });
        for (const t of m.topics || []) {
          const points = typeof t.keyLearningPointsJson === 'string' ? JSON.parse(t.keyLearningPointsJson || '[]') : t.keyLearningPointsJson || [];
          await api.put(`/projects/${id}/outline/topic/${t.id}`, {
            title: t.title,
            keyLearningPoints: Array.isArray(points) ? points : [],
          });
        }
      }
      alert('Changes saved.');
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const updateTopic = async (topicId, field, value) => {
    try {
      const payload = field === 'keyLearningPoints' ? { keyLearningPoints: value } : { [field]: value };
      await api.put(`/projects/${id}/outline/topic/${topicId}`, payload);
      const stateField = field === 'keyLearningPoints' ? 'keyLearningPointsJson' : field;
      const stateValue = field === 'keyLearningPoints' ? JSON.stringify(value) : value;
      setModules((prev) =>
        prev.map((m) => ({
          ...m,
          topics: m.topics?.map((t) =>
            t.id === topicId ? { ...t, [stateField]: stateValue } : t
          ) || [],
        }))
      );
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to save');
    }
  };

  if (loading) return <div className="p-12">Loading...</div>;

  return (
    <div>
      <div className="px-12 py-10 border-b border-cream bg-white">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-sage flex items-center gap-2 mb-2">
          <span className="w-6 h-px bg-sage" />
          Stage 2
        </div>
        <h1 className="font-serif text-4xl text-ink mb-2">
          Content Outline <span className="italic text-sage">& IDD</span>
        </h1>
        <p className="text-mist text-sm max-w-xl">
          AI has generated your Instructional Design Document and content outline. Review and approve before storyboarding.
        </p>
      </div>
      <div className="p-12">
        <div className="flex gap-0 border-b border-cream mb-6">
          {['outline', 'idd'].map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-5 py-2.5 font-medium text-sm border-b-2 transition ${
                tab === t ? 'text-sage border-sage' : 'text-mist border-transparent hover:text-ink'
              }`}
            >
              {t === 'outline' ? '📐 Content Outline' : '📄 IDD'}
            </button>
          ))}
        </div>

        {tab === 'outline' && (
          <>
            <div className="flex justify-between items-center mb-4 flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs text-mist">AI Generated</span>
                <label className="flex items-center gap-2 text-sm text-slate">
                  <span>Modules:</span>
                  <select
                    value={moduleCount}
                    onChange={(e) => setModuleCount(Number(e.target.value))}
                    className="border border-cream rounded-lg px-3 py-1.5 text-ink bg-white focus:border-sage focus:outline-none"
                  >
                    {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={saveOutlineChanges}
                  disabled={saving || modules.length === 0}
                  className="px-4 py-2 bg-sage text-white rounded-lg text-sm font-medium hover:bg-sage/90 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save changes'}
                </button>
                <button
                  onClick={generateOutline}
                  disabled={generating}
                  className="px-4 py-2 border border-sage rounded-lg text-sage text-sm hover:bg-sage hover:text-white disabled:opacity-50"
                >
                  {generating ? 'Generating...' : modules.length ? 'Regenerate Outline' : 'Generate Outline'}
                </button>
              </div>
            </div>
            {modules.length === 0 ? (
              <div className="bg-white border border-cream rounded-2xl p-16 text-center">
                <p className="text-mist mb-6">No content outline yet. Generate one from your project parameters and content brief.</p>
                <div className="flex items-center justify-center gap-3 mb-6">
                  <label className="flex items-center gap-2 text-sm text-slate">
                    <span>Number of modules:</span>
                    <select
                      value={moduleCount}
                      onChange={(e) => setModuleCount(Number(e.target.value))}
                      className="border border-cream rounded-lg px-3 py-1.5 text-ink bg-white focus:border-sage focus:outline-none"
                    >
                      {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <button
                  onClick={generateOutline}
                  disabled={generating}
                  className="px-6 py-3 bg-sage text-white font-semibold rounded-lg hover:bg-sage/90 disabled:opacity-50"
                >
                  {generating ? 'Generating...' : 'Generate Content Outline'}
                </button>
              </div>
            ) : (
            <div className="space-y-3">
              {modules.map((m) => (
                <div key={m.id} className="border border-cream rounded-xl overflow-hidden bg-white">
                  <div
                    onClick={() => toggleModule(m.moduleNo)}
                    className="px-5 py-4 bg-ink text-paper flex items-center gap-3 cursor-pointer"
                  >
                    <div className="w-7 h-7 rounded-md bg-sage flex items-center justify-center font-mono text-xs">
                      M{m.moduleNo}
                    </div>
                    <input
                      value={m.title}
                      onChange={(e) => setModules((prev) => prev.map((mod) => (mod.id === m.id ? { ...mod, title: e.target.value } : mod)))}
                      onBlur={(e) => updateModule(m.id, 'title', e.target.value)}
                      onClick={(ev) => ev.stopPropagation()}
                      className="font-semibold flex-1 bg-transparent border-none outline-none text-paper placeholder:text-mist/50 min-w-0"
                      placeholder="Module title"
                    />
                    <span className="font-mono text-xs text-mist">
                      {m.topics?.length || 0} topics · {m.seatTimeMinutes || 0} mins
                    </span>
                    <span>{expanded[m.moduleNo] ? '▾' : '▸'}</span>
                  </div>
                  {expanded[m.moduleNo] && (
                    <div className="p-5 space-y-3">
                      {m.topics?.map((t) => {
                        let points = [];
                        try {
                          points = typeof t.keyLearningPointsJson === 'string' ? JSON.parse(t.keyLearningPointsJson || '[]') : t.keyLearningPointsJson || [];
                        } catch {
                          points = [];
                        }
                        const pointsText = Array.isArray(points) ? points.map((p) => `– ${p}`).join('\n') : '';
                        return (
                          <div key={t.id} className="border-l-2 border-cream pl-4 py-2">
                            <input
                              value={t.title}
                              onChange={(e) => setModules((prev) =>
                                prev.map((mod) => ({
                                  ...mod,
                                  topics: mod.topics?.map((top) => (top.id === t.id ? { ...top, title: e.target.value } : top)) || [],
                                }))
                              )}
                              onBlur={(e) => updateTopic(t.id, 'title', e.target.value)}
                              className="font-semibold text-ink w-full border border-transparent hover:border-cream rounded px-1 py-0.5 focus:border-sage focus:outline-none"
                              placeholder="Topic title"
                            />
                            <textarea
                              value={pointsText}
                              onChange={(e) => setModules((prev) =>
                                prev.map((mod) => ({
                                  ...mod,
                                  topics: mod.topics?.map((top) => {
                                    if (top.id !== t.id) return top;
                                    const lines = e.target.value.split('\n').map((s) => s.replace(/^[–\-]\s*/, '').trim()).filter(Boolean);
                                    return { ...top, keyLearningPointsJson: JSON.stringify(lines) };
                                  }) || [],
                                }))
                              )}
                              onBlur={(e) => {
                                const lines = e.target.value.split('\n').map((s) => s.replace(/^[–\-]\s*/, '').trim()).filter(Boolean);
                                updateTopic(t.id, 'keyLearningPoints', lines);
                              }}
                              className="text-sm text-slate w-full mt-1 min-h-[80px] px-2 py-1.5 border border-cream rounded-lg resize-y focus:border-sage focus:outline-none"
                              placeholder="Enter key learning points (one per line, optional – prefix)"
                              rows={4}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
            )}
          </>
        )}

        {tab === 'idd' && (
          <>
            <div className="flex justify-between items-center mb-4">
              <span className="font-mono text-xs text-mist">AI Generated</span>
              <div className="flex gap-2">
                <button
                  onClick={generateIdd}
                  disabled={generating}
                  className="px-4 py-2 border border-sage rounded-lg text-sage text-sm hover:bg-sage hover:text-white disabled:opacity-50"
                >
                  {generating ? 'Generating...' : idd ? 'Regenerate IDD' : 'Generate IDD'}
                </button>
                <button
                  onClick={exportIdd}
                  className="px-4 py-2 border border-sage rounded-lg text-sage text-sm hover:bg-sage hover:text-white"
                >
                  ↓ Export .docx
                </button>
              </div>
            </div>
            <div className="bg-white border border-cream rounded-2xl p-8">
              {idd ? (
                <IddDisplay idd={idd} />
              ) : (
                <div className="text-center py-12">
                  <p className="text-mist mb-6">No IDD yet. Generate one from your content outline and project parameters.</p>
                  <button
                    onClick={generateIdd}
                    disabled={generating}
                    className="px-6 py-3 bg-sage text-white font-semibold rounded-lg hover:bg-sage/90 disabled:opacity-50"
                  >
                    {generating ? 'Generating...' : 'Generate IDD'}
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
      <div className="px-12 py-5 bg-white border-t border-cream flex gap-3">
        <button onClick={() => navigate(`/projects/${id}/stage1`)} className="px-5 py-2.5 border border-cream rounded-lg font-semibold hover:border-ink">
          ↩ Back
        </button>
        <button
          onClick={() => navigate(`/projects/${id}/guidelines`)}
          className="px-5 py-2.5 border border-sage text-sage rounded-lg font-semibold hover:bg-sage/10"
        >
          Upload Guideline Files
        </button>
        {hasUploadedGuidelines ? (
          <button
            onClick={proceedToStoryboard}
            disabled={proceeding || modules.length === 0}
            className="px-5 py-2.5 bg-ink text-paper font-semibold rounded-lg hover:bg-slate disabled:opacity-50"
          >
            {proceeding ? 'Generating storyboard & content...' : 'Proceed to Storyboard →'}
          </button>
        ) : (
          <div className="px-4 py-2.5 text-xs text-mist border border-cream rounded-lg bg-paper/60 flex items-center">
            Upload Accessibility and Design guideline files to enable Proceed.
          </div>
        )}
      </div>
    </div>
  );
}
