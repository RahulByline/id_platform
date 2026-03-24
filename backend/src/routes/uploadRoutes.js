import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs/promises';
import { config } from '../config/index.js';
import { query, queryOne, execute } from '../lib/db.js';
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
  const project = await queryOne(
    `SELECT id FROM Project WHERE id = ? AND created_by = ?`,
    [projectId, req.user.id]
  );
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
      const ins = await execute(
        `INSERT INTO UploadedFile (project_id, original_name, stored_name, file_type, mime_type, file_size, storage_path, upload_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'uploaded')`,
        [
          projectId,
          file.originalname,
          path.basename(file.path),
          ext,
          file.mimetype,
          file.size,
          file.path,
        ]
      );
      const record = await queryOne(
        `SELECT id, project_id AS projectId, original_name AS originalName, stored_name AS storedName,
                file_type AS fileType, mime_type AS mimeType, file_size AS fileSize, storage_path AS storagePath,
                extracted_text_path AS extractedTextPath, upload_status AS uploadStatus,
                created_at AS createdAt, updated_at AS updatedAt
         FROM UploadedFile WHERE id = ?`,
        [ins.insertId]
      );

      try {
        const chunks = await parseFile(file.path, ext);
        for (let i = 0; i < chunks.length; i++) {
          await execute(
            `INSERT INTO ExtractedContent (file_id, source_label, source_type, section_reference, extracted_text, sequence_no)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
              record.id,
              chunks[i].sourceLabel,
              chunks[i].sourceType,
              chunks[i].sectionReference,
              chunks[i].text,
              i,
            ]
          );
        }
        await execute(`UPDATE UploadedFile SET upload_status = 'parsed' WHERE id = ?`, [record.id]);
        record.uploadStatus = 'parsed';
      } catch (parseErr) {
        logger.warn('Parse error for', file.originalname, parseErr.message);
        await execute(`UPDATE UploadedFile SET upload_status = 'parse_failed' WHERE id = ?`, [record.id]);
        record.uploadStatus = 'parse_failed';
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
    const files = await query(
      `SELECT id, project_id AS projectId, original_name AS originalName, stored_name AS storedName,
              file_type AS fileType, mime_type AS mimeType, file_size AS fileSize, storage_path AS storagePath,
              extracted_text_path AS extractedTextPath, upload_status AS uploadStatus,
              created_at AS createdAt, updated_at AS updatedAt
       FROM UploadedFile WHERE project_id = ? ORDER BY created_at DESC`,
      [projectId]
    );
    return res.json(files);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
