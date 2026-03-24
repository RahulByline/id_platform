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
