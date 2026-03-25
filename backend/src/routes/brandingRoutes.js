import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { query, queryOne, execute } from '../lib/db.js';
import * as aiService from '../services/aiService.js';
import { logger } from '../utils/logger.js';
import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config/index.js';
import { parseFile } from '../services/fileParserService.js';

const router = Router({ mergeParams: true });

async function ensureProjectAccess(req, res, next) {
  const projectId = parseInt(req.params.id, 10);
  const project = await queryOne(
    `SELECT id FROM Project WHERE id = ? AND created_by = ?`,
    [projectId, req.user.id]
  );
  if (!project) return res.status(404).json({ error: 'Project not found' });
  req.project = project;
  next();
}

router.use(ensureProjectAccess);

const logoStorage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const dir = path.join(config.upload.dir, `project_${req.params.id}`, 'branding');
    await fs.mkdir(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.png';
    cb(null, `logo_${uuidv4()}${ext}`);
  },
});

const logoUpload = multer({
  storage: logoStorage,
  limits: { fileSize: config.upload.maxSize },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'].includes(ext)) {
      return cb(new Error(`Logo file type ${ext || 'unknown'} not allowed`));
    }
    cb(null, true);
  },
});

const fontStorage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const dir = path.join(config.upload.dir, `project_${req.params.id}`, 'branding', 'fonts');
    await fs.mkdir(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.ttf';
    cb(null, `primary_font_${uuidv4()}${ext}`);
  },
});

const fontUpload = multer({
  storage: fontStorage,
  limits: { fileSize: config.upload.maxSize },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!['.ttf', '.otf', '.woff', '.woff2'].includes(ext)) {
      return cb(new Error(`Font file type ${ext || 'unknown'} not allowed`));
    }
    cb(null, true);
  },
});

const BRAND_SELECT = `id, project_id AS projectId, logo_path AS logoPath, logo_placement AS logoPlacement,
  primary_color AS primaryColor, secondary_color AS secondaryColor, accent_color AS accentColor,
  text_color AS textColor, header_color AS headerColor, background_preference AS backgroundPreference,
  primary_font AS primaryFont, secondary_font AS secondaryFont, heading_font_size AS headingFontSize,
  subheading_font_size AS subheadingFontSize, body_font_size AS bodyFontSize,
  design_philosophy AS designPhilosophy, imagery_style AS imageryStyle, character_style AS characterStyle,
  brand_guidelines_path AS brandGuidelinesPath, primary_font_path AS primaryFontPath,
  primary_font_file_name AS primaryFontFileName, created_at AS createdAt, updated_at AS updatedAt`;

function mapBrandingForClient(branding, projectId) {
  if (!branding) return null;
  return {
    ...branding,
    logoUrl: branding.logoPath ? `/api/projects/${projectId}/branding/logo` : null,
    primaryFontUrl: branding.primaryFontPath ? `/api/projects/${projectId}/branding/font/primary` : null,
  };
}

function resolveStoredPath(storedPath = '') {
  const p = String(storedPath || '').trim();
  if (!p) return '';
  return path.isAbsolute(p) ? p : path.resolve(process.cwd(), p);
}

