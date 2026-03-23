import { useState, useRef, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../api/client';

const ALLOWED = ['.txt', '.docx', '.pdf', '.pptx', '.ppt'];

export default function ProjectWizard() {
  const { id: urlProjectId } = useParams();
  const isExistingProject = !!urlProjectId;
  const [step, setStep] = useState(isExistingProject ? 2 : 1);
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState(isExistingProject ? parseInt(urlProjectId, 10) : null);
  const [files, setFiles] = useState([]);
  const [analysing, setAnalysing] = useState(false);
  const [brief, setBrief] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(isExistingProject);
  const fileInput = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!isExistingProject || !urlProjectId) return;
    const loadExisting = async () => {
      setLoading(true);
      try {
        const [filesRes, briefRes] = await Promise.all([
          api.get(`/projects/${urlProjectId}/files`).catch(() => ({ data: [] })),
          api.get(`/projects/${urlProjectId}/content-brief`).catch(() => ({ data: null })),
        ]);
        setFiles(filesRes.data || []);
        if (briefRes.data) {
          setBrief(briefRes.data);
          setStep(3);
        } else {
          setStep(2);
        }
      } catch {
        setStep(2);
      } finally {
        setLoading(false);
      }
    };
    loadExisting();
  }, [isExistingProject, urlProjectId]);

  const createProject = async () => {
    const { data } = await api.post('/projects', { title: title || 'Untitled Project' });
    setProjectId(data.id);
    setStep(2);
  };

  const handleUpload = async (e) => {
    const selected = Array.from(e.target.files || []).filter((f) =>
      ALLOWED.some((ext) => f.name.toLowerCase().endsWith(ext))
    );
    if (!selected.length || !projectId) return;
    setError('');
    const formData = new FormData();
    selected.forEach((f) => formData.append('files', f));
    try {
      await api.post(`/projects/${projectId}/upload`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const { data } = await api.get(`/projects/${projectId}/files`);
      setFiles(data);
    } catch (err) {
      setError(err.response?.data?.error || 'Upload failed');
    }
  };

  const analyzeContent = async () => {
    if (!projectId) return;
    setAnalysing(true);
    setError('');
    try {
      const { data } = await api.post(`/projects/${projectId}/analyze-content`);
      setBrief(data);
      setStep(3);
    } catch (err) {
      setError(err.response?.data?.error || 'Analysis failed');
    } finally {
      setAnalysing(false);
    }
  };

  const acceptBrief = () => {
    navigate(`/projects/${projectId}/stage1`);
  };

  const themes = brief?.keyThemesJson ? (typeof brief.keyThemesJson === 'string' ? JSON.parse(brief.keyThemesJson || '[]') : brief.keyThemesJson) : [];
  const gaps = brief?.identifiedGapsJson ? (typeof brief.identifiedGapsJson === 'string' ? JSON.parse(brief.identifiedGapsJson || '[]') : brief.identifiedGapsJson) : [];

  return (
    <div>
      <div className="px-12 py-10 border-b border-cream bg-white">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-sage flex items-center gap-2 mb-2">
          <span className="w-6 h-px bg-sage" />
          Pre-Stage
        </div>
        <h1 className="font-serif text-4xl text-ink mb-2">
          Content <span className="italic text-sage">Ingestion & Analysis</span>
        </h1>
        <p className="text-mist text-sm max-w-xl">
          Upload your raw source materials. The AI will analyse the corpus and generate a structured Content Brief.
        </p>
      </div>
      <div className="p-12">
        {loading && (
          <div className="text-mist">Loading project…</div>
        )}
        {!loading && step === 1 && (
          <div className="max-w-xl">
            <label className="block text-sm font-semibold text-slate mb-2">Project title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. UK GDPR Compliance Training"
              className="w-full px-4 py-2.5 border border-cream rounded-lg mb-6"
            />
            <button
              onClick={createProject}
              className="px-5 py-2.5 bg-sage text-white font-semibold rounded-lg hover:bg-sage/90"
            >
              Create & Continue
            </button>
          </div>
        )}

        {!loading && step === 2 && (
          <>
            {error && (
              <div className="mb-4 p-3 bg-rust/10 border border-rust/20 rounded-lg text-rust text-sm">
                {error}
              </div>
            )}
            <div
              onClick={() => fileInput.current?.click()}
              className="border-2 border-dashed border-mist rounded-2xl bg-white p-16 text-center cursor-pointer hover:border-sage transition"
            >
              <input
                ref={fileInput}
                type="file"
                multiple
                accept={ALLOWED.join(',')}
                onChange={handleUpload}
                className="hidden"
              />
              <div className="text-4xl mb-4">⬆</div>
              <h3 className="font-serif text-xl mb-2">Drop your content here</h3>
              <p className="text-mist text-sm mb-4">Upload one or more files — they'll be merged into a single corpus</p>
              <div className="flex justify-center gap-2 flex-wrap">
                {ALLOWED.map((t) => (
                  <span key={t} className="px-3 py-1 bg-cream rounded-full font-mono text-xs text-slate">
                    {t}
                  </span>
                ))}
              </div>
              {files.length > 0 && (
                <p className="mt-4 text-sage font-semibold">{files.length} file(s) uploaded</p>
              )}
            </div>
            {analysing && (
              <div className="mt-6 flex items-center gap-3 p-4 bg-sage/5 border border-sage/20 rounded-lg text-sage">
                <div className="flex gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-sage animate-bounce" />
                  <span className="w-1.5 h-1.5 rounded-full bg-sage animate-bounce" style={{ animationDelay: '0.2s' }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-sage animate-bounce" style={{ animationDelay: '0.4s' }} />
                </div>
                <span>Analysing content corpus…</span>
              </div>
            )}
            <div className="mt-8 flex gap-3">
              <button
                onClick={analyzeContent}
                disabled={!files.length || analysing}
                className="px-5 py-2.5 bg-ink text-paper font-semibold rounded-lg hover:bg-slate disabled:opacity-50"
              >
                {analysing ? 'Analysing...' : 'Analyse with AI'}
              </button>
            </div>
          </>
        )}

        {!loading && step === 3 && brief && (
          <>
            {error && (
              <div className="mb-4 p-3 bg-rust/10 border border-rust/20 rounded-lg text-rust text-sm">
                {error}
              </div>
            )}
            <div className="bg-ink text-paper rounded-2xl p-8 relative overflow-hidden">
              <span className="absolute -top-5 -right-2 font-serif text-[120px] text-white/5 italic pointer-events-none">
                AI
              </span>
              <div className="flex justify-between items-center mb-6">
                <h2 className="font-serif text-xl flex items-center gap-2">
                  📋 AI Content Brief
                  <span className="bg-sage text-white font-mono text-[9px] uppercase tracking-wider px-2.5 py-0.5 rounded-full">
                    AI Generated
                  </span>
                </h2>
                <button
                  type="button"
                  onClick={analyzeContent}
                  disabled={analysing}
                  className="px-4 py-2 rounded-lg border border-white/20 hover:bg-white/10 transition font-medium text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {analysing ? 'Regenerating…' : 'Regenerate'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-white/5 border border-white/10 rounded-lg p-4">
                  <span className="font-mono text-[9px] uppercase text-sage2 block mb-1">Topic Summary</span>
                  <span className="text-sm">{brief.topicSummary || '—'}</span>
                </div>
                <div className="bg-white/5 border border-white/10 rounded-lg p-4">
                  <span className="font-mono text-[9px] uppercase text-sage2 block mb-1">Complexity & Volume</span>
                  <span className="text-sm text-gold font-semibold">
                    {brief.complexityLevel} · {brief.seatTimeEstimate || '—'}
                  </span>
                </div>
                <div className="col-span-2 bg-white/5 border border-white/10 rounded-lg p-4">
                  <span className="font-mono text-[9px] uppercase text-sage2 block mb-2">Key Themes</span>
                  <div className="flex flex-wrap gap-2">
                    {(Array.isArray(themes) ? themes : []).map((t) => (
                      <span key={t} className="px-2 py-0.5 bg-sage2/20 text-sage2 rounded font-mono text-xs">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="bg-white/5 border border-white/10 rounded-lg p-4">
                  <span className="font-mono text-[9px] uppercase text-sage2 block mb-1">Source Tone</span>
                  <span className="text-sm">{brief.toneStyle || '—'}</span>
                </div>
                <div className="bg-white/5 border border-white/10 rounded-lg p-4">
                  <span className="font-mono text-[9px] uppercase text-sage2 block mb-1">Structural Assessment</span>
                  <span className="text-sm">{brief.structuralAssessment || '—'}</span>
                </div>
                {(Array.isArray(gaps) ? gaps : []).length > 0 && (
                  <div className="col-span-2 bg-white/5 border border-white/10 rounded-lg p-4">
                    <span className="font-mono text-[9px] uppercase text-sage2 block mb-2">Content & SME Gaps</span>
                    <ul className="space-y-1">
                      {gaps.map((g, i) => (
                        <li key={i} className="flex gap-2 text-sm">
                          <span>⚠</span>
                          {typeof g === 'object' ? g.text : g}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
            <div className="mt-8 flex gap-3">
              <button
                onClick={acceptBrief}
                className="px-5 py-2.5 bg-ink text-paper font-semibold rounded-lg hover:bg-slate"
              >
                Accept Brief → Begin Parameters
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
