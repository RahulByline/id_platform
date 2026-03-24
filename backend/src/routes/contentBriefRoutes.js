import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { query, queryOne, execute } from '../lib/db.js';
import * as aiService from '../services/aiService.js';
import { logger } from '../utils/logger.js';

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

const BRIEF_SELECT = `id, project_id AS projectId, topic_summary AS topicSummary, key_themes_json AS keyThemesJson,
  complexity_level AS complexityLevel, seat_time_estimate AS seatTimeEstimate, structural_assessment AS structuralAssessment,
  identified_gaps_json AS identifiedGapsJson, sme_dependency_flags_json AS smeDependencyFlagsJson, tone_style AS toneStyle,
  ai_generated AS aiGenerated, version_no AS versionNo, created_by AS createdBy, created_at AS createdAt, updated_at AS updatedAt`;

router.post('/analyze-content', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const contents = await query(
      `SELECT ec.id, ec.file_id AS fileId, ec.source_label AS sourceLabel, ec.source_type AS sourceType,
              ec.section_reference AS sectionReference, ec.extracted_text AS extractedText, ec.sequence_no AS sequenceNo,
              ec.created_at AS createdAt, ec.updated_at AS updatedAt,
              uf.original_name AS file_originalName
       FROM ExtractedContent ec
       INNER JOIN UploadedFile uf ON uf.id = ec.file_id
       WHERE uf.project_id = ?
       ORDER BY ec.file_id ASC, ec.sequence_no ASC`,
      [projectId]
    );

    const corpusText = contents.map((c) => c.extractedText).join('\n\n');
    const fileNames = [...new Set(contents.map((c) => c.file_originalName).filter(Boolean))];

    if (!corpusText.trim()) {
      return res.status(400).json({ error: 'No content to analyze. Upload and parse files first.' });
    }

    const prompt = aiService.buildContentBriefPrompt(corpusText, fileNames);
    let json;
    let rawText;
    try {
      const result = await aiService.generateContent(prompt, {}, 'content_brief', { temperature: 0.5 });
      json = result.json;
      rawText = result.text;
    } catch (aiErr) {
      logger.error('Content analysis AI error:', aiErr.message);
      const msg = aiErr.message?.includes('aborted')
        ? 'AI request timed out. Try again.'
        : aiErr.message || 'AI analysis failed';
      return res.status(500).json({ error: msg });
    }

    const brief = json || {};
    if (!brief.topicSummary && rawText) {
      brief.topicSummary = String(rawText).slice(0, 2000);
    }
    const ins = await execute(
      `INSERT INTO ContentBrief (
        project_id, topic_summary, key_themes_json, complexity_level, seat_time_estimate, structural_assessment,
        identified_gaps_json, sme_dependency_flags_json, tone_style, ai_generated, version_no
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1)`,
      [
        projectId,
        brief.topicSummary ?? null,
        JSON.stringify(brief.keyThemes || []),
        brief.complexityLevel ?? null,
        brief.seatTimeEstimate ?? null,
        brief.structuralAssessment ?? null,
        JSON.stringify(brief.identifiedGaps || []),
        JSON.stringify(brief.smeDependencyFlags || []),
        brief.toneStyle ?? null,
      ]
    );

    await execute(
      `UPDATE Project SET ai_content_brief_status = 'generated', current_stage = 'pre' WHERE id = ?`,
      [projectId]
    );

    const record = await queryOne(`SELECT ${BRIEF_SELECT} FROM ContentBrief WHERE id = ?`, [ins.insertId]);
    return res.json(record);
  } catch (err) {
    logger.error('Content analysis error:', err.message);
    return res.status(500).json({ error: err.message || 'AI analysis failed' });
  }
});

router.get('/content-brief', async (req, res) => {
  try {
    const projectId = parseInt(req.params.id, 10);
    const brief = await queryOne(
      `SELECT ${BRIEF_SELECT} FROM ContentBrief WHERE project_id = ? ORDER BY version_no DESC LIMIT 1`,
      [projectId]
    );
    if (!brief) return res.status(404).json({ error: 'Content brief not found' });
    return res.json(brief);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put(
  '/content-brief',
  [
    body('topicSummary').optional().trim(),
    body('keyThemesJson').optional(),
    body('complexityLevel').optional().trim(),
    body('seatTimeEstimate').optional().trim(),
    body('structuralAssessment').optional().trim(),
    body('identifiedGapsJson').optional(),
    body('smeDependencyFlagsJson').optional(),
    body('toneStyle').optional().trim(),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
      const projectId = parseInt(req.params.id, 10);
      const existing = await queryOne(
        `SELECT version_no AS versionNo, key_themes_json AS keyThemesJson,
                identified_gaps_json AS identifiedGapsJson, sme_dependency_flags_json AS smeDependencyFlagsJson
         FROM ContentBrief WHERE project_id = ? ORDER BY version_no DESC LIMIT 1`,
        [projectId]
      );
      const versionNo = (existing?.versionNo || 0) + 1;
      const data = {
        projectId,
        versionNo,
        aiGenerated: false,
        topicSummary: req.body.topicSummary,
        keyThemesJson: req.body.keyThemesJson
          ? JSON.stringify(req.body.keyThemesJson)
          : existing?.keyThemesJson,
        complexityLevel: req.body.complexityLevel,
        seatTimeEstimate: req.body.seatTimeEstimate,
        structuralAssessment: req.body.structuralAssessment,
        identifiedGapsJson: req.body.identifiedGapsJson
          ? JSON.stringify(req.body.identifiedGapsJson)
          : existing?.identifiedGapsJson,
        smeDependencyFlagsJson: req.body.smeDependencyFlagsJson
          ? JSON.stringify(req.body.smeDependencyFlagsJson)
          : existing?.smeDependencyFlagsJson,
        toneStyle: req.body.toneStyle,
      };
      const ins = await execute(
        `INSERT INTO ContentBrief (
          project_id, topic_summary, key_themes_json, complexity_level, seat_time_estimate, structural_assessment,
          identified_gaps_json, sme_dependency_flags_json, tone_style, ai_generated, version_no
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
        [
          data.projectId,
          data.topicSummary ?? null,
          data.keyThemesJson,
          data.complexityLevel ?? null,
          data.seatTimeEstimate ?? null,
          data.structuralAssessment ?? null,
          data.identifiedGapsJson,
          data.smeDependencyFlagsJson,
          data.toneStyle ?? null,
          data.versionNo,
        ]
      );
      const brief = await queryOne(`SELECT ${BRIEF_SELECT} FROM ContentBrief WHERE id = ?`, [ins.insertId]);
      return res.json(brief);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }
);

export default router;
