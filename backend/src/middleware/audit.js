import { prisma } from '../lib/prisma.js';
import { logger } from '../utils/logger.js';

export const auditLog = (actionType, entityType = null) => {
  return async (req, res, next) => {
    const originalJson = res.json.bind(res);
    res.json = function (body) {
      if (req.user && res.statusCode < 400) {
        prisma.auditLog
          .create({
            data: {
              userId: req.user.id,
              projectId: req.params?.id ? parseInt(req.params.id, 10) : null,
              actionType,
              entityType: entityType || req.params?.screenId ? 'storyboard_screen' : null,
              entityId: req.params?.screenId ? parseInt(req.params.screenId, 10) : null,
              actionDetailsJson: JSON.stringify({
                method: req.method,
                path: req.path,
                ...(body?.id && { resourceId: body.id }),
              }),
              ipAddress: req.ip || req.connection?.remoteAddress,
            },
          })
          .catch((err) => logger.error('Audit log failed:', err.message));
      }
      return originalJson(body);
    };
    next();
  };
};
