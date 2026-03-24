import { validationResult } from 'express-validator';
import { query, queryOne, execute } from '../lib/db.js';

const PROJECT_SELECT = `p.id, p.organization_id AS organizationId, p.created_by AS createdBy, p.title, p.description, p.status,
  p.current_stage AS currentStage, p.primary_language AS primaryLanguage, p.locale_region AS localeRegion,
  p.ai_content_brief_status AS aiContentBriefStatus, p.upload_guidelines AS uploadGuidelines,
  p.required_data AS requiredData, p.created_at AS createdAt, p.updated_at AS updatedAt`;

export async function list(req, res) {
  try {
    const { status, stage, search } = req.query;
    const params = [req.user.id];
    let where = `p.created_by = ?`;
    if (status) {
      where += ' AND p.status = ?';
      params.push(status);
    }
    if (stage) {
      where += ' AND p.current_stage = ?';
      params.push(stage);
    }
    if (search && String(search).trim()) {
      const q = `%${String(search).trim()}%`;
      where += ' AND (p.title LIKE ? OR p.description LIKE ?)';
      params.push(q, q);
    }
    const rows = await query(
      `SELECT ${PROJECT_SELECT},
        (SELECT COUNT(*) FROM UploadedFile uf WHERE uf.project_id = p.id) AS uploadedFilesCount
       FROM Project p WHERE ${where} ORDER BY p.updated_at DESC`,
      params
    );
    const projects = rows.map(({ uploadedFilesCount, ...p }) => ({
      ...p,
      _count: { uploadedFiles: Number(uploadedFilesCount) || 0 },
    }));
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
    const result = await execute(
      `INSERT INTO Project (title, description, organization_id, created_by)
       VALUES (?, ?, ?, ?)`,
      [title, description || null, organizationId ? parseInt(organizationId, 10) : null, req.user.id]
    );
    const project = await queryOne(`SELECT ${PROJECT_SELECT} FROM Project p WHERE p.id = ?`, [result.insertId]);
    return res.status(201).json(project);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

async function loadProjectDetail(id, userId) {
  const project = await queryOne(
    `SELECT ${PROJECT_SELECT} FROM Project p WHERE p.id = ? AND p.created_by = ?`,
    [id, userId]
  );
  if (!project) return null;

  const uploadedFiles = await query(
    `SELECT id, project_id AS projectId, original_name AS originalName, stored_name AS storedName,
            file_type AS fileType, mime_type AS mimeType, file_size AS fileSize, storage_path AS storagePath,
            extracted_text_path AS extractedTextPath, upload_status AS uploadStatus,
            created_at AS createdAt, updated_at AS updatedAt
     FROM UploadedFile WHERE project_id = ? ORDER BY created_at DESC`,
    [id]
  );

  const contentBriefRows = await query(
    `SELECT id, project_id AS projectId, topic_summary AS topicSummary, key_themes_json AS keyThemesJson,
            complexity_level AS complexityLevel, seat_time_estimate AS seatTimeEstimate,
            structural_assessment AS structuralAssessment, identified_gaps_json AS identifiedGapsJson,
            sme_dependency_flags_json AS smeDependencyFlagsJson, tone_style AS toneStyle,
            ai_generated AS aiGenerated, version_no AS versionNo, created_by AS createdBy,
            created_at AS createdAt, updated_at AS updatedAt
     FROM ContentBrief WHERE project_id = ? ORDER BY version_no DESC LIMIT 1`,
    [id]
  );

  const paramRows = await query(
    `SELECT id, project_id AS projectId, target_audience AS targetAudience, training_function AS trainingFunction,
            client_information_json AS clientInformationJson, nature_of_business AS natureOfBusiness,
            learning_objectives_json AS learningObjectivesJson, expected_final_output_json AS expectedFinalOutputJson,
            instructional_treatment_json AS instructionalTreatmentJson,
            instructional_methodologies_json AS instructionalMethodologiesJson,
            duration_seat_time_json AS durationSeatTimeJson, assessment_strategy_json AS assessmentStrategyJson,
            language_json AS languageJson, region_locale_json AS regionLocaleJson,
            ai_generated_flags_json AS aiGeneratedFlagsJson, version_no AS versionNo,
            created_at AS createdAt, updated_at AS updatedAt
     FROM ProjectParameter WHERE project_id = ? ORDER BY version_no DESC LIMIT 1`,
    [id]
  );

  const moduleRows = await query(
    `SELECT id, project_id AS projectId, module_no AS moduleNo, title, description,
            learning_objectives_json AS learningObjectivesJson, seat_time_minutes AS seatTimeMinutes,
            assessment_type AS assessmentType, created_at AS createdAt, updated_at AS updatedAt
     FROM Module WHERE project_id = ? ORDER BY module_no ASC`,
    [id]
  );

  const moduleIds = moduleRows.map((m) => m.id);
  let topicsByModule = new Map();
  if (moduleIds.length) {
    const placeholders = moduleIds.map(() => '?').join(',');
    const allTopics = await query(
      `SELECT id, module_id AS moduleId, topic_no AS topicNo, title, key_learning_points_json AS keyLearningPointsJson,
              suggested_activity AS suggestedActivity, source_reference AS sourceReference,
              gap_flags_json AS gapFlagsJson, created_at AS createdAt, updated_at AS updatedAt
       FROM Topic WHERE module_id IN (${placeholders}) ORDER BY topic_no ASC`,
      moduleIds
    );
    for (const t of allTopics) {
      if (!topicsByModule.has(t.moduleId)) topicsByModule.set(t.moduleId, []);
      topicsByModule.get(t.moduleId).push(t);
    }
  }
  for (const m of moduleRows) {
    m.topics = topicsByModule.get(m.id) || [];
  }

  const iddRows = await query(
    `SELECT id, project_id AS projectId, version_no AS versionNo, project_overview AS projectOverview,
            learning_architecture AS learningArchitecture, instructional_strategy AS instructionalStrategy,
            learner_journey_map_json AS learnerJourneyMapJson, assessment_blueprint_json AS assessmentBlueprintJson,
            content_gap_report_json AS contentGapReportJson, sme_client_register_json AS smeClientRegisterJson,
            accessibility_localization AS accessibilityLocalization, technical_delivery_notes AS technicalDeliveryNotes,
            ai_generated AS aiGenerated, created_by AS createdBy, created_at AS createdAt, updated_at AS updatedAt
     FROM IddDocument WHERE project_id = ? ORDER BY version_no DESC LIMIT 1`,
    [id]
  );

  const storyboardScreens = await query(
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
    [id]
  );

  const brandingRows = await query(
    `SELECT id, project_id AS projectId, logo_path AS logoPath, logo_placement AS logoPlacement,
            primary_color AS primaryColor, secondary_color AS secondaryColor, accent_color AS accentColor,
            text_color AS textColor, header_color AS headerColor, background_preference AS backgroundPreference,
            primary_font AS primaryFont, secondary_font AS secondaryFont, heading_font_size AS headingFontSize,
            subheading_font_size AS subheadingFontSize, body_font_size AS bodyFontSize,
            design_philosophy AS designPhilosophy, imagery_style AS imageryStyle, character_style AS characterStyle,
            brand_guidelines_path AS brandGuidelinesPath, created_at AS createdAt, updated_at AS updatedAt
     FROM BrandingProfile WHERE project_id = ? LIMIT 1`,
    [id]
  );

  project.uploadedFiles = uploadedFiles;
  project.contentBriefs = contentBriefRows;
  project.projectParameters = paramRows;
  project.modules = moduleRows;
  project.iddDocuments = iddRows;
  project.storyboardScreens = storyboardScreens;
  project.brandingProfiles = brandingRows;
  return project;
}

export async function getById(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    const project = await loadProjectDetail(id, req.user.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    return res.json(project);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

export async function update(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = await queryOne(
      `SELECT id FROM Project WHERE id = ? AND created_by = ?`,
      [id, req.user.id]
    );
    if (!existing) return res.status(404).json({ error: 'Project not found' });
    const { title, description, status, currentStage, primaryLanguage, localeRegion, uploadGuidelines, requiredData } = req.body;
    const sets = [];
    const vals = [];
    if (title) {
      sets.push('title = ?');
      vals.push(title);
    }
    if (description !== undefined) {
      sets.push('description = ?');
      vals.push(description);
    }
    if (status) {
      sets.push('status = ?');
      vals.push(status);
    }
    if (currentStage) {
      sets.push('current_stage = ?');
      vals.push(currentStage);
    }
    if (primaryLanguage) {
      sets.push('primary_language = ?');
      vals.push(primaryLanguage);
    }
    if (localeRegion !== undefined) {
      sets.push('locale_region = ?');
      vals.push(localeRegion);
    }
    if (uploadGuidelines !== undefined) {
      sets.push('upload_guidelines = ?');
      vals.push(uploadGuidelines || null);
    }
    if (requiredData !== undefined) {
      sets.push('required_data = ?');
      vals.push(requiredData || null);
    }
    if (sets.length) {
      vals.push(id);
      await execute(`UPDATE Project SET ${sets.join(', ')} WHERE id = ?`, vals);
    }
    const updated = await queryOne(`SELECT ${PROJECT_SELECT} FROM Project p WHERE p.id = ?`, [id]);
    return res.json(updated);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

export async function deleteProject(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = await queryOne(
      `SELECT id FROM Project WHERE id = ? AND created_by = ?`,
      [id, req.user.id]
    );
    if (!existing) return res.status(404).json({ error: 'Project not found' });
    await execute(`DELETE FROM Project WHERE id = ?`, [id]);
    return res.json({ message: 'Project deleted' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
