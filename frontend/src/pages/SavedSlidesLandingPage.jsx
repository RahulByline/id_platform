import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';

export default function SavedSlidesLandingPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState([]);
  const [error, setError] = useState('');

  const canNavigate = useMemo(() => Array.isArray(projects) && projects.length > 0, [projects]);

  useEffect(() => {
    let active = true;
    const loadProjects = async () => {
      setLoading(true);
      setError('');
      try {
        const { data } = await api.get('/projects');
        if (!active) return;
        setProjects(Array.isArray(data) ? data : []);
      } catch (err) {
        if (!active) return;
        setProjects([]);
        setError(err.response?.data?.error || 'Failed to load projects');
      } finally {
        if (active) setLoading(false);
      }
    };
    loadProjects();
    return () => {
      active = false;
    };
  }, []);

  const openSavedSlides = (projectId) => {
    if (!projectId) return;
    navigate(`/projects/${projectId}/saved-slides`);
  };

  return (
    <div className="px-12 py-10">
      <div className="border-b border-cream pb-5 mb-5">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-sage flex items-center gap-2 mb-2">
          <span className="w-6 h-px bg-sage" />
          Saved Slides
        </div>
        <h1 className="font-serif text-4xl text-ink">Select a Project</h1>
        <p className="text-mist text-sm max-w-2xl mt-2">Choose the project to view its saved PPT folders.</p>
      </div>

      {loading ? (
        <div className="text-mist">Loading projects...</div>
      ) : error ? (
        <div className="mb-4 p-4 bg-rust/10 border border-rust/20 rounded-lg text-rust text-sm">{error}</div>
      ) : canNavigate ? (
        <div className="space-y-3">
          {projects.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => openSavedSlides(p.id)}
              className="w-full text-left px-4 py-3 border border-cream rounded-xl hover:border-sage/50 hover:bg-sage/5 transition"
            >
              <div className="font-semibold text-ink">{p.title || `Project ${p.id}`}</div>
              <div className="text-xs text-mist mt-1">{p.currentStage ? `Stage: ${p.currentStage}` : '—'}</div>
            </button>
          ))}
        </div>
      ) : (
        <div className="bg-white border border-cream rounded-xl p-8 text-center">
          <div className="text-slate-600 font-semibold mb-2">No projects found.</div>
          <div className="text-mist text-sm">Create a project first, then save PPTs from Mockups.</div>
        </div>
      )}
    </div>
  );
}

