import { execute, query } from './db.js';

function isDuplicateColumnError(err) {
  const msg = String(err?.message || '');
  return (
    err?.code === 'ER_DUP_FIELDNAME' ||
    err?.errno === 1060 ||
    msg.includes('Duplicate column') ||
    msg.includes('duplicate column name')
  );
}

/**
 * Older databases may lack Role.permissions_json (added after initial Prisma migrations).
 * Adds the column if missing so auth and admin routes can read/write it.
 */
export async function ensureRolePermissionsColumn() {
  let tableNames = ['Role', 'role'];
  try {
    const rows = await query(
      `SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('Role','role')`
    );
    if (rows?.length) {
      tableNames = rows.map((r) => r.TABLE_NAME);
    }
  } catch {
    /* fall back to trying Role / role */
  }

  for (const t of tableNames) {
    try {
      await execute(
        `ALTER TABLE \`${t}\` ADD COLUMN \`permissions_json\` LONGTEXT NULL`
      );
      console.log(`[db] Added column ${t}.permissions_json`);
      return;
    } catch (err) {
      if (isDuplicateColumnError(err)) return;
      if (err?.code === 'ER_NO_SUCH_TABLE' || err?.errno === 1146) continue;
      console.warn(`[db] ensureSchema (${t}.permissions_json):`, err.message);
      return;
    }
  }
}

/**
 * Stores per-request Gemini token counts from API usageMetadata (for billing analytics).
 */
export async function ensureAiUsageEventTable() {
  try {
    await execute(`
      CREATE TABLE IF NOT EXISTS AiUsageEvent (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        provider VARCHAR(50) NOT NULL,
        model VARCHAR(191) NOT NULL,
        prompt_tokens INT NULL,
        candidates_tokens INT NULL,
        total_tokens INT NULL,
        stage_name VARCHAR(100) NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_ai_usage_created (created_at),
        KEY idx_ai_usage_model (model)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
  } catch (e) {
    console.warn('[db] ensureAiUsageEventTable:', e.message);
  }
}

/**
 * Older databases may miss UploadedFile.upload_status after manual migrations.
 * Add it at startup so upload/list routes do not fail.
 */
export async function ensureUploadedFileUploadStatusColumn() {
  try {
    await execute(
      "ALTER TABLE `UploadedFile` ADD COLUMN `upload_status` VARCHAR(50) NOT NULL DEFAULT 'uploaded'"
    );
    console.log('[db] Added column UploadedFile.upload_status');
  } catch (err) {
    if (isDuplicateColumnError(err)) return;
    if (err?.code === 'ER_NO_SUCH_TABLE' || err?.errno === 1146) return;
    console.warn('[db] ensureSchema (UploadedFile.upload_status):', err?.message);
  }
}

/**
 * Stores upload-time analysis instructions at project level.
 */
export async function ensureProjectBulkUploadColumns() {
  try {
    await execute('ALTER TABLE `Project` ADD COLUMN `upload_guidelines` LONGTEXT NULL');
    console.log('[db] Added column Project.upload_guidelines');
  } catch (err) {
    if (!isDuplicateColumnError(err)) {
      if (err?.code !== 'ER_NO_SUCH_TABLE' && err?.errno !== 1146) {
        console.warn('[db] ensureSchema (Project.upload_guidelines):', err?.message);
      }
    }
  }
  try {
    await execute('ALTER TABLE `Project` ADD COLUMN `required_data` LONGTEXT NULL');
    console.log('[db] Added column Project.required_data');
  } catch (err) {
    if (!isDuplicateColumnError(err)) {
      if (err?.code !== 'ER_NO_SUCH_TABLE' && err?.errno !== 1146) {
        console.warn('[db] ensureSchema (Project.required_data):', err?.message);
      }
    }
  }
}

/**
 * Stores uploaded Stage-2 guideline files on Project.
 */
export async function ensureProjectGuidelineFileColumns() {
  const specs = [
    ['accessibility_guideline_path', 'LONGTEXT NULL'],
    ['accessibility_guideline_name', 'VARCHAR(255) NULL'],
    ['content_guideline_path', 'LONGTEXT NULL'],
    ['content_guideline_name', 'VARCHAR(255) NULL'],
  ];
  for (const [col, def] of specs) {
    try {
      await execute(`ALTER TABLE \`Project\` ADD COLUMN \`${col}\` ${def}`);
      console.log(`[db] Added column Project.${col}`);
    } catch (err) {
      if (!isDuplicateColumnError(err)) {
        if (err?.code !== 'ER_NO_SUCH_TABLE' && err?.errno !== 1146) {
          console.warn(`[db] ensureSchema (Project.${col}):`, err?.message);
        }
      }
    }
  }
}

/**
 * Stores uploaded branding font files on BrandingProfile.
 */
export async function ensureBrandingFontFileColumns() {
  const specs = [
    ['primary_font_path', 'LONGTEXT NULL'],
    ['primary_font_file_name', 'VARCHAR(255) NULL'],
  ];
  for (const [col, def] of specs) {
    try {
      await execute(`ALTER TABLE \`BrandingProfile\` ADD COLUMN \`${col}\` ${def}`);
      console.log(`[db] Added column BrandingProfile.${col}`);
    } catch (err) {
      if (!isDuplicateColumnError(err)) {
        if (err?.code !== 'ER_NO_SUCH_TABLE' && err?.errno !== 1146) {
          console.warn(`[db] ensureSchema (BrandingProfile.${col}):`, err?.message);
        }
      }
    }
  }
}
