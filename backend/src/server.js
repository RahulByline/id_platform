import app from './app.js';
import { config } from './config/index.js';
import { endPool } from './lib/db.js';
import {
  ensureRolePermissionsColumn,
  ensureAiUsageEventTable,
  ensureProjectBulkUploadColumns,
  ensureProjectGuidelineFileColumns,
  ensureUploadedFileUploadStatusColumn,
  ensureBrandingFontFileColumns,
} from './lib/ensureSchema.js';
import fs from 'fs/promises';

async function ensureDirs() {
  await fs.mkdir(config.upload?.dir || './uploads', { recursive: true });
  await fs.mkdir(config.export?.dir || './exports', { recursive: true });
}

async function main() {
  await ensureDirs();
  await ensureRolePermissionsColumn();
  await ensureAiUsageEventTable();
  await ensureProjectBulkUploadColumns();
  await ensureProjectGuidelineFileColumns();
  await ensureUploadedFileUploadStatusColumn();
  await ensureBrandingFontFileColumns();
  app.listen(config.port, () => {
    console.log(`Server running on http://localhost:${config.port}`);
  });
}

main().catch(async (err) => {
  console.error(err);
  await endPool();
  process.exit(1);
});
