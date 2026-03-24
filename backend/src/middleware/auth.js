import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import { findUserWithRoleById } from '../services/authService.js';
import { logger } from '../utils/logger.js';
import { hasPermission, parseRolePermissions } from '../utils/permissions.js';

export const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;

    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const decoded = jwt.verify(token, config.jwt.accessSecret);
    const user = await findUserWithRoleById(decoded.userId);

    if (!user || !user.isActive || !user.role?.isActive) {
      return res.status(401).json({ error: 'User not found or inactive' });
    }

    const { passwordHash: _ph, ...rest } = user;
    req.user = {
      ...rest,
      role: {
        ...rest.role,
        permissions: parseRolePermissions(rest.role),
      },
    };
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired' });
    }
    logger.error('Auth middleware error:', err.message);
    return res.status(401).json({ error: 'Invalid token' });
  }
};

export const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!roles.includes(req.user.role.name)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
};

export const requirePermission = (permissionKey) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    if (!hasPermission(req.user, permissionKey)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
};
