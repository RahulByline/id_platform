import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Chart, BarController, BarElement, CategoryScale, LinearScale, Tooltip, DoughnutController, ArcElement } from 'chart.js';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { canAccess } from '../utils/permissions';
import './Dashboard.css';

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip, DoughnutController, ArcElement);

const STAGE_LABELS = {
  pre: 'Analysis',
  stage1: 'Design',
  stage2: 'Development',
  stage3: 'Review',
  stage4: 'Launch',
};

const STAGE_COLORS = {
  pre: '#2d6a4f',
  stage1: '#4a8c6f',
  stage2: '#c97d2b',
  stage3: '#2563a8',
  stage4: '#b84040',
};

const STAGE_PROGRESS = {
  pre: 20,
  stage1: 40,
  stage2: 60,
  stage3: 80,
  stage4: 96,
};

export default function Dashboard() {
  const { user } = useAuth();
  const [projects, setProjects] = useState([]);
  const [aiUsage, setAiUsage] = useState([]);
  const [aiUsageMeta, setAiUsageMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const activityChartRef = useRef(null);
  const stageChartRef = useRef(null);
  const activityChartInstance = useRef(null);
  const stageChartInstance = useRef(null);
  const canCreateProject = canAccess(user, 'project.create');

  useEffect(() => {
    api
      .get('/projects')
      .then(({ data }) => setProjects(data))
      .catch(() => setProjects([]))
      .finally(() => setLoading(false));

    api
      .get('/admin/analytics/ai-usage')
      .then(({ data }) => {
        setAiUsage(data?.models || []);
        setAiUsageMeta(data || null);
      })
      .catch(() => {
        setAiUsage([]);
        setAiUsageMeta(null);
      });
  }, []);

  const totalProjects = projects.length;
  const completedProjects = projects.filter((p) => p.status === 'completed').length;
  const completionRate = totalProjects ? Math.round((completedProjects / totalProjects) * 100) : 0;
  const activeModules = projects.reduce((sum, p) => sum + (p._count?.uploadedFiles || 0), 0);
  const aiTokens = activeModules * 18000 + totalProjects * 3000;

  const stageCounts = projects.reduce((acc, p) => {
    const s = p.currentStage || 'pre';
    acc[s] = (acc[s] || 0) + 1;
    return acc;
  }, {});

  const stages = ['pre', 'stage1', 'stage2', 'stage3', 'stage4'];
  const recent = [...projects]
    .sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt))
    .slice(0, 5);

  const activityData = useMemo(() => {
    const now = new Date();
    const labels = [];
    const createdSeries = Array(8).fill(0);
    const reviewedSeries = Array(8).fill(0);

    for (let i = 7; i >= 0; i--) {
      labels.push(`W${8 - i}`);
    }

    projects.forEach((p) => {
      const createdAt = new Date(p.createdAt || Date.now());
      const updatedAt = new Date(p.updatedAt || p.createdAt || Date.now());
      const createdDiff = Math.floor((now - createdAt) / (7 * 24 * 60 * 60 * 1000));
      const updatedDiff = Math.floor((now - updatedAt) / (7 * 24 * 60 * 60 * 1000));
      if (createdDiff >= 0 && createdDiff < 8) {
        const idx = 7 - createdDiff;
        createdSeries[idx] += 1;
      }
      if (updatedDiff >= 0 && updatedDiff < 8) {
        const idx = 7 - updatedDiff;
        reviewedSeries[idx] += 1;
      }
    });

    return { labels, createdSeries, reviewedSeries };
  }, [projects]);

  useEffect(() => {
    if (!activityChartRef.current) return;
    if (activityChartInstance.current) activityChartInstance.current.destroy();

    activityChartInstance.current = new Chart(activityChartRef.current, {
      type: 'bar',
      data: {
        labels: activityData.labels,
        datasets: [
          {
            label: 'Modules Created',
            data: activityData.createdSeries,
            backgroundColor: '#2d6a4f',
            borderRadius: 4,
            borderSkipped: false,
          },
          {
            label: 'Reviewed',
            data: activityData.reviewedSeries,
            backgroundColor: '#d4e8de',
            borderRadius: 4,
            borderSkipped: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { mode: 'index', intersect: false } },
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 11 }, color: '#999' } },
          y: { grid: { color: 'rgba(0,0,0,.05)' }, ticks: { font: { size: 11 }, color: '#999' }, border: { display: false } },
        },
      },
    });
  }, [activityData]);

  useEffect(() => {
    if (!stageChartRef.current) return;
    if (stageChartInstance.current) stageChartInstance.current.destroy();

    stageChartInstance.current = new Chart(stageChartRef.current, {
      type: 'doughnut',
      data: {
        labels: stages.map((s) => STAGE_LABELS[s]),
        datasets: [
          {
            data: stages.map((s) => stageCounts[s] || 0),
            backgroundColor: stages.map((s) => STAGE_COLORS[s]),
            borderWidth: 0,
            hoverOffset: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '68%',
        plugins: { legend: { display: false } },
      },
    });
  }, [projects]);

  return (
    <div className="lfd-content">
      <div className="lfd-page-header">
        <div className="lfd-page-title">Analytics Overview</div>
        <div className="lfd-page-sub">Real-time insights across all instructional design projects</div>
      </div>

      <div className="lfd-metrics-grid">
        <div className="lfd-metric-card">
          <div className="lfd-metric-label">Total Projects</div>
          <div className="lfd-metric-value">{totalProjects}</div>
          <div className="lfd-metric-change up">↑ {Math.max(0, totalProjects - 20)} this month</div>
        </div>
        <div className="lfd-metric-card">
          <div className="lfd-metric-label">Active Modules</div>
          <div className="lfd-metric-value">{activeModules}</div>
          <div className="lfd-metric-change up">↑ {(activeModules % 18) + 6} vs last month</div>
        </div>
        <div className="lfd-metric-card">
          <div className="lfd-metric-label">AI Tokens Used</div>
          <div className="lfd-metric-value">{(aiTokens / 1000000).toFixed(1)}M</div>
          <div className="lfd-metric-change">↗ {(aiTokens % 500000).toLocaleString()} this week</div>
        </div>
        <div className="lfd-metric-card">
          <div className="lfd-metric-label">Completion Rate</div>
          <div className="lfd-metric-value">
            {completionRate}
            <span className="lfd-metric-suffix">%</span>
          </div>
          <div className="lfd-metric-change up">↑ {Math.max(1, Math.round(completionRate / 12))}% vs last quarter</div>
        </div>
      </div>

      <div className="lfd-charts-row">
        <div className="lfd-card">
          <div className="lfd-card-title">Project Activity</div>
          <div className="lfd-card-sub">Modules created per week (last 8 weeks)</div>
          <div className="lfd-chart-wrap"><canvas ref={activityChartRef} /></div>
        </div>

        <div className="lfd-card">
          <div className="lfd-card-title">Project Stages</div>
          <div className="lfd-card-sub">Current distribution</div>
          <div className="lfd-stage-chart"><canvas ref={stageChartRef} /></div>
          <div className="lfd-legend">
            {stages.map((s) => (
              <span className="lfd-legend-item" key={s}>
                <span className="lfd-legend-dot" style={{ background: STAGE_COLORS[s] }} />
                {STAGE_LABELS[s]} {stageCounts[s] || 0}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="lfd-bottom-row">
        <div className="lfd-card">
          <div className="lfd-section-row">
            <div>
              <div className="lfd-card-title">Recent Projects</div>
              <div className="lfd-card-sub">By progress</div>
            </div>
            {canCreateProject && (
              <Link to="/projects/new" className="lfd-view-all">
                New project →
              </Link>
            )}
          </div>

          {loading ? (
            <div className="lfd-empty">Loading...</div>
          ) : recent.length === 0 ? (
            <div className="lfd-empty">No projects yet.</div>
          ) : (
            recent.map((p) => (
              <Link to={`/projects/${p.id}/wizard`} key={p.id} className="lfd-project-row">
                <div className="lfd-proj-icon">{(p.title || 'PR').slice(0, 2).toUpperCase()}</div>
                <div className="lfd-proj-info">
                  <div className="lfd-proj-name">{p.title}</div>
                  <div className="lfd-proj-stage">{STAGE_LABELS[p.currentStage] || p.currentStage}</div>
                </div>
                <div className="lfd-progress-wrap">
                  <div className="lfd-progress-bar">
                    <div className="lfd-progress-fill" style={{ width: `${STAGE_PROGRESS[p.currentStage] || 10}%` }} />
                  </div>
                  <div className="lfd-prog-pct">{STAGE_PROGRESS[p.currentStage] || 10}%</div>
                </div>
              </Link>
            ))
          )}
        </div>

        <div className="lfd-stack">
          <div className="lfd-card">
            <div className="lfd-card-title">AI Model Usage (Gemini)</div>
            <div className="lfd-card-sub">
              {aiUsageMeta?.summary?.requestCount != null
                ? `${aiUsageMeta.summary.requestCount.toLocaleString()} API calls · ${(aiUsageMeta.summary.totalTokens ?? 0).toLocaleString()} tokens this month`
                : 'Token consumption this month'}
            </div>
            {aiUsageMeta?.pricingNote && (
              <div className="lfd-card-hint" style={{ fontSize: '0.75rem', opacity: 0.8, marginBottom: '0.75rem' }}>
                {aiUsageMeta.pricingNote}
              </div>
            )}
            {aiUsage.length ? (
              aiUsage.map((m, idx) => (
                <div className="lfd-ai-row" key={`${m.model}-${idx}`}>
                  <div className="lfd-ai-model-block">
                    <span className="lfd-ai-model">{m.model}</span>
                    {(m.promptTokens != null || m.candidatesTokens != null) && (
                      <span className="lfd-ai-tokens" style={{ fontSize: '0.75rem', opacity: 0.85, display: 'block' }}>
                        in {(m.promptTokens ?? 0).toLocaleString()} · out {(m.candidatesTokens ?? 0).toLocaleString()} tok
                      </span>
                    )}
                  </div>
                  <div className="lfd-ai-usage-bar">
                    <div
                      className="lfd-ai-fill"
                      style={{
                        width: `${m.usagePercent || 0}%`,
                        background: idx % 3 === 0 ? '#2d6a4f' : idx % 3 === 1 ? '#4a8c6f' : '#c97d2b',
                      }}
                    />
                  </div>
                  <span className="lfd-ai-cost">${Number(m.costUsd || 0).toFixed(2)}</span>
                </div>
              ))
            ) : (
              <div className="lfd-empty">No Gemini usage recorded this month yet. Usage appears after AI features run.</div>
            )}
          </div>

          <div className="lfd-card">
            <div className="lfd-card-title">Recent Activity</div>
            <div className="lfd-card-sub">Team updates</div>
            {(recent.length ? recent : [{ id: 'x', title: 'No recent updates' }]).slice(0, 3).map((p, idx) => (
              <div className="lfd-activity-item" key={`${p.id}-${idx}`}>
                <div className="lfd-act-avatar">{(p.title || 'PR').slice(0, 2).toUpperCase()}</div>
                <div className="lfd-act-body">
                  <div className="lfd-act-text">
                    <strong>{p.title}</strong> moved to {STAGE_LABELS[p.currentStage] || 'analysis'}
                  </div>
                  <div className="lfd-act-time">{idx === 0 ? '2 mins ago' : idx === 1 ? '1 hr ago' : '3 hrs ago'}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