function normalizeHexColor(hex) {
  const v = String(hex || '').trim();
  if (!v) return null;
  const m = v.match(/#[0-9a-fA-F]{6}/);
  if (!m) return null;
  return m[0].toUpperCase();
}

function findHexNearLabel(text, label, maxChars = 140) {
  if (!text) return null;
  const re = new RegExp(`${label}[\\s\\S]{0,${maxChars}}?(#[0-9a-fA-F]{6})`, 'i');
  const m = text.match(re);
  return m ? normalizeHexColor(m[1]) : null;
}

function extractPlacement(text) {
  if (!text) return null;
  const re = /Logo\s*Placement[\s\S]{0,140}?(Top\s*(Left|Center|Right))/i;
  const m = text.match(re);
  if (!m) return null;
  const full = (m[1] || '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (full.includes('top left')) return 'top-left';
  if (full.includes('top center')) return 'top-center';
  if (full.includes('top right')) return 'top-right';
  return null;
}

function extractFont(text) {
  if (!text) return null;
  const re = /Primary\s*Font[\s\S]{0,160}?(?:is\s*|:|-)?\s*([A-Za-z][A-Za-z0-9 \-]{2,40})/i;
  const m = text.match(re);
  if (!m) return null;
  const raw = String(m[1] || '').trim();
  const lower = raw.toLowerCase();
  // Avoid extracting UI placeholders as font.
  if (!raw || lower.includes('select a font') || lower.includes('upload font')) return null;
  return raw;
}

function extractBrandingFromDesignGuidelineText(designGuidelineText) {
  const t = String(designGuidelineText || '');
  const primaryColor = findHexNearLabel(t, 'Primary\\s*Color');
  const secondaryColor = findHexNearLabel(t, 'Secondary\\s*Color');
  const accentColor = findHexNearLabel(t, 'Accent\\s*Color');
  const textColor = findHexNearLabel(t, 'Text\\s*Color');
  const headerColor = findHexNearLabel(t, 'Header\\s*Color');

  const logoPlacement = extractPlacement(t);
  const primaryFont = extractFont(t);

  const imageFrame = (() => {
    const re = /image\s*(frame|container|placeholder)\s*[\s\S]{0,140}?(circular|rectangular|rectangle|square)/i;
    const m = t.match(re);
    if (!m) return null;
    const v = String(m[2] || '').toLowerCase();
    if (!v) return null;
    if (v.includes('circular')) return 'circular';
    if (v.includes('rectangular') || v.includes('rectangle') || v.includes('square')) return 'rectangular';
    return null;
  })();

  const bulletStyle = (() => {
    const re = /bullet\s*(style|design)?\s*[\s\S]{0,160}?(checkmark|diamond|✓|◆)/i;
    const m = t.match(re);
    const matched = m ? String(m[2] || '').trim() : '';
    if (!matched) {
      // Also check for "checkmark bullets" / "diamond bullets" without "bullet style" label.
      if (/checkmark\s*bullets?/i.test(t)) return 'checkmark';
      if (/diamond\s*bullets?/i.test(t)) return 'diamond';
      return null;
    }
    const lower = matched.toLowerCase();
    if (lower.includes('diamond') || matched.includes('◆')) return 'diamond';
    if (lower.includes('checkmark') || matched.includes('✓')) return 'checkmark';
    return null;
  })();

  const backgroundPreference = (() => {
    const re = /background\s*preference[\s\S]{0,160}?is\s*([A-Za-z0-9 \-]+)/i;
    const m = t.match(re);
    if (!m) return null;
    const v = String(m[1] || '').trim();
    return v ? v : null;
  })();

  return {
    primaryColor: primaryColor || null,
    secondaryColor: secondaryColor || null,
    accentColor: accentColor || null,
    textColor: textColor || null,
    headerColor: headerColor || null,
    primaryFont: primaryFont || null,
    secondaryFont: null,
    logoPlacement: logoPlacement || null,
    backgroundPreference: backgroundPreference || null,
    designPhilosophy: null,
    imageryStyle: null,
    characterStyle: null,
    imageFrame: imageFrame || null,
    bulletStyle: bulletStyle || null,
  };
}

function parseStoredList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter(Boolean);
  const raw = String(value).trim();
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.map((v) => String(v || '').trim()).filter(Boolean);
  } catch {}
  return [raw];
}

async function loadDesignGuidelineContext(projectId) {
  const row = await queryOne(
    `SELECT content_guideline_path AS contentGuidelinePath, content_guideline_name AS contentGuidelineName
     FROM Project WHERE id = ? LIMIT 1`,
    [projectId]
  );
  const paths = parseStoredList(row?.contentGuidelinePath);
  const names = parseStoredList(row?.contentGuidelineName);
  if (!paths.length) {
    return { designGuidelineNames: [], designGuidelineText: '' };
  }
  const texts = [];
  for (const fp of paths) {
    try {
      const ext = path.extname(fp || '').toLowerCase();
      const chunks = await parseFile(fp, ext);
      const t = (chunks || [])
        .map((c) => String(c?.text || '').trim())
        .filter(Boolean)
        .join('\n\n');
      if (t) texts.push(t);
    } catch (err) {
      logger.warn('Design guideline parse failed:', err.message);
    }
  }
  return {
    designGuidelineNames: names.filter(Boolean),
    designGuidelineText: texts.join('\n\n---\n\n').slice(0, 60000),
  };
}

