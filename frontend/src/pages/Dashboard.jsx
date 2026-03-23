import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';

export default function Dashboard() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState({ status: '', stage: '' });

  useEffect(() => {
    const params = new URLSearchParams();
    if (filter.status) params.set('status', filter.status);
    if (filter.stage) params.set('stage', filter.stage);
    api
      .get(`/projects?${params}`)
      .then(({ data }) => setProjects(data))
      .catch(() => setProjects([]))
      .finally(() => setLoading(false));
  }, [filter.status, filter.stage]);

  const stageLabels = {
    pre: 'Ingest',
    stage1: 'Parameters',
    stage2: 'IDD',
    stage3: 'Storyboard',
    stage4: 'Mockups',
  };

  const handleDelete = async (e, projectId) => {
    e.preventDefault();
    e.stopPropagation();
    if (!window.confirm('Are you sure you want to delete this project? This cannot be undone.')) return;
    try {
      await api.delete(`/projects/${projectId}`);
      setProjects((prev) => prev.filter((p) => p.id !== projectId));
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to delete project');
    }
  };

  return (
    <div>
      <div className="px-12 py-10 border-b border-cream bg-white">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-sage flex items-center gap-2 mb-2">
          <span className="w-6 h-px bg-sage" />
          Dashboard
        </div>
        <h1 className="font-serif text-4xl text-ink mb-2">Projects</h1>
        <p className="text-mist text-sm max-w-xl">
          Manage your instructional design projects. Create new projects or continue existing ones.
        </p>
      </div>
      <div className="p-12">
        <div className="flex items-center justify-between mb-6">
          <div className="flex gap-3">
            <select
              value={filter.status}
              onChange={(e) => setFilter((f) => ({ ...f, status: e.target.value }))}
              className="px-4 py-2 border border-cream rounded-lg bg-white text-sm"
            >
              <option value="">All statuses</option>
              <option value="draft">Draft</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
            </select>
            <select
              value={filter.stage}
              onChange={(e) => setFilter((f) => ({ ...f, stage: e.target.value }))}
              className="px-4 py-2 border border-cream rounded-lg bg-white text-sm"
            >
              <option value="">All stages</option>
              {Object.entries(stageLabels).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <Link
            to="/projects/new"
            className="px-5 py-2.5 bg-sage text-white font-semibold rounded-lg hover:bg-sage/90 transition"
          >
            + New Project
          </Link>
        </div>
        {loading ? (
          <div className="text-mist">Loading...</div>
        ) : projects.length === 0 ? (
          <div className="bg-white border border-cream rounded-2xl p-16 text-center">
            <p className="text-mist mb-4">No projects yet</p>
            <Link
              to="/projects/new"
              className="inline-flex px-5 py-2.5 bg-sage text-white font-semibold rounded-lg hover:bg-sage/90"
            >
              Create your first project
            </Link>
          </div>
        ) : (
          <div className="grid gap-4">
            {projects.map((p) => (
              <Link
                key={p.id}
                to={`/projects/${p.id}/wizard`}
                className="block bg-white border border-cream rounded-xl p-5 hover:border-sage/30 transition"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-ink">{p.title}</h3>
                    <p className="text-sm text-mist mt-0.5">
                      {stageLabels[p.currentStage] || p.currentStage} · {p._count?.uploadedFiles || 0} files
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs text-sage2">{p.status}</span>
                    <button
                      type="button"
                      onClick={(e) => handleDelete(e, p.id)}
                      className="p-1.5 rounded-lg text-mist hover:text-red-600 hover:bg-red-50 transition"
                      title="Delete project"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="3 6 5 6 21 6" />
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        <line x1="10" y1="11" x2="10" y2="17" />
                        <line x1="14" y1="11" x2="14" y2="17" />
                      </svg>
                    </button>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
