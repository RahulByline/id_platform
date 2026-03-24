export const PERMISSIONS = {
  PROJECT_VIEW: 'project.view',
  PROJECT_CREATE: 'project.create',
  PROJECT_EDIT: 'project.edit',
  PROJECT_DELETE: 'project.delete',
};

const ALL_PROJECT_PERMISSIONS = [
  PERMISSIONS.PROJECT_VIEW,
  PERMISSIONS.PROJECT_CREATE,
  PERMISSIONS.PROJECT_EDIT,
  PERMISSIONS.PROJECT_DELETE,
];

export function getDefaultRolePermissions(roleName) {
  const normalized = String(roleName || '').toLowerCase();
  if (normalized === 'admin') {
    return ALL_PROJECT_PERMISSIONS.reduce((acc, key) => ({ ...acc, [key]: true }), {});
  }
  return {
    [PERMISSIONS.PROJECT_VIEW]: true,
    [PERMISSIONS.PROJECT_CREATE]: false,
    [PERMISSIONS.PROJECT_EDIT]: false,
    [PERMISSIONS.PROJECT_DELETE]: false,
  };
}

export function parseRolePermissions(role) {
  const fallback = getDefaultRolePermissions(role?.name);
  const raw = role?.permissionsJson;
  if (!raw) return fallback;

  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed || typeof parsed !== 'object') return fallback;
    const merged = { ...fallback };
    for (const key of Object.keys(fallback)) {
      if (typeof parsed[key] === 'boolean') {
        merged[key] = parsed[key];
      }
    }
    return merged;
  } catch {
    return fallback;
  }
}

export function serializeRolePermissions(input = {}, roleName) {
  const fallback = getDefaultRolePermissions(roleName);
  const normalized = { ...fallback };
  for (const key of Object.keys(fallback)) {
    if (typeof input[key] === 'boolean') {
      normalized[key] = input[key];
    }
  }
  return JSON.stringify(normalized);
}

export function hasPermission(user, permissionKey) {
  if (!user?.role) return false;
  if (String(user.role.name || '').toLowerCase() === 'admin') return true;
  const permissions = parseRolePermissions(user.role);
  return permissions[permissionKey] === true;
}