router.post('/branding/apply-from-design-guidelines', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    let guidelineCtx = { designGuidelineNames: [], designGuidelineText: '' };
    try {
      guidelineCtx = await loadDesignGuidelineContext(projectId);
    } catch (err) {
      logger.error('Failed to load design guideline context:', err.message);
      guidelineCtx = { designGuidelineNames: [], designGuidelineText: '' };
    }
    if (!guidelineCtx.designGuidelineText.trim()) {
      return res.status(400).json({ error: 'No Design guideline files found. Upload guideline files first.' });
    }

    const extracted = extractBrandingFromDesignGuidelineText(guidelineCtx.designGuidelineText);
    const hasEnoughColors = Boolean(extracted.primaryColor || extracted.textColor || extracted.accentColor);

    let payload = extracted;
    if (!hasEnoughColors) {
      const prompt = aiService.buildBrandingFromDesignGuidelinesPrompt(guidelineCtx);
      const { json, text } = await aiService.generateContent(prompt, {}, 'branding_from_guidelines', {
        temperature: 0.2,
        maxTokens: 4096,
      });
      payload = (json && typeof json === 'object') ? json : null;
      if (!payload) {
        // Degrade gracefully: keep whatever we extracted via regex (may be partial),
        // instead of failing the whole request with 500.
        logger.warn(
          'AI returned invalid branding JSON; falling back to regex extraction only.',
          String(text || '').slice(0, 200)
        );
        payload = extracted || {};
      }
    }

    const existing = await queryOne(`SELECT id FROM BrandingProfile WHERE project_id = ? LIMIT 1`, [projectId]);
    const data = {
      primaryColor: payload.primaryColor,
      secondaryColor: payload.secondaryColor,
      accentColor: payload.accentColor,
      textColor: payload.textColor,
      headerColor: payload.headerColor,
      primaryFont: payload.primaryFont,
      secondaryFont: payload.secondaryFont,
      logoPlacement: payload.logoPlacement,
      backgroundPreference: payload.backgroundPreference,
      designPhilosophy: payload.designPhilosophy,
      imageryStyle: payload.imageryStyle,
      characterStyle: payload.characterStyle,
    };
    const hasAnyValue = Object.values(data).some((v) => v !== undefined && v !== null && String(v).trim() !== '');
    if (!hasAnyValue && existing) {
      const updated = await queryOne(`SELECT ${BRAND_SELECT} FROM BrandingProfile WHERE id = ?`, [existing.id]);
      return res.json(mapBrandingForClient(updated, projectId));
    }
    if (!hasAnyValue && !existing) {
      return res.json(null);
    }
    const colMap = {
      primaryColor: 'primary_color',
      secondaryColor: 'secondary_color',
      accentColor: 'accent_color',
      textColor: 'text_color',
      headerColor: 'header_color',
      primaryFont: 'primary_font',
      secondaryFont: 'secondary_font',
      logoPlacement: 'logo_placement',
      backgroundPreference: 'background_preference',
      designPhilosophy: 'design_philosophy',
      imageryStyle: 'imagery_style',
      characterStyle: 'character_style',
    };

    if (existing) {
      const sets = [];
      const vals = [];
      for (const k of Object.keys(data)) {
        if (data[k] !== undefined && data[k] !== null && String(data[k]).trim() !== '') {
          sets.push(`${colMap[k]} = ?`);
          vals.push(String(data[k]).trim());
        }
      }
      vals.push(existing.id);
      if (sets.length) {
        await execute(`UPDATE BrandingProfile SET ${sets.join(', ')} WHERE id = ?`, vals);
      }
      const updated = await queryOne(`SELECT ${BRAND_SELECT} FROM BrandingProfile WHERE id = ?`, [existing.id]);
      return res.json(mapBrandingForClient(updated, projectId));
    }

    const ins = await execute(
      `INSERT INTO BrandingProfile (project_id, primary_color, secondary_color, accent_color, text_color, header_color,
        primary_font, secondary_font, logo_placement, background_preference, design_philosophy, imagery_style, character_style)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        projectId,
        data.primaryColor ?? null,
        data.secondaryColor ?? null,
        data.accentColor ?? null,
        data.textColor ?? null,
        data.headerColor ?? null,
        data.primaryFont ?? null,
        data.secondaryFont ?? null,
        data.logoPlacement ?? null,
        data.backgroundPreference ?? null,
        data.designPhilosophy ?? null,
        data.imageryStyle ?? null,
        data.characterStyle ?? null,
      ]
    );
    const created = await queryOne(`SELECT ${BRAND_SELECT} FROM BrandingProfile WHERE id = ?`, [ins.insertId]);
    return res.json(mapBrandingForClient(created, projectId));
  } catch (err) {
    logger.error('apply-from-design-guidelines failed:', err?.stack || err?.message || String(err));
    return res.status(500).json({ error: err?.message || 'Internal error' });
  }
});

const SCREEN_ROW = `id, project_id AS projectId, module_id AS moduleId, topic_id AS topicId, screen_no AS screenNo,
  screen_title AS screenTitle, screen_type AS screenType, bloom_level AS bloomLevel,
  estimated_time_seconds AS estimatedTimeSeconds, ost_text AS ostText, vo_script AS voScript,
  developer_notes AS developerNotes, visual_design_notes AS visualDesignNotes,
  image_generation_prompt AS imageGenerationPrompt, image_alt_text AS imageAltText,
  graphs_or_tables_prompt AS graphsOrTablesPrompt, branching_logic_json AS branchingLogicJson,
  media_placeholders_json AS mediaPlaceholdersJson, accessibility_notes AS accessibilityNotes,
  review_status AS reviewStatus, gap_flag AS gapFlag, version_no AS versionNo,
  created_at AS createdAt, updated_at AS updatedAt`;

function mapJoinedSpec(row) {
  const screen = {};
  const screenKeys = [
    'ss_id',
    'ss_projectId',
    'ss_moduleId',
    'ss_topicId',
    'ss_screenNo',
    'ss_screenTitle',
    'ss_screenType',
    'ss_bloomLevel',
    'ss_estimatedTimeSeconds',
    'ss_ostText',
    'ss_voScript',
    'ss_developerNotes',
    'ss_visualDesignNotes',
    'ss_imageGenerationPrompt',
    'ss_imageAltText',
    'ss_graphsOrTablesPrompt',
    'ss_branchingLogicJson',
    'ss_mediaPlaceholdersJson',
    'ss_accessibilityNotes',
    'ss_reviewStatus',
    'ss_gapFlag',
    'ss_versionNo',
    'ss_createdAt',
    'ss_updatedAt',
  ];
  const prefix = {
    ss_id: 'id',
    ss_projectId: 'projectId',
    ss_moduleId: 'moduleId',
    ss_topicId: 'topicId',
    ss_screenNo: 'screenNo',
    ss_screenTitle: 'screenTitle',
    ss_screenType: 'screenType',
    ss_bloomLevel: 'bloomLevel',
    ss_estimatedTimeSeconds: 'estimatedTimeSeconds',
    ss_ostText: 'ostText',
    ss_voScript: 'voScript',
    ss_developerNotes: 'developerNotes',
    ss_visualDesignNotes: 'visualDesignNotes',
    ss_imageGenerationPrompt: 'imageGenerationPrompt',
    ss_imageAltText: 'imageAltText',
    ss_graphsOrTablesPrompt: 'graphsOrTablesPrompt',
    ss_branchingLogicJson: 'branchingLogicJson',
    ss_mediaPlaceholdersJson: 'mediaPlaceholdersJson',
    ss_accessibilityNotes: 'accessibilityNotes',
    ss_reviewStatus: 'reviewStatus',
    ss_gapFlag: 'gapFlag',
    ss_versionNo: 'versionNo',
    ss_createdAt: 'createdAt',
    ss_updatedAt: 'updatedAt',
  };
  for (const k of screenKeys) {
    if (row[k] !== undefined) screen[prefix[k]] = row[k];
  }
  const module =
    row.m_id != null
      ? {
          id: row.m_id,
          projectId: row.m_projectId,
          moduleNo: row.m_moduleNo,
          title: row.m_title,
          description: row.m_description,
          learningObjectivesJson: row.m_learningObjectivesJson,
          seatTimeMinutes: row.m_seatTimeMinutes,
          assessmentType: row.m_assessmentType,
          createdAt: row.m_createdAt,
          updatedAt: row.m_updatedAt,
        }
      : null;
  return {
    id: row.v_id,
    projectId: row.v_projectId,
    screenId: row.v_screenId,
    screenType: row.v_screenType,
    screenTitle: row.v_screenTitle,
    specJson: row.v_specJson,
    promptText: row.v_promptText,
    status: row.v_status,
    createdAt: row.v_createdAt,
    updatedAt: row.v_updatedAt,
    screen: { ...screen, module },
  };
}

router.get('/branding', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const branding = await queryOne(
      `SELECT ${BRAND_SELECT} FROM BrandingProfile WHERE project_id = ? LIMIT 1`,
      [projectId]
    );
    if (!branding) {
      return res.json(null);
    }
    return res.json(mapBrandingForClient(branding, projectId));
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/branding/logo', logoUpload.single('logo'), async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    if (!req.file) return res.status(400).json({ error: 'Logo file is required' });

    const existing = await queryOne(
      `SELECT id FROM BrandingProfile WHERE project_id = ? LIMIT 1`,
      [projectId]
    );
    if (existing) {
      await execute(`UPDATE BrandingProfile SET logo_path = ? WHERE id = ?`, [req.file.path, existing.id]);
      const updated = await queryOne(`SELECT ${BRAND_SELECT} FROM BrandingProfile WHERE id = ?`, [existing.id]);
      return res.json(mapBrandingForClient(updated, projectId));
    }

    const ins = await execute(
      `INSERT INTO BrandingProfile (project_id, logo_path) VALUES (?, ?)`,
      [projectId, req.file.path]
    );
    const created = await queryOne(`SELECT ${BRAND_SELECT} FROM BrandingProfile WHERE id = ?`, [ins.insertId]);
    return res.json(mapBrandingForClient(created, projectId));
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/branding/logo', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const row = await queryOne(
      `SELECT logo_path AS logoPath FROM BrandingProfile WHERE project_id = ? LIMIT 1`,
      [projectId]
    );
    if (!row?.logoPath) return res.status(404).json({ error: 'Logo not found' });
    const absolutePath = resolveStoredPath(row.logoPath);
    try {
      await fs.access(absolutePath);
    } catch {
      return res.status(404).json({ error: 'Logo file missing' });
    }
    return res.sendFile(absolutePath);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/branding/font/primary', fontUpload.single('fontFile'), async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    if (!req.file) return res.status(400).json({ error: 'Font file is required' });
    const fontName = path.parse(req.file.originalname || '').name || 'Custom Font';

    const existing = await queryOne(
      `SELECT id FROM BrandingProfile WHERE project_id = ? LIMIT 1`,
      [projectId]
    );
    if (existing) {
      await execute(
        `UPDATE BrandingProfile
         SET primary_font = ?, primary_font_path = ?, primary_font_file_name = ?
         WHERE id = ?`,
        [fontName, req.file.path, req.file.originalname, existing.id]
      );
      const updated = await queryOne(`SELECT ${BRAND_SELECT} FROM BrandingProfile WHERE id = ?`, [existing.id]);
      return res.json(mapBrandingForClient(updated, projectId));
    }

    const ins = await execute(
      `INSERT INTO BrandingProfile (project_id, primary_font, primary_font_path, primary_font_file_name)
       VALUES (?, ?, ?, ?)`,
      [projectId, fontName, req.file.path, req.file.originalname]
    );
    const created = await queryOne(`SELECT ${BRAND_SELECT} FROM BrandingProfile WHERE id = ?`, [ins.insertId]);
    return res.json(mapBrandingForClient(created, projectId));
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/branding/font/primary', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const row = await queryOne(
      `SELECT primary_font_path AS primaryFontPath, primary_font_file_name AS primaryFontFileName
       FROM BrandingProfile WHERE project_id = ? LIMIT 1`,
      [projectId]
    );
    if (!row?.primaryFontPath) return res.status(404).json({ error: 'Primary font not found' });
    const absolutePath = resolveStoredPath(row.primaryFontPath);
    try {
      await fs.access(absolutePath);
    } catch {
      return res.status(404).json({ error: 'Primary font file missing' });
    }
    const ext = path.extname(absolutePath).toLowerCase();
    const contentTypeByExt = {
      '.ttf': 'font/ttf',
      '.otf': 'font/otf',
      '.woff': 'font/woff',
      '.woff2': 'font/woff2',
    };
    res.setHeader('Content-Type', contentTypeByExt[ext] || 'application/octet-stream');
    return res.sendFile(absolutePath);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put(
  '/branding',
  [
    body('logoPath').optional().trim(),
    body('logoPlacement').optional().trim(),
    body('primaryColor').optional().trim(),
    body('secondaryColor').optional().trim(),
    body('accentColor').optional().trim(),
    body('textColor').optional().trim(),
    body('headerColor').optional().trim(),
    body('backgroundPreference').optional().trim(),
    body('primaryFont').optional().trim(),
    body('secondaryFont').optional().trim(),
    body('headingFontSize').optional().trim(),
    body('subheadingFontSize').optional().trim(),
    body('bodyFontSize').optional().trim(),
    body('designPhilosophy').optional().trim(),
    body('imageryStyle').optional().trim(),
    body('characterStyle').optional().trim(),
    body('brandGuidelinesPath').optional().trim(),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
      const projectId = parseInt(req.params.id, 10);
      const data = {
        logoPath: req.body.logoPath,
        logoPlacement: req.body.logoPlacement,
        primaryColor: req.body.primaryColor,
        secondaryColor: req.body.secondaryColor,
        accentColor: req.body.accentColor,
        textColor: req.body.textColor,
        headerColor: req.body.headerColor,
        backgroundPreference: req.body.backgroundPreference,
        primaryFont: req.body.primaryFont,
        secondaryFont: req.body.secondaryFont,
        headingFontSize: req.body.headingFontSize,
        subheadingFontSize: req.body.subheadingFontSize,
        bodyFontSize: req.body.bodyFontSize,
        designPhilosophy: req.body.designPhilosophy,
        imageryStyle: req.body.imageryStyle,
        characterStyle: req.body.characterStyle,
        brandGuidelinesPath: req.body.brandGuidelinesPath,
      };
      const existing = await queryOne(
        `SELECT id FROM BrandingProfile WHERE project_id = ? LIMIT 1`,
        [projectId]
      );
      const colMap = {
        logoPath: 'logo_path',
        logoPlacement: 'logo_placement',
        primaryColor: 'primary_color',
        secondaryColor: 'secondary_color',
        accentColor: 'accent_color',
        textColor: 'text_color',
        headerColor: 'header_color',
        backgroundPreference: 'background_preference',
        primaryFont: 'primary_font',
        secondaryFont: 'secondary_font',
        headingFontSize: 'heading_font_size',
        subheadingFontSize: 'subheading_font_size',
        bodyFontSize: 'body_font_size',
        designPhilosophy: 'design_philosophy',
        imageryStyle: 'imagery_style',
        characterStyle: 'character_style',
        brandGuidelinesPath: 'brand_guidelines_path',
      };
      if (existing) {
        const sets = [];
        const vals = [];
        for (const k of Object.keys(data)) {
          if (data[k] !== undefined) {
            sets.push(`${colMap[k]} = ?`);
            vals.push(data[k]);
          }
        }
        vals.push(existing.id);
        if (sets.length) await execute(`UPDATE BrandingProfile SET ${sets.join(', ')} WHERE id = ?`, vals);
        const updated = await queryOne(`SELECT ${BRAND_SELECT} FROM BrandingProfile WHERE id = ?`, [existing.id]);
        return res.json(mapBrandingForClient(updated, projectId));
      }
      const ins = await execute(
        `INSERT INTO BrandingProfile (
          project_id, logo_path, logo_placement, primary_color, secondary_color, accent_color, text_color, header_color,
          background_preference, primary_font, secondary_font, heading_font_size, subheading_font_size, body_font_size,
          design_philosophy, imagery_style, character_style, brand_guidelines_path
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          projectId,
          data.logoPath ?? null,
          data.logoPlacement ?? null,
          data.primaryColor ?? null,
          data.secondaryColor ?? null,
          data.accentColor ?? null,
          data.textColor ?? null,
          data.headerColor ?? null,
          data.backgroundPreference ?? null,
          data.primaryFont ?? null,
          data.secondaryFont ?? null,
          data.headingFontSize ?? null,
          data.subheadingFontSize ?? null,
          data.bodyFontSize ?? null,
          data.designPhilosophy ?? null,
          data.imageryStyle ?? null,
          data.characterStyle ?? null,
          data.brandGuidelinesPath ?? null,
        ]
      );
      const created = await queryOne(`SELECT ${BRAND_SELECT} FROM BrandingProfile WHERE id = ?`, [ins.insertId]);
      return res.json(mapBrandingForClient(created, projectId));
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }
);

