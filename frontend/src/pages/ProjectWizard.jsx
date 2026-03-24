import { useState, useRef, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../api/client';

const ALLOWED = ['.txt', '.docx', '.pdf', '.pptx', '.ppt'];

function formatBytes(size) {
  const n = Number(size) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function statusLabel(status) {
  if (!status) return 'uploaded';
  return String(status).replace(/_/g, ' ');
}

export default function ProjectWizard() {
  const { id: urlProjectId } = useParams();
  const isExistingProject = !!urlProjectId;
  const parsedUrlProjectId = urlProjectId ? parseInt(urlProjectId, 10) : null;
  const hasValidExistingProjectId = !isExistingProject || (Number.isInteger(parsedUrlProjectId) && parsedUrlProjectId > 0);
  const [step, setStep] = useState(isExistingProject ? 2 : 1);
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState(hasValidExistingProjectId ? parsedUrlProjectId : null);
  const [files, setFiles] = useState([]);
  const [analysing, setAnalysing] = useState(false);
  const [brief, setBrief] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(isExistingProject);
  const [existingProjects, setExistingProjects] = useState([]);
  const [projectsLoading, setProjectsLoading] = useState(!isExistingProject);
  const [deletingProjectId, setDeletingProjectId] = useState(null);
  const fileInput = useRef(null);
  const navigate = useNavigate();

  const openProject = (project) => {
    const pid = project?.id;
    if (!pid) return;
    const stage = String(project?.currentStage || '').toLowerCase();
    if (stage === 'stage1') {
      navigate(`/projects/${pid}/stage1`);
      return;
    }
    if (stage === 'stage2') {
      navigate(`/projects/${pid}/stage2`);
      return;
    }
    if (stage === 'stage3') {
      navigate(`/projects/${pid}/stage3`);
      return;
    }
    if (stage === 'stage4') {
      navigate(`/projects/${pid}/stage4`);
      return;
    }
    navigate(`/projects/${pid}/wizard`);
  };

  useEffect(() => {
    if (!hasValidExistingProjectId) {
      navigate('/projects/new', { replace: true });
      return;
    }
    if (!isExistingProject || !urlProjectId) return;
    setProjectId(parsedUrlProjectId);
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
  }, [hasValidExistingProjectId, isExistingProject, navigate, parsedUrlProjectId, urlProjectId]);

  useEffect(() => {
    if (isExistingProject) return;
    const loadProjects = async () => {
      setProjectsLoading(true);
      try {
        const { data } = await api.get('/projects');
        setExistingProjects(Array.isArray(data) ? data : []);
      } catch {
        setExistingProjects([]);
      } finally {
        setProjectsLoading(false);
      }
    };
    loadProjects();
  }, [isExistingProject]);

  const createProject = async () => {
    const { data } = await api.post('/projects', { title: title || 'Untitled Project' });
    setProjectId(data.id);
    setStep(2);
  };

  const deleteProject = async (project) => {
    const ok = window.confirm(`Delete project "${project?.title || `Project ${project?.id}`}"? This cannot be undone.`);
    if (!ok) return;
    setDeletingProjectId(project.id);
    try {
      await api.delete(`/projects/${project.id}`);
      setExistingProjects((prev) => prev.filter((p) => p.id !== project.id));
    } catch (err) {
      alert(err.response?.data?.error || 'Delete failed');
    } finally {
      setDeletingProjectId(null);
    }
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
          <div className="w-full min-h-[calc(100vh-250px)] flex flex-col">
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

            <div className="mt-8 bg-white border border-cream rounded-2xl overflow-hidden flex-1 min-h-[300px] flex flex-col">
              <div className="px-5 py-4 border-b border-cream flex items-center justify-between">
                <h3 className="font-semibold text-ink">Existing Projects</h3>
                <span className="text-xs font-mono text-mist uppercase tracking-wider">
                  {projectsLoading ? 'Loading...' : `${existingProjects.length} total`}
                </span>
              </div>
              <div className="flex-1 min-h-0 overflow-auto">
                {projectsLoading ? (
                  <div className="px-5 py-4 text-sm text-mist">Loading projects...</div>
                ) : existingProjects.length === 0 ? (
                  <div className="px-5 py-4 text-sm text-mist">No projects created yet.</div>
                ) : (
                  existingProjects.map((p) => (
                    <div
                      key={p.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => openProject(p)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openProject(p);
                        }
                      }}
                      className="px-5 py-3 border-b border-cream last:border-b-0 flex items-center justify-between gap-3 cursor-pointer hover:bg-sage/5 focus:outline-none focus:ring-2 focus:ring-sage/30"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-ink truncate">{p.title || `Project ${p.id}`}</div>
                        <div className="text-xs text-mist mt-0.5">
                          {p.currentStage || 'pre'} · {p.status || 'draft'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openProject(p);
                          }}
                          className="px-3 py-1.5 border border-sage text-sage rounded-lg text-xs font-semibold hover:bg-sage/10 whitespace-nowrap"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteProject(p);
                          }}
                          disabled={deletingProjectId === p.id}
                          className="px-3 py-1.5 border border-rust text-rust rounded-lg text-xs font-semibold hover:bg-rust/10 whitespace-nowrap disabled:opacity-50"
                        >
                          {deletingProjectId === p.id ? 'Deleting...' : 'Delete'}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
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
            {files.length > 0 && (
              <div className="mt-6 bg-white border border-cream rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-cream flex items-center justify-between">
                  <h4 className="font-semibold text-ink">Uploaded files</h4>
                  <span className="text-xs font-mono text-mist uppercase tracking-wider">
                    {files.length} total
                  </span>
                </div>
                <div className="max-h-[280px] overflow-auto">
                  {files.map((f) => (
                    <div
                      key={f.id}
                      className="px-6 py-3 border-b border-cream last:border-b-0 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-ink truncate">{f.originalName || f.storedName}</div>
                        <div className="text-xs text-mist mt-0.5 flex flex-wrap gap-2">
                          <span>{(f.fileType || '').toUpperCase() || 'FILE'}</span>
                          <span>•</span>
                          <span>{formatBytes(f.fileSize)}</span>
                          {f.createdAt ? (
                            <>
                              <span>•</span>
                              <span>{new Date(f.createdAt).toLocaleString()}</span>
                            </>
                          ) : null}
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-sage/10 text-sage text-xs font-semibold capitalize whitespace-nowrap">
                        {statusLabel(f.uploadStatus)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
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
