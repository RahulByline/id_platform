import { Fragment, useState, useEffect } from 'react';
import api from '../api/client';

export default function AdminPanel() {
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [orgs, setOrgs] = useState([]);
  const [logs, setLogs] = useState([]);
  const [tab, setTab] = useState('users');
  const [loading, setLoading] = useState(true);
  const [logsPage, setLogsPage] = useState(1);
  const [expandedLogIds, setExpandedLogIds] = useState([]);
  const logsPerPage = 15;

  useEffect(() => {
    const load = async () => {
      try {
        const [u, r, o, l] = await Promise.all([
          api.get('/admin/users').then((x) => x.data),
          api.get('/admin/roles').then((x) => x.data),
          api.get('/admin/organizations').then((x) => x.data),
          api.get('/admin/audit-logs').then((x) => x.data),
        ]);
        setUsers(u);
        setRoles(r);
        setOrgs(o);
        setLogs(l);
      } catch {
        setUsers([]);
        setRoles([]);
        setOrgs([]);
        setLogs([]);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  useEffect(() => {
    if (tab !== 'audit-logs') return;
    setLogsPage(1);
    setExpandedLogIds([]);
  }, [tab]);

  if (loading) return <div className="p-12">Loading...</div>;

  const totalLogPages = Math.max(1, Math.ceil(logs.length / logsPerPage));
  const safeLogsPage = Math.min(logsPage, totalLogPages);
  const startIdx = (safeLogsPage - 1) * logsPerPage;
  const pagedLogs = logs.slice(startIdx, startIdx + logsPerPage);
  const visibleLogPages = Array.from({ length: totalLogPages }, (_, i) => i + 1).slice(
    Math.max(0, safeLogsPage - 3),
    Math.min(totalLogPages, safeLogsPage + 2)
  );

  const toggleLogExpanded = (logId) => {
    setExpandedLogIds((prev) =>
      prev.includes(logId) ? prev.filter((id) => id !== logId) : [...prev, logId]
    );
  };

  const formatLogDetails = (raw) => {
    if (!raw) return '—';
    if (typeof raw !== 'string') return JSON.stringify(raw, null, 2);
    try {
      return JSON.stringify(JSON.parse(raw), null, 2);
    } catch {
      return raw;
    }
  };

  return (
    <div className="min-h-[calc(100vh-56px)] flex flex-col">
      <div className="px-12 py-10 border-b border-cream bg-white shrink-0">
        <h1 className="font-serif text-4xl text-ink">Admin Panel</h1>
        <p className="text-mist text-sm mt-2">Manage users, roles, organizations, and view audit logs.</p>
      </div>
      <div className="p-12 flex-1 min-h-0 flex flex-col">
        <div className="flex gap-0 border-b border-cream mb-6">
          {['users', 'roles', 'organizations', 'audit-logs'].map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-5 py-2.5 font-medium text-sm border-b-2 transition ${
                tab === t ? 'text-sage border-sage' : 'text-mist border-transparent hover:text-ink'
              }`}
            >
              {t.replace('-', ' ')}
            </button>
          ))}
        </div>
        {tab === 'users' && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-cream">
                  <th className="text-left py-3 px-4 font-mono text-xs uppercase text-mist">Name</th>
                  <th className="text-left py-3 px-4 font-mono text-xs uppercase text-mist">Email</th>
                  <th className="text-left py-3 px-4 font-mono text-xs uppercase text-mist">Role</th>
                  <th className="text-left py-3 px-4 font-mono text-xs uppercase text-mist">Active</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-cream hover:bg-sage/5">
                    <td className="py-3 px-4">{u.fullName}</td>
                    <td className="py-3 px-4">{u.email}</td>
                    <td className="py-3 px-4">{u.role?.name}</td>
                    <td className="py-3 px-4">{u.isActive ? 'Yes' : 'No'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {tab === 'roles' && (
          <div className="space-y-2">
            {roles.map((r) => (
              <div key={r.id} className="flex items-center gap-4 p-4 bg-white border border-cream rounded-lg">
                <span className="font-semibold">{r.name}</span>
                <span className="text-mist text-sm">{r.description}</span>
              </div>
            ))}
          </div>
        )}
        {tab === 'organizations' && (
          <div className="space-y-2">
            {orgs.map((o) => (
              <div key={o.id} className="p-4 bg-white border border-cream rounded-lg">
                <span className="font-semibold">{o.name}</span>
                <span className="text-mist text-sm block">{o.industry}</span>
              </div>
            ))}
          </div>
        )}
        {tab === 'audit-logs' && (
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="flex-1 min-h-0 overflow-auto border border-cream rounded-lg bg-white">
              <table className="w-full border-collapse text-sm min-w-[1100px]">
                <thead className="sticky top-0 bg-paper z-10">
                  <tr className="border-b border-cream">
                    <th className="text-left py-3 px-3 font-mono text-xs uppercase text-mist">Date & Time</th>
                    <th className="text-left py-3 px-3 font-mono text-xs uppercase text-mist">User</th>
                    <th className="text-left py-3 px-3 font-mono text-xs uppercase text-mist">Action</th>
                    <th className="text-left py-3 px-3 font-mono text-xs uppercase text-mist">Entity</th>
                    <th className="text-left py-3 px-3 font-mono text-xs uppercase text-mist">Project</th>
                    <th className="text-left py-3 px-3 font-mono text-xs uppercase text-mist">IP Address</th>
                    <th className="text-left py-3 px-3 font-mono text-xs uppercase text-mist">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedLogs.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 px-4 text-center text-mist">
                        No audit logs found.
                      </td>
                    </tr>
                  )}
                  {pagedLogs.map((l) => {
                    const isExpanded = expandedLogIds.includes(l.id);
                    return (
                      <Fragment key={l.id}>
                        <tr key={l.id} className="border-b border-cream/80 hover:bg-sage/5 align-top">
                          <td className="py-3 px-3 whitespace-nowrap text-xs font-mono text-mist">
                            {new Date(l.createdAt).toLocaleString()}
                          </td>
                          <td className="py-3 px-3">
                            <p className="font-medium text-ink">{l.user?.fullName || '—'}</p>
                            <p className="text-xs text-mist">{l.user?.email || '—'}</p>
                          </td>
                          <td className="py-3 px-3">
                            <span className="inline-block rounded-full bg-sage/10 text-sage px-2 py-0.5 text-xs font-semibold">
                              {l.actionType || '—'}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <p>{l.entityType || '—'}</p>
                            <p className="text-xs text-mist">ID: {l.entityId ?? '—'}</p>
                          </td>
                          <td className="py-3 px-3">{l.projectId ?? '—'}</td>
                          <td className="py-3 px-3">{l.ipAddress || '—'}</td>
                          <td className="py-3 px-3">
                            <button
                              onClick={() => toggleLogExpanded(l.id)}
                              className="text-xs border border-cream rounded-md px-2 py-1 hover:bg-paper"
                            >
                              {isExpanded ? 'Hide' : 'View'}
                            </button>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr className="border-b border-cream">
                            <td colSpan={7} className="px-3 pb-3">
                              <div className="bg-paper border border-cream rounded-md p-3">
                                <p className="font-mono text-[11px] uppercase text-mist mb-2">Action Details</p>
                                <pre className="text-xs text-ink whitespace-pre-wrap break-words font-mono">
                                  {formatLogDetails(l.actionDetailsJson)}
                                </pre>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-cream pt-3">
              <p className="text-xs text-mist">
                Showing {logs.length === 0 ? 0 : startIdx + 1}-{Math.min(startIdx + logsPerPage, logs.length)} of{' '}
                {logs.length}
              </p>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setLogsPage((p) => Math.max(1, p - 1))}
                  disabled={safeLogsPage === 1}
                  className="px-3 py-1.5 text-xs border border-cream rounded-md disabled:opacity-40 disabled:cursor-not-allowed hover:bg-white"
                >
                  Prev
                </button>
                {visibleLogPages.map((pageNum) => (
                  <button
                    key={pageNum}
                    onClick={() => setLogsPage(pageNum)}
                    className={`px-2.5 py-1.5 text-xs rounded-md border ${
                      pageNum === safeLogsPage
                        ? 'bg-sage text-white border-sage'
                        : 'border-cream hover:bg-white text-ink'
                    }`}
                  >
                    {pageNum}
                  </button>
                ))}
                <button
                  onClick={() => setLogsPage((p) => Math.min(totalLogPages, p + 1))}
                  disabled={safeLogsPage === totalLogPages}
                  className="px-3 py-1.5 text-xs border border-cream rounded-md disabled:opacity-40 disabled:cursor-not-allowed hover:bg-white"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
