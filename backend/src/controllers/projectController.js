import { validationResult } from 'express-validator';
import { prisma } from '../lib/prisma.js';

export async function list(req, res) {
  try {
    const { status, stage, search } = req.query;
    const where = { createdBy: req.user.id };
    if (status) where.status = status;
    if (stage) where.currentStage = stage;
    if (search) {
      where.OR = [
        { title: { contains: search } },
        { description: { contains: search } },
      ];
    }
    const projects = await prisma.project.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      include: {
        _count: { select: { uploadedFiles: true } },
      },
    });
    return res.json(projects);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

export async function create(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    const { title, description, organizationId } = req.body;
    const project = await prisma.project.create({
      data: {
        title,
        description: description || null,
        organizationId: organizationId ? parseInt(organizationId, 10) : null,
        createdBy: req.user.id,
      },
    });
    return res.status(201).json(project);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

export async function getById(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    const project = await prisma.project.findFirst({
      where: { id, createdBy: req.user.id },
      include: {
        uploadedFiles: true,
        contentBriefs: { orderBy: { versionNo: 'desc' }, take: 1 },
        projectParameters: { orderBy: { versionNo: 'desc' }, take: 1 },
        modules: { include: { topics: true }, orderBy: { moduleNo: 'asc' } },
        iddDocuments: { orderBy: { versionNo: 'desc' }, take: 1 },
        storyboardScreens: { orderBy: { screenNo: 'asc' } },
        brandingProfiles: { take: 1 },
      },
    });
    if (!project) return res.status(404).json({ error: 'Project not found' });
    return res.json(project);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

export async function update(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    const project = await prisma.project.findFirst({
      where: { id, createdBy: req.user.id },
    });
    if (!project) return res.status(404).json({ error: 'Project not found' });
    const { title, description, status, currentStage, primaryLanguage, localeRegion } = req.body;
    const updated = await prisma.project.update({
      where: { id },
      data: {
        ...(title && { title }),
        ...(description !== undefined && { description }),
        ...(status && { status }),
        ...(currentStage && { currentStage }),
        ...(primaryLanguage && { primaryLanguage }),
        ...(localeRegion && { localeRegion }),
      },
    });
    return res.json(updated);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

export async function deleteProject(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    const project = await prisma.project.findFirst({
      where: { id, createdBy: req.user.id },
    });
    if (!project) return res.status(404).json({ error: 'Project not found' });
    await prisma.project.delete({ where: { id } });
    return res.json({ message: 'Project deleted' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
