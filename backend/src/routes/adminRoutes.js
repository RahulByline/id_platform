import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { requireRole } from '../middleware/auth.js';

const router = Router();

router.use(requireRole('admin'));

router.get('/users', async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      include: { role: true, organization: true },
      orderBy: { createdAt: 'desc' },
    });
    const sanitized = users.map(({ passwordHash, ...u }) => u);
    return res.json(sanitized);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/roles', async (req, res) => {
  try {
    const roles = await prisma.role.findMany();
    return res.json(roles);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/organizations', async (req, res) => {
  try {
    const orgs = await prisma.organization.findMany({
      orderBy: { name: 'asc' },
    });
    return res.json(orgs);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/audit-logs', async (req, res) => {
  try {
    const { projectId, userId, limit = 100 } = req.query;
    const where = {};
    if (projectId) where.projectId = parseInt(projectId, 10);
    if (userId) where.userId = parseInt(userId, 10);
    const logs = await prisma.auditLog.findMany({
      where,
      include: { user: { select: { fullName: true, email: true } } },
      orderBy: { createdAt: 'desc' },
      take: Math.min(parseInt(limit, 10) || 100, 500),
    });
    return res.json(logs);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
