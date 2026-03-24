import { execute } from '../lib/db.js';
import { logger } from '../utils/logger.js';

export const auditLog = (actionType, entityType = null) => {
  return async (req, res, next) => {
    const originalJson = res.json.bind(res);
    res.json = function (body) {
      if (req.user && res.statusCode < 400) {
        const projectId = req.params?.id ? parseInt(req.params.id, 10) : null;
        const screenId = req.params?.screenId ? parseInt(req.params.screenId, 10) : null;
        const resolvedEntityType = entityType || (req.params?.screenId ? 'storyboard_screen' : null);
        execute(
          `INSERT INTO AuditLog (user_id, project_id, action_type, entity_type, entity_id, action_details_json, ip_address)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            req.user.id,
            Number.isFinite(projectId) ? projectId : null,
            actionType,
            resolvedEntityType,
            Number.isFinite(screenId) ? screenId : null,
            JSON.stringify({
              method: req.method,
              path: req.path,
              ...(body?.id && { resourceId: body.id }),
            }),
            req.ip || req.connection?.remoteAddress || null,
          ]
        ).catch((err) => logger.error('Audit log failed:', err.message));
      }
      return originalJson(body);
    };
    next();
  };
};
