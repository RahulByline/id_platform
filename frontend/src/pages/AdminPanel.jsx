import { Fragment, useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../api/client';

const ADMIN_TABS = ['users', 'roles', 'organizations', 'audit-logs'];
const PERMISSION_ITEMS = [
  { key: 'project.view', label: 'View Projects' },
  { key: 'project.create', label: 'Create Projects' },
  { key: 'project.edit', label: 'Edit Projects' },
  { key: 'project.delete', label: 'Delete Projects' },
];

function normalizePermissions(raw) {
  const base = {
    'project.view': true,
    'project.create': false,
    'project.edit': false,
    'project.delete': false,
  };
  if (!raw || typeof raw !== 'object') return base;
  const next = { ...base };
  for (const { key } of PERMISSION_ITEMS) {
    if (typeof raw[key] === 'boolean') next[key] = raw[key];
  }
  return next;
}

function OrgLogoThumb({ orgId, orgName, logoPath }) {
  const [url, setUrl] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl = null;

    async function run() {
      if (!orgId) return;
      setLoading(true);
      try {
        const resp = await api.get(`/admin/organizations/${orgId}/logo`, { responseType: 'blob' });
        if (!active) return;
        objectUrl = URL.createObjectURL(resp.data);
        setUrl(objectUrl);
      } catch {
        if (active) setUrl(null);
      } finally {
        if (active) setLoading(false);
      }
    }

    run();

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [orgId, logoPath]);

  if (loading) {
    return (
      <div className="w-12 h-12 rounded-md border border-cream flex items-center justify-center text-[10px] text-mist bg-paper">
        —
      </div>
    );
  }

  if (!url) {
    return (
      <div className="w-12 h-12 rounded-md border border-cream flex items-center justify-center text-[10px] text-mist bg-paper">
        —
      </div>
    );
  }

  return (
    <img
      alt={`${orgName} logo`}
      className="w-12 h-12 object-contain bg-white border border-cream rounded-md"
      src={url}
    />
  );
}

