import { Router } from 'express';
import path from 'path';
import fs from 'fs/promises';
import { config } from '../config/index.js';
import { query, queryOne, execute } from '../lib/db.js';
import * as exportService from '../services/exportService.js';

const router = Router({ mergeParams: true });

const SCREEN_ROW = `ss.id, ss.project_id AS projectId, ss.module_id AS moduleId, ss.topic_id AS topicId, ss.screen_no AS screenNo,
  ss.screen_title AS screenTitle, ss.screen_type AS screenType, ss.bloom_level AS bloomLevel,
  ss.estimated_time_seconds AS estimatedTimeSeconds, ss.ost_text AS ostText, ss.vo_script AS voScript,
  ss.developer_notes AS developerNotes, ss.visual_design_notes AS visualDesignNotes,
  ss.image_generation_prompt AS imageGenerationPrompt, ss.image_alt_text AS imageAltText,
  ss.graphs_or_tables_prompt AS graphsOrTablesPrompt, ss.branching_logic_json AS branchingLogicJson,
  ss.media_placeholders_json AS mediaPlaceholdersJson, ss.accessibility_notes AS accessibilityNotes,
  ss.review_status AS reviewStatus, ss.gap_flag AS gapFlag, ss.version_no AS versionNo,
  ss.created_at AS createdAt, ss.updated_at AS updatedAt`;

const MODULE_ROW = `m.id AS mid, m.project_id AS m_projectId, m.module_no AS m_moduleNo, m.title AS m_title,
  m.description AS m_description, m.learning_objectives_json AS m_learningObjectivesJson,
  m.seat_time_minutes AS m_seatTimeMinutes, m.assessment_type AS m_assessmentType,
  m.created_at AS m_createdAt, m.updated_at AS m_updatedAt`;

const SPEC_JOIN = `v.id AS vid, v.project_id AS v_projectId, v.screen_id AS v_screenId, v.screen_type AS v_screenType,
  v.screen_title AS v_screenTitle, v.spec_json AS v_specJson, v.prompt_text AS v_promptText, v.status AS v_status,
  v.created_at AS v_createdAt, v.updated_at AS v_updatedAt,
  ${SCREEN_ROW},
  ${MODULE_ROW}`;