const SPEC_JOIN_SELECT = `
  v.id AS v_id, v.project_id AS v_projectId, v.screen_id AS v_screenId, v.screen_type AS v_screenType,
  v.screen_title AS v_screenTitle, v.spec_json AS v_specJson, v.prompt_text AS v_promptText, v.status AS v_status,
  v.created_at AS v_createdAt, v.updated_at AS v_updatedAt,
  ss.id AS ss_id, ss.project_id AS ss_projectId, ss.module_id AS ss_moduleId, ss.topic_id AS ss_topicId,
  ss.screen_no AS ss_screenNo, ss.screen_title AS ss_screenTitle, ss.screen_type AS ss_screenType,
  ss.bloom_level AS ss_bloomLevel, ss.estimated_time_seconds AS ss_estimatedTimeSeconds,
  ss.ost_text AS ss_ostText, ss.vo_script AS ss_voScript, ss.developer_notes AS ss_developerNotes,
  ss.visual_design_notes AS ss_visualDesignNotes, ss.image_generation_prompt AS ss_imageGenerationPrompt,
  ss.image_alt_text AS ss_imageAltText, ss.graphs_or_tables_prompt AS ss_graphsOrTablesPrompt,
  ss.branching_logic_json AS ss_branchingLogicJson, ss.media_placeholders_json AS ss_mediaPlaceholdersJson,
  ss.accessibility_notes AS ss_accessibilityNotes, ss.review_status AS ss_reviewStatus, ss.gap_flag AS ss_gapFlag,
  ss.version_no AS ss_versionNo, ss.created_at AS ss_createdAt, ss.updated_at AS ss_updatedAt,
  m.id AS m_id, m.project_id AS m_projectId, m.module_no AS m_moduleNo, m.title AS m_title, m.description AS m_description,
  m.learning_objectives_json AS m_learningObjectivesJson, m.seat_time_minutes AS m_seatTimeMinutes,
  m.assessment_type AS m_assessmentType, m.created_at AS m_createdAt, m.updated_at AS m_updatedAt
`;

