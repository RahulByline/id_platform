import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs/promises';
import { config } from '../config/index.js';
import { prisma } from '../lib/prisma.js';
import { parseFile } from '../services/fileParserService.js';
import { logger } from '../utils/logger.js';

const router = Router({ mergeParams: true });

const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const dir = path.join(config.upload.dir, `project_${req.params.id}`);
    await fs.mkdir(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.bin';
    cb(null, `${uuidv4()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: config.upload.maxSize },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!config.upload.allowedExtensions.includes(ext)) {
      return cb(new Error(`File type ${ext} not allowed`));
    }
    cb(null, true);
  },
});

async function ensureProjectAccess(req, res, next) {
  const projectId = parseInt(req.params.id, 10);
  const project = await prisma.project.findFirst({
    where: { id: projectId, createdBy: req.user.id },
  });
  if (!project) {
    return res.status(404).json({ error: 'Project not found' });
  }
  req.project = project;
  next();
}

router.use(ensureProjectAccess);

router.post('/', upload.array('files', 20), async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const files = req.files || [];
    const results = [];

    for (const file of files) {
      const ext = path.extname(file.originalname).toLowerCase();
      const record = await prisma.uploadedFile.create({
        data: {
          projectId,
          originalName: file.originalname,
          storedName: path.basename(file.path),
          fileType: ext,
          mimeType: file.mimetype,
          fileSize: file.size,
          storagePath: file.path,
          uploadStatus: 'uploaded',
        },
      });

      try {
        const chunks = await parseFile(file.path, ext);
        for (let i = 0; i < chunks.length; i++) {
          await prisma.extractedContent.create({
            data: {
              fileId: record.id,
              sourceLabel: chunks[i].sourceLabel,
              sourceType: chunks[i].sourceType,
              sectionReference: chunks[i].sectionReference,
              extractedText: chunks[i].text,
              sequenceNo: i,
            },
          });
        }
        await prisma.uploadedFile.update({
          where: { id: record.id },
          data: { uploadStatus: 'parsed' },
        });
      } catch (parseErr) {
        logger.warn('Parse error for', file.originalname, parseErr.message);
        await prisma.uploadedFile.update({
          where: { id: record.id },
          data: { uploadStatus: 'parse_failed' },
        });
      }
      results.push(record);
    }

    return res.status(201).json({ files: results });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const files = await prisma.uploadedFile.findMany({
      where: { projectId },
      orderBy: { createdAt: 'desc' },
    });
    return res.json(files);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
