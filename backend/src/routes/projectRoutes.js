import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import * as projectController from '../controllers/projectController.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { auditLog } from '../middleware/audit.js';
import { PERMISSIONS } from '../utils/permissions.js';

const router = Router({ mergeParams: true });

router.use(authenticate);

router.get('/', requirePermission(PERMISSIONS.PROJECT_VIEW), projectController.list);
router.post(
  '/',
  requirePermission(PERMISSIONS.PROJECT_CREATE),
  [body('title').trim().notEmpty(), body('description').optional().trim()],
  auditLog('project.create', 'project'),
  projectController.create
);
router.get('/:id', requirePermission(PERMISSIONS.PROJECT_VIEW), projectController.getById);
router.put(
  '/:id',
  requirePermission(PERMISSIONS.PROJECT_EDIT),
  auditLog('project.update', 'project'),
  projectController.update
);
router.delete(
  '/:id',
  requirePermission(PERMISSIONS.PROJECT_DELETE),
  auditLog('project.delete', 'project'),
  projectController.deleteProject
);

export default router;
