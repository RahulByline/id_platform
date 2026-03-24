const DEFAULT_ROLE_PERMISSIONS = {
  'project.view': true,
  'project.create': false,
  'project.edit': false,
  'project.delete': false,
};

export function getRolePermissions(user) {
  const roleName = String(user?.role?.name || '').toLowerCase();
  if (roleName === 'admin') {
    return {
      'project.view': true,
      'project.create': true,
      'project.edit': true,
      'project.delete': true,
    };
  }
  const incoming = user?.role?.permissions;
  if (!incoming || typeof incoming !== 'object') return { ...DEFAULT_ROLE_PERMISSIONS };

  const normalized = { ...DEFAULT_ROLE_PERMISSIONS };
  Object.keys(DEFAULT_ROLE_PERMISSIONS).forEach((key) => {
    if (typeof incoming[key] === 'boolean') {
      normalized[key] = incoming[key];
    }
  });
  return normalized;
}

export function canAccess(user, permissionKey) {
  const permissions = getRolePermissions(user);
  return permissions[permissionKey] === true;
}