function mapScreenWithModule(row) {
  const gapFlag = row.gapFlag;
  const screen = {
    id: row.id,
    projectId: row.projectId,
    moduleId: row.moduleId,
    topicId: row.topicId,
    screenNo: row.screenNo,
    screenTitle: row.screenTitle,
    screenType: row.screenType,
    bloomLevel: row.bloomLevel,
    estimatedTimeSeconds: row.estimatedTimeSeconds,
    ostText: row.ostText,
    voScript: row.voScript,
    developerNotes: row.developerNotes,
    visualDesignNotes: row.visualDesignNotes,
    imageGenerationPrompt: row.imageGenerationPrompt,
    imageAltText: row.imageAltText,
    graphsOrTablesPrompt: row.graphsOrTablesPrompt,
    branchingLogicJson: row.branchingLogicJson,
    mediaPlaceholdersJson: row.mediaPlaceholdersJson,
    accessibilityNotes: row.accessibilityNotes,
    reviewStatus: row.reviewStatus,
    gapFlag: gapFlag === 1 || gapFlag === true,
    versionNo: row.versionNo,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
  const module =
    row.mid != null
      ? {
          id: row.mid,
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
  return { ...screen, module };
}

function mapSpecExport(row) {
  return {
    id: row.vid,
    projectId: row.v_projectId,
    screenId: row.v_screenId,
    screenType: row.v_screenType,
    screenTitle: row.v_screenTitle,
    specJson: row.v_specJson,
    promptText: row.v_promptText,
    status: row.v_status,
    createdAt: row.v_createdAt,
    updatedAt: row.v_updatedAt,
    screen: mapScreenWithModule(row),
  };
}

function parseScreenNoParts(screenNo) {
  const raw = String(screenNo || '').trim();
  const match = raw.match(/^(\d+)(?:\.(\d+))?$/);
  if (!match) return { major: Number.MAX_SAFE_INTEGER, minor: Number.MAX_SAFE_INTEGER, raw };
  return {
    major: parseInt(match[1], 10),
    minor: match[2] == null ? 0 : parseInt(match[2], 10),
    raw,
  };
}

function sortByScreenNoAsc(a, b) {
  const ap = parseScreenNoParts(a?.screen?.screenNo ?? a?.screenNo);
  const bp = parseScreenNoParts(b?.screen?.screenNo ?? b?.screenNo);
  if (ap.major !== bp.major) return ap.major - bp.major;
  if (ap.minor !== bp.minor) return ap.minor - bp.minor;
  return ap.raw.localeCompare(bp.raw);
}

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

function pickBrandingOverride(raw = {}) {
  if (!raw || typeof raw !== 'object') return {};
  const out = {};
  const keys = [
    'logoPath',
    'logoPlacement',
    'primaryColor',
    'secondaryColor',
    'accentColor',
    'textColor',
    'headerColor',
    'backgroundPreference',
    'primaryFont',
    'secondaryFont',
    'headingFontSize',
    'subheadingFontSize',
    'bodyFontSize',
    'designPhilosophy',
    'imageryStyle',
    'characterStyle',
    'brandGuidelinesPath',
  ];
  for (const k of keys) {
    if (raw[k] !== undefined) out[k] = raw[k];
  }
  return out;
}

router.post('/idd-docx', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const idd = await queryOne(
      `SELECT id, project_id AS projectId, version_no AS versionNo, project_overview AS projectOverview,
              learning_architecture AS learningArchitecture, instructional_strategy AS instructionalStrategy,
              learner_journey_map_json AS learnerJourneyMapJson, assessment_blueprint_json AS assessmentBlueprintJson,
              content_gap_report_json AS contentGapReportJson, sme_client_register_json AS smeClientRegisterJson,
              accessibility_localization AS accessibilityLocalization, technical_delivery_notes AS technicalDeliveryNotes,
              ai_generated AS aiGenerated, created_by AS createdBy, created_at AS createdAt, updated_at AS updatedAt
       FROM IddDocument WHERE project_id = ? ORDER BY version_no DESC LIMIT 1`,
      [projectId]
    );
    if (!idd) return res.status(404).json({ error: 'IDD not found' });
    const project = await queryOne(`SELECT id, title FROM Project WHERE id = ?`, [projectId]);
    const { filePath, filename } = await exportService.exportIddDocx(idd, project.title);
    await execute(
      `INSERT INTO Export (project_id, export_type, file_path, version_no, created_by)
       VALUES (?, 'idd_docx', ?, ?, ?)`,
      [projectId, filePath, idd.versionNo, req.user.id]
    );
    return res.json({ filename, path: filePath });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/mockups-docx', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const [screenRows, specRows] = await Promise.all([
      query(
        `SELECT ${SCREEN_ROW}, ${MODULE_ROW}
         FROM StoryboardScreen ss
         LEFT JOIN Module m ON m.id = ss.module_id
         WHERE ss.project_id = ?
         ORDER BY ss.screen_no ASC`,
        [projectId]
      ),
      query(
        `SELECT ${SPEC_JOIN}
         FROM VisualMockupSpec v
         LEFT JOIN StoryboardScreen ss ON ss.id = v.screen_id
         LEFT JOIN Module m ON m.id = ss.module_id
         WHERE v.project_id = ?`,
        [projectId]
      ),
    ]);
    const screens = screenRows.map(mapScreenWithModule);
    if (!screens.length) return res.status(404).json({ error: 'No storyboard screens found for this project.' });

    const specs = specRows.map(mapSpecExport);
    const specByScreenId = new Map(specs.map((s) => [s.screenId, s]));
    const allSpecs = screens.map((screen) => {
      const spec = specByScreenId.get(screen.id);
      return (
        spec || {
          id: `fallback-${screen.id}`,
          projectId,
          screenId: screen.id,
          screenType: screen.screenType,
          screenTitle: screen.screenTitle,
          specJson: null,
          promptText: null,
          status: 'pending',
          screen,
        }
      );
    });
    allSpecs.sort(sortByScreenNoAsc);

    const project = await queryOne(`SELECT id, title FROM Project WHERE id = ?`, [projectId]);
    const { filePath, filename } = await exportService.exportMockupsDocx(allSpecs, project.title);
    const exp = await execute(
      `INSERT INTO Export (project_id, export_type, file_path, version_no, created_by)
       VALUES (?, 'mockups_docx', ?, 1, ?)`,
      [projectId, filePath, req.user.id]
    );
    return res.json({ filename, path: filePath, exportId: exp.insertId });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/mockups-pptx', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const [screenRows, specRows, project, branding] = await Promise.all([
      query(
        `SELECT ${SCREEN_ROW}, ${MODULE_ROW}
         FROM StoryboardScreen ss
         LEFT JOIN Module m ON m.id = ss.module_id
         WHERE ss.project_id = ?
         ORDER BY ss.screen_no ASC`,
        [projectId]
      ),
      query(
        `SELECT ${SPEC_JOIN}
         FROM VisualMockupSpec v
         LEFT JOIN StoryboardScreen ss ON ss.id = v.screen_id
         LEFT JOIN Module m ON m.id = ss.module_id
         WHERE v.project_id = ?`,
        [projectId]
      ),
      queryOne(`SELECT id, title FROM Project WHERE id = ?`, [projectId]),
      queryOne(
        `SELECT id, project_id AS projectId, logo_path AS logoPath, logo_placement AS logoPlacement,
                primary_color AS primaryColor, secondary_color AS secondaryColor, accent_color AS accentColor,
                text_color AS textColor, header_color AS headerColor, background_preference AS backgroundPreference,
                primary_font AS primaryFont, secondary_font AS secondaryFont, heading_font_size AS headingFontSize,
                subheading_font_size AS subheadingFontSize, body_font_size AS bodyFontSize,
                design_philosophy AS designPhilosophy, imagery_style AS imageryStyle, character_style AS characterStyle,
                brand_guidelines_path AS brandGuidelinesPath, created_at AS createdAt, updated_at AS updatedAt
         FROM BrandingProfile WHERE project_id = ? LIMIT 1`,
        [projectId]
      ),
    ]);
    if (!screenRows.length) return res.status(404).json({ error: 'No storyboard screens found for this project.' });

    const screens = screenRows.map(mapScreenWithModule);
    const specs = specRows.map(mapSpecExport);
    const specByScreenId = new Map(specs.map((s) => [s.screenId, s]));
    const allSpecs = screens.map((screen) => {
      const spec = specByScreenId.get(screen.id);
      return (
        spec || {
          id: `fallback-${screen.id}`,
          projectId,
          screenId: screen.id,
          screenType: screen.screenType,
          screenTitle: screen.screenTitle,
          specJson: null,
          promptText: null,
          status: 'pending',
          screen,
        }
      );
    });
    allSpecs.sort(sortByScreenNoAsc);

    const brandingData = {
      ...(branding || {}),
      ...pickBrandingOverride(req.body?.brandingOverride),
    };
    const { filePath, filename } = await exportService.exportMockupsPptx(
      allSpecs,
      project.title,
      brandingData
    );
    const exp = await execute(
      `INSERT INTO Export (project_id, export_type, file_path, version_no, created_by)
       VALUES (?, 'mockups_pptx', ?, 1, ?)`,
      [projectId, filePath, req.user.id]
    );
    return res.json({ filename, path: filePath, exportId: exp.insertId });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/mockups-pptx-debug', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const [screenRows, specRows, project, branding] = await Promise.all([
      query(
        `SELECT ${SCREEN_ROW}, ${MODULE_ROW}
         FROM StoryboardScreen ss
         LEFT JOIN Module m ON m.id = ss.module_id
         WHERE ss.project_id = ?
         ORDER BY ss.screen_no ASC`,
        [projectId]
      ),
      query(
        `SELECT ${SPEC_JOIN}
         FROM VisualMockupSpec v
         LEFT JOIN StoryboardScreen ss ON ss.id = v.screen_id
         LEFT JOIN Module m ON m.id = ss.module_id
         WHERE v.project_id = ?`,
        [projectId]
      ),
      queryOne(`SELECT id, title FROM Project WHERE id = ?`, [projectId]),
      queryOne(
        `SELECT id, project_id AS projectId, logo_path AS logoPath, logo_placement AS logoPlacement,
                primary_color AS primaryColor, secondary_color AS secondaryColor, accent_color AS accentColor,
                text_color AS textColor, header_color AS headerColor, background_preference AS backgroundPreference,
                primary_font AS primaryFont, secondary_font AS secondaryFont, heading_font_size AS headingFontSize,
                subheading_font_size AS subheadingFontSize, body_font_size AS bodyFontSize,
                design_philosophy AS designPhilosophy, imagery_style AS imageryStyle, character_style AS characterStyle,
                brand_guidelines_path AS brandGuidelinesPath, created_at AS createdAt, updated_at AS updatedAt
         FROM BrandingProfile WHERE project_id = ? LIMIT 1`,
        [projectId]
      ),
    ]);

    if (!screenRows.length) {
      return res.status(404).json({ error: 'No storyboard screens found for this project.' });
    }

    const screens = screenRows.map(mapScreenWithModule);
    const specs = specRows.map(mapSpecExport);
    const specByScreenId = new Map(specs.map((s) => [s.screenId, s]));
    const allSpecs = screens
      .map((screen) => {
        const spec = specByScreenId.get(screen.id);
        return (
          spec || {
            id: `fallback-${screen.id}`,
            projectId,
            screenId: screen.id,
            screenType: screen.screenType,
            screenTitle: screen.screenTitle,
            specJson: null,
            promptText: null,
            status: 'pending',
            screen,
          }
        );
      })
      .sort(sortByScreenNoAsc);

    const debugMeta = {
      projectId,
      storyboardCount: screens.length,
      specCount: specs.length,
      mergedCount: allSpecs.length,
      sequence: allSpecs.map((s, idx) => ({
        index: idx + 1,
        screenId: s.screen?.id ?? s.screenId,
        screenNo: s.screen?.screenNo ?? null,
        screenType: s.screen?.screenType ?? s.screenType ?? null,
        screenTitle: s.screen?.screenTitle ?? s.screenTitle ?? null,
        specStatus: s.status ?? null,
      })),
    };

    try {
      const brandingData = {
        ...(branding || {}),
        ...pickBrandingOverride(req.body?.brandingOverride),
      };
      const startedAt = Date.now();
      const result = await exportService.exportMockupsPptx(allSpecs, project?.title || 'Project', brandingData);
      return res.json({
        ok: true,
        message: 'PPT export render completed in debug mode.',
        elapsedMs: Date.now() - startedAt,
        filePath: result.filePath,
        filename: result.filename,
        ...debugMeta,
      });
    } catch (err) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'PPT export failed',
        stack: err?.stack || null,
        name: err?.name || null,
        ...debugMeta,
      });
    }
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err?.message || 'PPT debug route failed',
      stack: err?.stack || null,
      name: err?.name || null,
    });
  }
});