export default function AdminPanel() {
  const navigate = useNavigate();
  const { tab: tabParam } = useParams();
  const tab = ADMIN_TABS.includes(tabParam) ? tabParam : 'users';

  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [orgs, setOrgs] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [logsPage, setLogsPage] = useState(1);
  const [expandedLogIds, setExpandedLogIds] = useState([]);
  const logsPerPage = 15;

  const [roleForm, setRoleForm] = useState({ name: '', description: '' });
  const [roleFormError, setRoleFormError] = useState('');
  const [creatingRole, setCreatingRole] = useState(false);
  const [deletingRoleId, setDeletingRoleId] = useState(null);
  const [roleDeleteError, setRoleDeleteError] = useState('');
  const [togglingRoleId, setTogglingRoleId] = useState(null);
  const [roleAccessError, setRoleAccessError] = useState('');
  const [editingPermissionsRoleId, setEditingPermissionsRoleId] = useState(null);
  const [pendingPermissionsByRoleId, setPendingPermissionsByRoleId] = useState({});
  const [savingPermissionsRoleId, setSavingPermissionsRoleId] = useState(null);

  const [createUserForm, setCreateUserForm] = useState({
    fullName: '',
    email: '',
    password: '',
    roleId: '',
    isActive: true,
    organizationId: '',
  });
  const [createUserError, setCreateUserError] = useState('');
  const [creatingUser, setCreatingUser] = useState(false);
  const [showCreateUserPassword, setShowCreateUserPassword] = useState(false);

  const [pendingRoleByUserId, setPendingRoleByUserId] = useState({});
  const [assigningUserId, setAssigningUserId] = useState(null);
  const [assignRoleError, setAssignRoleError] = useState('');

  const [deletingUserId, setDeletingUserId] = useState(null);
  const [deleteUserError, setDeleteUserError] = useState('');

  const [organizationForm, setOrganizationForm] = useState({
    name: '',
    industry: '',
    websiteUrl: '',
    linkedinUrl: '',
    description: '',
  });
  const [organizationLogoFile, setOrganizationLogoFile] = useState(null);
  const [creatingOrganization, setCreatingOrganization] = useState(false);
  const [organizationFormError, setOrganizationFormError] = useState('');
  const [deletingOrganizationId, setDeletingOrganizationId] = useState(null);
  const [organizationDeleteError, setOrganizationDeleteError] = useState('');
  const [editingOrganizationId, setEditingOrganizationId] = useState(null);
  const [organizationLogoInputKey, setOrganizationLogoInputKey] = useState(0);

  const [pendingOrgByUserId, setPendingOrgByUserId] = useState({});
  const [updatingOrgByUserId, setUpdatingOrgByUserId] = useState(null);
  const [updateOrgError, setUpdateOrgError] = useState('');

  useEffect(() => {
    if (!tabParam) {
      navigate('/admin/users', { replace: true });
      return;
    }
    if (!ADMIN_TABS.includes(tabParam)) {
      navigate('/admin/users', { replace: true });
    }
  }, [navigate, tabParam]);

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

  const refreshUsers = async () => {
    const updated = await api.get('/admin/users').then((x) => x.data);
    setUsers(updated);
  };

  const refreshRoles = async () => {
    const updated = await api.get('/admin/roles').then((x) => x.data);
    setRoles(updated);
  };

  const refreshOrganizations = async () => {
    const updated = await api.get('/admin/organizations').then((x) => x.data);
    setOrgs(updated);
  };

  const handleCreateOrganization = async (e) => {
    e.preventDefault();
    setOrganizationFormError('');
    setCreatingOrganization(true);
    try {
      const payload = {
        name: organizationForm.name,
        industry: organizationForm.industry || null,
        websiteUrl: organizationForm.websiteUrl || null,
        linkedinUrl: organizationForm.linkedinUrl || null,
        description: organizationForm.description || null,
      };
      const created = await api.post('/admin/organizations', payload).then((x) => x.data);
      if (organizationLogoFile) {
        const fd = new FormData();
        fd.append('logo', organizationLogoFile);
        await api.post(`/admin/organizations/${created.id}/logo`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      }
      setOrganizationForm({
        name: '',
        industry: '',
        websiteUrl: '',
        linkedinUrl: '',
        description: '',
      });
      setOrganizationLogoFile(null);
      await refreshOrganizations();
    } catch (err) {
      setOrganizationFormError(err?.response?.data?.error || err?.message || 'Failed to create organization');
    } finally {
      setCreatingOrganization(false);
    }
  };

  const handleUpdateOrganization = async (e) => {
    e.preventDefault();
    if (!editingOrganizationId) return;

    setOrganizationFormError('');
    setCreatingOrganization(true);
    try {
      const payload = {
        name: organizationForm.name,
        industry: organizationForm.industry || null,
        websiteUrl: organizationForm.websiteUrl || null,
        linkedinUrl: organizationForm.linkedinUrl || null,
        description: organizationForm.description || null,
      };

      const updated = await api
        .put(`/admin/organizations/${editingOrganizationId}`, payload)
        .then((x) => x.data);

      if (organizationLogoFile) {
        const fd = new FormData();
        fd.append('logo', organizationLogoFile);
        await api.post(`/admin/organizations/${updated.id}/logo`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      }

      setEditingOrganizationId(null);
      setOrganizationLogoFile(null);
      setOrganizationLogoInputKey((k) => k + 1);
      setOrganizationForm({
        name: '',
        industry: '',
        websiteUrl: '',
        linkedinUrl: '',
        description: '',
      });
      await refreshOrganizations();
    } catch (err) {
      setOrganizationFormError(err?.response?.data?.error || err?.message || 'Failed to update organization');
    } finally {
      setCreatingOrganization(false);
    }
  };

  const handleStartEditOrganization = (org) => {
    setOrganizationDeleteError('');
    setOrganizationFormError('');
    setEditingOrganizationId(org.id);
    setOrganizationForm({
      name: org.name || '',
      industry: org.industry || '',
      websiteUrl: org.websiteUrl || '',
      linkedinUrl: org.linkedinUrl || '',
      description: org.description || '',
    });
    setOrganizationLogoFile(null);
    setOrganizationLogoInputKey((k) => k + 1);
  };

  const handleUpdateUserOrganization = async (userId) => {
    setUpdateOrgError('');
    setUpdatingOrgByUserId(userId);
    try {
      const user = users.find((x) => x.id === userId);
      const selected =
        pendingOrgByUserId[userId] ??
        (user?.organizationId != null
          ? String(user.organizationId)
          : user?.organization?.id != null
            ? String(user.organization.id)
            : '');
      const organizationId =
        selected === '' || selected === undefined || selected === null ? null : parseInt(selected, 10);

      await api.put(`/admin/users/${userId}/organization`, { organizationId });
      setPendingOrgByUserId((prev) => {
        const next = { ...prev };
        delete next[userId];
        return next;
      });
      await refreshUsers();
    } catch (err) {
      setUpdateOrgError(err?.response?.data?.error || err?.message || 'Failed to update user organization');
    } finally {
      setUpdatingOrgByUserId(null);
    }
  };

  const handleCreateRole = async (e) => {
    e.preventDefault();
    setRoleFormError('');
    setCreatingRole(true);
    try {
      const payload = {
        name: roleForm.name,
        description: roleForm.description || null,
      };
      const created = await api.post('/admin/roles', payload).then((x) => x.data);
      // Add to UI immediately and keep ordering user-friendly
      setRoles((prev) => [created, ...prev.filter((r) => r.id !== created.id)]);
      setRoleForm({ name: '', description: '' });
    } catch (err) {
      setRoleFormError(err?.response?.data?.error || 'Failed to create role');
    } finally {
      setCreatingRole(false);
    }
  };

  const handleToggleRoleAccess = async (roleId, isActive) => {
    setRoleAccessError('');
    setTogglingRoleId(roleId);
    try {
      await api.put(`/admin/roles/${roleId}/access`, { isActive: !isActive });
      await refreshRoles();
    } catch (err) {
      setRoleAccessError(err?.response?.data?.error || 'Failed to update role access');
    } finally {
      setTogglingRoleId(null);
    }
  };

  const openManageRoleAccess = (role) => {
    const normalized = normalizePermissions(role?.permissions);
    setPendingPermissionsByRoleId((prev) => ({
      ...prev,
      [role.id]: normalized,
    }));
    setEditingPermissionsRoleId(role.id);
    setRoleAccessError('');
  };

  const closeManageRoleAccess = () => {
    setEditingPermissionsRoleId(null);
  };

  const toggleRolePermission = (roleId, permissionKey) => {
    setPendingPermissionsByRoleId((prev) => {
      const current = normalizePermissions(prev[roleId]);
      const next = {
        ...current,
        [permissionKey]: !current[permissionKey],
      };
      if (permissionKey !== 'project.view' && next[permissionKey]) {
        next['project.view'] = true;
      }
      if (
        permissionKey === 'project.view' &&
        !next['project.view'] &&
        (next['project.create'] || next['project.edit'] || next['project.delete'])
      ) {
        next['project.view'] = true;
      }
      return { ...prev, [roleId]: next };
    });
  };

  const handleSaveRolePermissions = async (roleId) => {
    setRoleAccessError('');
    setSavingPermissionsRoleId(roleId);
    try {
      const draft = normalizePermissions(pendingPermissionsByRoleId[roleId]);
      await api.put(`/admin/roles/${roleId}/permissions`, { permissions: draft });
      await refreshRoles();
      setEditingPermissionsRoleId(null);
    } catch (err) {
      setRoleAccessError(err?.response?.data?.error || 'Failed to save role permissions');
    } finally {
      setSavingPermissionsRoleId(null);
    }
  };

  const handleAssignRole = async (userId) => {
    setAssignRoleError('');
    setAssigningUserId(userId);
    try {
      const user = users.find((x) => x.id === userId);
      const selectedRoleId =
        pendingRoleByUserId[userId] ??
        (user?.roleId != null ? String(user.roleId) : user?.role?.id != null ? String(user.role.id) : '');
      if (!selectedRoleId) throw new Error('Select a role');
      await api.put(`/admin/users/${userId}/role`, { roleId: parseInt(selectedRoleId, 10) });
      setPendingRoleByUserId((prev) => {
        const next = { ...prev };
        delete next[userId];
        return next;
      });
      await refreshUsers();
    } catch (err) {
      setAssignRoleError(err?.response?.data?.error || 'Failed to update user role');
    } finally {
      setAssigningUserId(null);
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
              onClick={() => navigate(`/admin/${t}`)}
              className={`px-5 py-2.5 font-medium text-sm border-b-2 transition ${
                tab === t ? 'text-sage border-sage' : 'text-mist border-transparent hover:text-ink'
              }`}
            >
              {t.replace('-', ' ')}
            </button>
          ))}
        </div>
        {tab === 'users' && (
          <div className="flex-1 min-h-0 flex flex-col">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setCreateUserError('');
                setCreatingUser(true);
                try {
                  if (!createUserForm.roleId) throw new Error('Select a role');
                  const payload = {
                    fullName: createUserForm.fullName,
                    email: createUserForm.email,
                    password: createUserForm.password,
                    roleId: parseInt(createUserForm.roleId, 10),
                    organizationId: createUserForm.organizationId
                      ? parseInt(createUserForm.organizationId, 10)
                      : null,
                    isActive: createUserForm.isActive,
                  };
                  await api.post('/admin/users', payload);
                  setCreateUserForm({
                    fullName: '',
                    email: '',
                    password: '',
                    roleId: createUserForm.roleId,
                    isActive: true,
                    organizationId: '',
                  });
                  // Re-fetch users so table reflects the new account
                  await refreshUsers();
                } catch (err) {
                  setCreateUserError(err?.response?.data?.error || err?.message || 'Failed to create user');
                } finally {
                  setCreatingUser(false);
                }
              }}
              className="bg-white border border-cream rounded-lg p-4 mb-4"
            >
              <div className="flex items-end gap-4 flex-wrap">
                <div className="flex-1 min-w-[180px]">
                  <label className="block text-xs font-mono uppercase text-mist mb-1">Full Name</label>
                  <input
                    value={createUserForm.fullName}
                    onChange={(e) => setCreateUserForm((p) => ({ ...p, fullName: e.target.value }))}
                    className="w-full border border-cream rounded-md px-3 py-2 text-sm bg-paper"
                    placeholder="e.g. John Doe"
                    required
                  />
                </div>
                <div className="flex-1 min-w-[200px]">
                  <label className="block text-xs font-mono uppercase text-mist mb-1">Email</label>
                  <input
                    value={createUserForm.email}
                    onChange={(e) => setCreateUserForm((p) => ({ ...p, email: e.target.value }))}
                    className="w-full border border-cream rounded-md px-3 py-2 text-sm bg-paper"
                    placeholder="name@example.com"
                    type="email"
                    required
                  />
                </div>
                <div className="flex-1 min-w-[190px]">
                  <label className="block text-xs font-mono uppercase text-mist mb-1">Password</label>
                  <div className="relative">
                    <input
                      value={createUserForm.password}
                      onChange={(e) => setCreateUserForm((p) => ({ ...p, password: e.target.value }))}
                      className="w-full border border-cream rounded-md px-3 py-2 text-sm bg-paper pr-10"
                      placeholder="Min 8 characters"
                      type={showCreateUserPassword ? 'text' : 'password'}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowCreateUserPassword((v) => !v)}
                      className="absolute inset-y-0 right-2 flex items-center justify-center text-mist hover:text-ink"
                      aria-label={showCreateUserPassword ? 'Hide password' : 'Show password'}
                    >
                      {showCreateUserPassword ? (
                        // Eye-off icon
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path
                            d="M3 3L21 21"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                          />
                          <path
                            d="M10.58 10.58C10.4 10.93 10.3 11.33 10.3 11.75C10.3 13.27 11.53 14.5 13.05 14.5C13.47 14.5 13.87 14.4 14.22 14.22"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                          />
                          <path
                            d="M9.88 5.08C10.78 4.85 11.7 4.75 12.6 4.75C18.2 4.75 21 12 21 12C20.5 13.2 19.9 14.2 19.2 15.1"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                          />
                          <path
                            d="M6.1 6.1C4.2 7.4 3 10 3 12C3 12 5.8 19.25 11.4 19.25C12.3 19.25 13.2 19.14 14.1 18.92"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                          />
                        </svg>
                      ) : (
                        // Eye icon
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path
                            d="M2 12C2 12 5.5 5 12 5C18.5 5 22 12 22 12C22 12 18.5 19 12 19C5.5 19 2 12 2 12Z"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M12 15C13.6569 15 15 13.6569 15 12C15 10.3431 13.6569 9 12 9C10.3431 9 9 10.3431 9 12C9 13.6569 10.3431 15 12 15Z"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>
                <div className="min-w-[210px]">
                  <label className="block text-xs font-mono uppercase text-mist mb-1">Role</label>
                  <select
                    value={createUserForm.roleId}
                    onChange={(e) => setCreateUserForm((p) => ({ ...p, roleId: e.target.value }))}
                    className="border border-cream rounded-md px-3 py-2 text-sm bg-paper w-full"
                    required
                  >
                    <option value="" disabled>
                      Select role
                    </option>
                    {roles
                      .filter((r) => r.isActive)
                      .map((r) => (
                      <option key={r.id} value={String(r.id)}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="min-w-[250px]">
                  <label className="block text-xs font-mono uppercase text-mist mb-1">Organization (optional)</label>
                  <select
                    value={createUserForm.organizationId}
                    onChange={(e) => setCreateUserForm((p) => ({ ...p, organizationId: e.target.value }))}
                    className="border border-cream rounded-md px-3 py-2 text-sm bg-paper w-full"
                  >
                    <option value="">No organization</option>
                    {orgs.map((o) => (
                      <option key={o.id} value={String(o.id)}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="min-w-[160px]">
                  <label className="flex items-center gap-2 text-sm text-mist">
                    <input
                      type="checkbox"
                      checked={createUserForm.isActive}
                      onChange={(e) => setCreateUserForm((p) => ({ ...p, isActive: e.target.checked }))}
                    />
                    Active
                  </label>
                </div>
                <div className="min-w-[160px]">
                  <button
                    type="submit"
                    disabled={creatingUser}
                    className="px-4 py-2.5 text-sm font-medium bg-sage text-white rounded-md hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed w-full"
                  >
                    {creatingUser ? 'Creating...' : 'Create User'}
                  </button>
                </div>
              </div>
              {createUserError && <div className="mt-2 text-xs text-rust">{createUserError}</div>}
            </form>

            <div className="overflow-x-auto flex-1 min-h-0">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-cream">
                  <th className="text-left py-3 px-4 font-mono text-xs uppercase text-mist">Name</th>
                  <th className="text-left py-3 px-4 font-mono text-xs uppercase text-mist">Email</th>
                  <th className="text-left py-3 px-4 font-mono text-xs uppercase text-mist">Role</th>
                  <th className="text-left py-3 px-4 font-mono text-xs uppercase text-mist">Active</th>
                  <th className="text-left py-3 px-4 font-mono text-xs uppercase text-mist">Assign Access</th>
                  <th className="text-left py-3 px-4 font-mono text-xs uppercase text-mist">Organization</th>
                  <th className="text-left py-3 px-4 font-mono text-xs uppercase text-mist">Delete</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-cream hover:bg-sage/5">
                    <td className="py-3 px-4">{u.fullName}</td>
                    <td className="py-3 px-4">{u.email}</td>
                    <td className="py-3 px-4">{u.role?.name}</td>
                    <td className="py-3 px-4">{u.isActive ? 'Yes' : 'No'}</td>
                    <td className="py-3 px-4">
                      {roles.length ? (
                        <div className="flex items-center gap-2">
                          <select
                            value={
                              pendingRoleByUserId[u.id] ??
                              (u.roleId != null ? String(u.roleId) : u.role?.id != null ? String(u.role.id) : '')
                            }
                            onChange={(ev) =>
                              setPendingRoleByUserId((prev) => ({
                                ...prev,
                                [u.id]: ev.target.value,
                              }))
                            }
                            className="border border-cream rounded-md px-2 py-1 text-xs bg-paper"
                          >
                            {roles
                              .filter((r) => r.isActive)
                              .map((r) => (
                              <option key={r.id} value={String(r.id)}>
                                {r.name}
                              </option>
                            ))}
                          </select>
                          <button
                            onClick={() => handleAssignRole(u.id)}
                            disabled={assigningUserId === u.id}
                            className="px-2.5 py-1.5 text-xs border border-cream rounded-md hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            {assigningUserId === u.id ? 'Saving...' : 'Update'}
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-mist">No roles</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <select
                          value={
                            pendingOrgByUserId[u.id] ??
                            (u.organizationId != null ? String(u.organizationId) : u.organization?.id != null ? String(u.organization.id) : '')
                          }
                          onChange={(ev) =>
                            setPendingOrgByUserId((prev) => ({
                              ...prev,
                              [u.id]: ev.target.value,
                            }))
                          }
                          className="border border-cream rounded-md px-2 py-1 text-xs bg-paper"
                        >
                          <option value="">No organization</option>
                          {orgs.map((o) => (
                            <option key={o.id} value={String(o.id)}>
                              {o.name}
                            </option>
                          ))}
                        </select>
                        <button
                          onClick={() => handleUpdateUserOrganization(u.id)}
                          disabled={updatingOrgByUserId === u.id}
                          className="px-2.5 py-1.5 text-xs border border-cream rounded-md hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {updatingOrgByUserId === u.id ? 'Saving...' : 'Update'}
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        onClick={async () => {
                          const ok = window.confirm(`Deactivate user "${u.fullName}"?`);
                          if (!ok) return;
                          setDeleteUserError('');
                          setDeletingUserId(u.id);
                          try {
                            await api.delete(`/admin/users/${u.id}`);
                            await refreshUsers();
                          } catch (err) {
                            setDeleteUserError(
                              err?.response?.data?.error || err?.message || 'Failed to deactivate user'
                            );
                          } finally {
                            setDeletingUserId(null);
                          }
                        }}
                        disabled={deletingUserId === u.id}
                        className="px-3 py-1.5 text-xs border border-cream rounded-md hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {deletingUserId === u.id ? 'Deactivating...' : 'Deactivate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {assignRoleError && <div className="mt-3 text-xs text-rust">{assignRoleError}</div>}
            {deleteUserError && <div className="mt-3 text-xs text-rust">{deleteUserError}</div>}
            </div>
          </div>
        )}
        {tab === 'roles' && (
          <div className="flex-1 min-h-0 flex flex-col">
            <form onSubmit={handleCreateRole} className="bg-white border border-cream rounded-lg p-4 mb-4">
              <div className="flex items-start gap-4 flex-wrap">
                <div className="flex-1 min-w-[240px]">
                  <label className="block text-xs font-mono uppercase text-mist mb-1">Role Name</label>
                  <input
                    value={roleForm.name}
                    onChange={(e) => setRoleForm((prev) => ({ ...prev, name: e.target.value }))}
                    className="w-full border border-cream rounded-md px-3 py-2 text-sm bg-paper"
                    placeholder="e.g. project_manager"
                    required
                  />
                </div>
                <div className="flex-1 min-w-[260px]">
                  <label className="block text-xs font-mono uppercase text-mist mb-1">Description (optional)</label>
                  <input
                    value={roleForm.description}
                    onChange={(e) => setRoleForm((prev) => ({ ...prev, description: e.target.value }))}
                    className="w-full border border-cream rounded-md px-3 py-2 text-sm bg-paper"
                    placeholder="Short role explanation"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={creatingRole}
                    className="px-4 py-2.5 text-sm font-medium bg-sage text-white rounded-md hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {creatingRole ? 'Creating...' : 'Create Role'}
                  </button>
                </div>
              </div>
              {roleFormError && <div className="mt-2 text-xs text-rust">{roleFormError}</div>}
            </form>

            <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-2">
              {roles.map((r) => (
                <div key={r.id} className="flex items-start gap-4 p-4 bg-white border border-cream rounded-lg">
                  <div className="min-w-[160px]">
                    <span className="font-semibold">{r.name}</span>
                    <div className="text-[10px] text-mist mt-1 font-mono">ID: {r.id}</div>
                  </div>
                  <span className="text-mist text-sm flex-1">{r.description || '—'}</span>
                  <span
                    className={`px-2 py-1 text-[10px] rounded-full border ${
                      r.isActive
                        ? 'text-sage border-sage/40 bg-sage/10'
                        : 'text-rust border-rust/40 bg-rust/10'
                    }`}
                  >
                    {r.isActive ? 'Enabled' : 'Disabled'}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleToggleRoleAccess(r.id, r.isActive)}
                    disabled={togglingRoleId === r.id}
                    className="px-3 py-1.5 text-xs border border-cream rounded-md hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {togglingRoleId === r.id ? 'Saving...' : r.isActive ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openManageRoleAccess(r)}
                    className="px-3 py-1.5 text-xs border border-cream rounded-md hover:bg-white"
                  >
                    Manage Access
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = window.confirm(`Delete role "${r.name}"?`);
                      if (!ok) return;
                      setRoleDeleteError('');
                      setDeletingRoleId(r.id);
                      try {
                        await api.delete(`/admin/roles/${r.id}`);
                        await refreshRoles();
                        await refreshUsers();
                      } catch (err) {
                        setRoleDeleteError(
                          err?.response?.data?.error || err?.message || 'Failed to delete role'
                        );
                      } finally {
                        setDeletingRoleId(null);
                      }
                    }}
                    disabled={deletingRoleId === r.id}
                    className="px-3 py-1.5 text-xs border border-cream rounded-md hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {deletingRoleId === r.id ? 'Deleting...' : 'Delete'}
                  </button>
                  {editingPermissionsRoleId === r.id && (
                    <div className="w-full mt-3 p-3 rounded-md border border-cream bg-paper">
                      <div className="text-xs font-mono uppercase text-mist mb-2">Role Permissions</div>
                      <div className="grid grid-cols-2 gap-2">
                        {PERMISSION_ITEMS.map((item) => {
                          const current = normalizePermissions(pendingPermissionsByRoleId[r.id]);
                          return (
                            <label key={item.key} className="flex items-center gap-2 text-xs text-ink">
                              <input
                                type="checkbox"
                                checked={current[item.key]}
                                onChange={() => toggleRolePermission(r.id, item.key)}
                              />
                              <span>{item.label}</span>
                            </label>
                          );
                        })}
                      </div>
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSaveRolePermissions(r.id)}
                          disabled={savingPermissionsRoleId === r.id}
                          className="px-3 py-1.5 text-xs bg-sage text-white rounded-md disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {savingPermissionsRoleId === r.id ? 'Saving...' : 'Save Access'}
                        </button>
                        <button
                          type="button"
                          onClick={closeManageRoleAccess}
                          className="px-3 py-1.5 text-xs border border-cream rounded-md hover:bg-white"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
              {!roles.length && <div className="text-sm text-mist">No roles found.</div>}
            </div>
            {roleDeleteError && <div className="mt-3 text-xs text-rust">{roleDeleteError}</div>}
            {roleAccessError && <div className="mt-3 text-xs text-rust">{roleAccessError}</div>}
          </div>
        )}
        {tab === 'organizations' && (
          <div className="flex-1 min-h-0 flex flex-col">
            <form
              onSubmit={editingOrganizationId ? handleUpdateOrganization : handleCreateOrganization}
              className="bg-white border border-cream rounded-lg p-4 mb-4 shrink-0"
            >
              <div className="flex items-start gap-4 flex-wrap">
                <div className="flex-1 min-w-[220px]">
                  <label className="block text-xs font-mono uppercase text-mist mb-1">Organization Name</label>
                  <input
                    value={organizationForm.name}
                    onChange={(e) => setOrganizationForm((p) => ({ ...p, name: e.target.value }))}
                    className="w-full border border-cream rounded-md px-3 py-2 text-sm bg-paper"
                    placeholder="e.g. Education Technology"
                    required
                  />
                </div>
                <div className="flex-1 min-w-[200px]">
                  <label className="block text-xs font-mono uppercase text-mist mb-1">Industry (optional)</label>
                  <input
                    value={organizationForm.industry}
                    onChange={(e) => setOrganizationForm((p) => ({ ...p, industry: e.target.value }))}
                    className="w-full border border-cream rounded-md px-3 py-2 text-sm bg-paper"
                    placeholder="e.g. Education"
                  />
                </div>
                <div className="flex-1 min-w-[240px]">
                  <label className="block text-xs font-mono uppercase text-mist mb-1">Website URL (optional)</label>
                  <input
                    value={organizationForm.websiteUrl}
                    onChange={(e) => setOrganizationForm((p) => ({ ...p, websiteUrl: e.target.value }))}
                    className="w-full border border-cream rounded-md px-3 py-2 text-sm bg-paper"
                    placeholder="https://example.com"
                  />
                </div>
                <div className="flex-1 min-w-[240px]">
                  <label className="block text-xs font-mono uppercase text-mist mb-1">LinkedIn URL (optional)</label>
                  <input
                    value={organizationForm.linkedinUrl}
                    onChange={(e) => setOrganizationForm((p) => ({ ...p, linkedinUrl: e.target.value }))}
                    className="w-full border border-cream rounded-md px-3 py-2 text-sm bg-paper"
                    placeholder="https://linkedin.com/company/..."
                  />
                </div>
                <div className="flex items-end min-w-[160px]">
                  <button
                    type="submit"
                    disabled={creatingOrganization}
                    className="px-4 py-2.5 text-sm font-medium bg-sage text-white rounded-md hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {creatingOrganization ? (editingOrganizationId ? 'Updating...' : 'Creating...') : editingOrganizationId ? 'Update Organization' : 'Create Organization'}
                  </button>
                </div>
              </div>
              <div className="mt-3">
                <label className="block text-xs font-mono uppercase text-mist mb-1">Description (optional)</label>
                <input
                  value={organizationForm.description}
                  onChange={(e) => setOrganizationForm((p) => ({ ...p, description: e.target.value }))}
                  className="w-full border border-cream rounded-md px-3 py-2 text-sm bg-paper"
                  placeholder="Short description"
                />
              </div>
              <div className="mt-3">
                <label className="block text-xs font-mono uppercase text-mist mb-1">Logo (optional)</label>
                <input
                  key={organizationLogoInputKey}
                  type="file"
                  accept="image/*"
                  onChange={(e) => setOrganizationLogoFile(e.target.files?.[0] || null)}
                  className="w-full text-sm"
                />
              </div>
              {organizationFormError && (
                <div className="mt-2 text-xs text-rust">{organizationFormError}</div>
              )}
              {editingOrganizationId && (
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingOrganizationId(null);
                      setOrganizationFormError('');
                      setOrganizationLogoFile(null);
                      setOrganizationLogoInputKey((k) => k + 1);
                      setOrganizationForm({
                        name: '',
                        industry: '',
                        websiteUrl: '',
                        linkedinUrl: '',
                        description: '',
                      });
                    }}
                    className="px-4 py-2 text-sm border border-cream rounded-md hover:bg-white"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </form>

            <div className="flex-1 min-h-0 overflow-auto border border-cream rounded-lg bg-white">
              <table className="w-full border-collapse text-sm min-w-[980px]">
                <thead className="sticky top-0 bg-paper z-10">
                  <tr className="border-b border-cream">
                    <th className="text-left py-3 px-3 font-mono text-xs uppercase text-mist">Logo</th>
                    <th className="text-left py-3 px-3 font-mono text-xs uppercase text-mist">Organization</th>
                    <th className="text-left py-3 px-3 font-mono text-xs uppercase text-mist">Industry</th>
                    <th className="text-left py-3 px-3 font-mono text-xs uppercase text-mist">Website</th>
                    <th className="text-left py-3 px-3 font-mono text-xs uppercase text-mist">LinkedIn</th>
                    <th className="text-left py-3 px-3 font-mono text-xs uppercase text-mist">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {orgs.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 px-4 text-center text-mist">
                        No organizations found.
                      </td>
                    </tr>
                  )}
                  {orgs.map((o) => (
                    <tr key={o.id} className="border-b border-cream/80 hover:bg-sage/5 align-top bg-white">
                      <td className="py-4 px-3">
                        {o.logoPath ? (
                          <OrgLogoThumb orgId={o.id} orgName={o.name} logoPath={o.logoPath} />
                        ) : (
                          <div className="w-12 h-12 rounded-md border border-cream flex items-center justify-center text-[10px] text-mist bg-paper">
                            —
                          </div>
                        )}
                      </td>
                      <td className="py-4 px-3">
                        <div className="font-semibold text-ink">{o.name}</div>
                        <div className="text-xs text-mist mt-1">{o.description || '—'}</div>
                      </td>
                      <td className="py-4 px-3 text-mist text-xs">{o.industry || '—'}</td>
                      <td className="py-4 px-3 text-mist text-xs break-all">{o.websiteUrl || '—'}</td>
                      <td className="py-4 px-3 text-mist text-xs break-all">{o.linkedinUrl || '—'}</td>
                      <td className="py-4 px-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleStartEditOrganization(o)}
                            className="px-3 py-1.5 text-xs border border-cream rounded-md hover:bg-white"
                            disabled={deletingOrganizationId === o.id}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = window.confirm(`Delete organization "${o.name}"?`);
                              if (!ok) return;
                              setOrganizationDeleteError('');
                              setDeletingOrganizationId(o.id);
                              try {
                                await api.delete(`/admin/organizations/${o.id}`);
                                await refreshOrganizations();
                                await refreshUsers();
                              } catch (err) {
                                setOrganizationDeleteError(
                                  err?.response?.data?.error || err?.message || 'Failed to delete organization'
                                );
                              } finally {
                                setDeletingOrganizationId(null);
                              }
                            }}
                            disabled={deletingOrganizationId === o.id}
                            className="px-3 py-1.5 text-xs border border-cream rounded-md hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            {deletingOrganizationId === o.id ? 'Deleting...' : 'Delete'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {organizationDeleteError && <div className="mt-3 text-xs text-rust">{organizationDeleteError}</div>}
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
