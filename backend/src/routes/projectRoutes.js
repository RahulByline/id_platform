import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import * as projectController from '../controllers/projectController.js';
import { authenticate } from '../middleware/auth.js';
import { auditLog } from '../middleware/audit.js';

const router = Router({ mergeParams: true });

router.use(authenticate);

router.get('/', projectController.list);
router.post(
  '/',
  [body('title').trim().notEmpty(), body('description').optional().trim()],
  auditLog('project.create', 'project'),
  projectController.create
);
router.get('/:id', projectController.getById);
router.put('/:id', auditLog('project.update', 'project'), projectController.update);
router.delete('/:id', auditLog('project.delete', 'project'), projectController.deleteProject);

export default router;