router.post('/storyboard-docx', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const screens = await query(
      `SELECT id, project_id AS projectId, module_id AS moduleId, topic_id AS topicId, screen_no AS screenNo,
              screen_title AS screenTitle, screen_type AS screenType, bloom_level AS bloomLevel,
              estimated_time_seconds AS estimatedTimeSeconds, ost_text AS ostText, vo_script AS voScript,
              developer_notes AS developerNotes, visual_design_notes AS visualDesignNotes,
              image_generation_prompt AS imageGenerationPrompt, image_alt_text AS imageAltText,
              graphs_or_tables_prompt AS graphsOrTablesPrompt, branching_logic_json AS branchingLogicJson,
              media_placeholders_json AS mediaPlaceholdersJson, accessibility_notes AS accessibilityNotes,
              review_status AS reviewStatus, gap_flag AS gapFlag, version_no AS versionNo,
              created_at AS createdAt, updated_at AS updatedAt
       FROM StoryboardScreen WHERE project_id = ? ORDER BY screen_no ASC`,
      [projectId]
    );
    if (!screens.length) return res.status(404).json({ error: 'Storyboard not found' });
    const project = await queryOne(`SELECT id, title FROM Project WHERE id = ?`, [projectId]);
    const { filePath, filename } = await exportService.exportStoryboardDocx(screens, project.title);
    await execute(
      `INSERT INTO Export (project_id, export_type, file_path, version_no, created_by)
       VALUES (?, 'storyboard_docx', ?, 1, ?)`,
      [projectId, filePath, req.user.id]
    );
    return res.json({ filename, path: filePath });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const exports = await query(
      `SELECT e.id, e.project_id AS projectId, e.export_type AS exportType, e.file_path AS filePath,
              e.version_no AS versionNo, e.created_by AS createdBy, e.created_at AS createdAt, e.updated_at AS updatedAt,
              u.full_name AS creatorName
       FROM Export e
       INNER JOIN User u ON u.id = e.created_by
       WHERE e.project_id = ?
       ORDER BY e.created_at DESC`,
      [projectId]
    );
    const out = exports.map(({ creatorName, ...row }) => ({
      ...row,
      creator: { fullName: creatorName },
    }));
    return res.json(out);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/download/:exportId', async (req, res) => {
  try {
    const exportId = parseInt(req.params.exportId, 10);
    const exp = await queryOne(
      `SELECT e.id, e.file_path AS filePath, e.project_id AS projectId, p.created_by AS projectCreatedBy
       FROM Export e
       INNER JOIN Project p ON p.id = e.project_id
       WHERE e.id = ?`,
      [exportId]
    );
    if (!exp || exp.projectCreatedBy !== req.user.id) {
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
