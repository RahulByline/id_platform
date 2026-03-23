import { Router } from 'express';
import path from 'path';
import fs from 'fs/promises';
import { config } from '../config/index.js';
import { prisma } from '../lib/prisma.js';
import * as exportService from '../services/exportService.js';

const router = Router({ mergeParams: true });

async function ensureProjectAccess(req, res, next) {
  const projectId = parseInt(req.params.id, 10);
  const project = await prisma.project.findFirst({
    where: { id: projectId, createdBy: req.user.id },
  });
  if (!project) return res.status(404).json({ error: 'Project not found' });
  req.project = project;
  next();
}

router.use(ensureProjectAccess);

router.post('/idd-docx', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const idd = await prisma.iddDocument.findFirst({
      where: { projectId },
      orderBy: { versionNo: 'desc' },
    });
    if (!idd) return res.status(404).json({ error: 'IDD not found' });
    const project = await prisma.project.findUnique({
      where: { id: projectId },
    });
    const { filePath, filename } = await exportService.exportIddDocx(idd, project.title);
    await prisma.export.create({
      data: {
        projectId,
        exportType: 'idd_docx',
        filePath,
        versionNo: idd.versionNo,
        createdBy: req.user.id,
      },
    });
    return res.json({ filename, path: filePath });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/mockups-docx', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const specs = await prisma.visualMockupSpec.findMany({
      where: { projectId },
      include: { screen: true },
      orderBy: { id: 'asc' },
    });
    if (!specs.length) return res.status(404).json({ error: 'No mockup screens found. Generate mockups first.' });
    const project = await prisma.project.findUnique({
      where: { id: projectId },
    });
    const { filePath, filename } = await exportService.exportMockupsDocx(specs, project.title);
    const exp = await prisma.export.create({
      data: {
        projectId,
        exportType: 'mockups_docx',
        filePath,
        versionNo: 1,
        createdBy: req.user.id,
      },
    });
    return res.json({ filename, path: filePath, exportId: exp.id });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/mockups-pptx', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const [specs, project, branding] = await Promise.all([
      prisma.visualMockupSpec.findMany({
        where: { projectId },
        include: { screen: { include: { module: true } } },
        orderBy: { id: 'asc' },
      }),
      prisma.project.findUnique({ where: { id: projectId } }),
      prisma.brandingProfile.findFirst({ where: { projectId } }),
    ]);
    if (!specs.length) return res.status(404).json({ error: 'No mockup screens found. Generate mockups first.' });
    const brandingData = branding || {};
    const { filePath, filename } = await exportService.exportMockupsPptx(specs, project.title, brandingData);
    const exp = await prisma.export.create({
      data: {
        projectId,
        exportType: 'mockups_pptx',
        filePath,
        versionNo: 1,
        createdBy: req.user.id,
      },
    });
    return res.json({ filename, path: filePath, exportId: exp.id });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/storyboard-docx', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const screens = await prisma.storyboardScreen.findMany({
      where: { projectId },
      orderBy: { screenNo: 'asc' },
    });
    if (!screens.length) return res.status(404).json({ error: 'Storyboard not found' });
    const project = await prisma.project.findUnique({
      where: { id: projectId },
    });
    const { filePath, filename } = await exportService.exportStoryboardDocx(screens, project.title);
    await prisma.export.create({
      data: {
        projectId,
        exportType: 'storyboard_docx',
        filePath,
        versionNo: 1,
        createdBy: req.user.id,
      },
    });
    return res.json({ filename, path: filePath });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const exports = await prisma.export.findMany({
      where: { projectId },
      orderBy: { createdAt: 'desc' },
      include: { creator: { select: { fullName: true } } },
    });
    return res.json(exports);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/download/:exportId', async (req, res) => {
  try {
    const exportId = parseInt(req.params.exportId, 10);
    const exp = await prisma.export.findFirst({
      where: { id: exportId },
      include: { project: true },
    });
    if (!exp || exp.project.createdBy !== req.user.id) {
      return res.status(404).json({ error: 'Export not found' });
    }
    const exists = await fs.access(exp.filePath).then(() => true).catch(() => false);
    if (!exists) return res.status(404).json({ error: 'File not found' });
    const filename = path.basename(exp.filePath);
    return res.download(exp.filePath, filename);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