async function loadProjectSpecs(projectId) {
  const [specRows, project] = await Promise.all([
    query(
      `SELECT ${SPEC_JOIN_SELECT}
       FROM VisualMockupSpec v
       LEFT JOIN StoryboardScreen ss ON ss.id = v.screen_id
       LEFT JOIN Module m ON m.id = ss.module_id
       WHERE v.project_id = ?
       ORDER BY v.id ASC`,
      [projectId]
    ),
    queryOne(`SELECT title FROM Project WHERE id = ?`, [projectId]),
  ]);
  return {
    specs: specRows.map((row) => mapJoinedSpec(row)),
    projectTitle: project?.title || '',
  };
}

router.post('/generate-mockup-specs', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const shouldRegenerate = req.body?.regenerate === true;
    const existingCountRow = await queryOne(
      `SELECT COUNT(*) AS c FROM VisualMockupSpec WHERE project_id = ?`,
      [projectId]
    );
    const existingCount = Number(existingCountRow?.c || 0);

    // Keep first generated specs permanently unless explicit regenerate is requested.
    if (existingCount > 0 && !shouldRegenerate) {
      const payload = await loadProjectSpecs(projectId);
      return res.json({ ...payload, fromCache: true });
    }

    const [branding, screens] = await Promise.all([
      queryOne(`SELECT ${BRAND_SELECT} FROM BrandingProfile WHERE project_id = ? LIMIT 1`, [projectId]),
      query(
        `SELECT ${SCREEN_ROW} FROM StoryboardScreen WHERE project_id = ? ORDER BY screen_no ASC`,
        [projectId]
      ),
    ]);

    let guidelineCtx = { designGuidelineNames: [], designGuidelineText: '' };
    try {
      guidelineCtx = await loadDesignGuidelineContext(projectId);
    } catch (err) {
      logger.error('Failed to load design guideline context for mockups:', err?.stack || err?.message || String(err));
      guidelineCtx = { designGuidelineNames: [], designGuidelineText: '' };
    }

    const guidelineOverrides = guidelineCtx?.designGuidelineText
      ? extractBrandingFromDesignGuidelineText(guidelineCtx.designGuidelineText)
      : {};

    const brandingData = branding || {};
    await execute(`DELETE FROM VisualMockupSpec WHERE project_id = ?`, [projectId]);
    for (const screen of screens) {
      try {
        const prompt = aiService.buildVisualMockupPrompt(
          brandingData,
          screen.screenType || 'Content',
          screen,
          guidelineCtx
        );
        const { json } = await aiService.generateContent(prompt, {}, 'mockup_spec', {
          temperature: 0.2,
          maxTokens: 4096,
        });
        const spec = json?.spec || {};
        // Deterministic overrides from guideline text (when explicitly mentioned).
        if (guidelineOverrides.imageFrame && !spec.imageFrame) spec.imageFrame = guidelineOverrides.imageFrame;
        if (guidelineOverrides.bulletStyle && !spec.bulletStyle) spec.bulletStyle = guidelineOverrides.bulletStyle;
        if (guidelineOverrides.imageFrame && spec.imageFrame && guidelineOverrides.imageFrame !== spec.imageFrame) {
          // If guidelines explicitly mention the frame shape, force it.
          spec.imageFrame = guidelineOverrides.imageFrame;
        }
        if (guidelineOverrides.bulletStyle && spec.bulletStyle && guidelineOverrides.bulletStyle !== spec.bulletStyle) {
          spec.bulletStyle = guidelineOverrides.bulletStyle;
        }
        const promptText = json?.promptText || '';
        await execute(
          `INSERT INTO VisualMockupSpec (project_id, screen_id, screen_type, screen_title, spec_json, prompt_text, status)
           VALUES (?, ?, ?, ?, ?, ?, 'generated')`,
          [projectId, screen.id, screen.screenType, screen.screenTitle, JSON.stringify(spec), promptText]
        );
      } catch (err) {
        logger.warn('Mockup spec generation failed for screen', screen.id, err.message);
        await execute(
          `INSERT INTO VisualMockupSpec (project_id, screen_id, screen_type, screen_title, spec_json, prompt_text, status)
           VALUES (?, ?, ?, ?, NULL, NULL, 'pending')`,
          [projectId, screen.id, screen.screenType, screen.screenTitle]
        );
      }
    }
    await execute(`UPDATE Project SET current_stage = 'stage4' WHERE id = ?`, [projectId]);
    const payload = await loadProjectSpecs(projectId);
    return res.json({ ...payload, regenerated: shouldRegenerate });
  } catch (err) {
    logger.error('Mockup spec generation error:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

router.get('/mockup-specs', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const payload = await loadProjectSpecs(projectId);
    return res.json(payload);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
