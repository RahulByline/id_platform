/**
 * Seed default roles, demo org, and users. Run from backend: npm run db:seed
 * Requires MYSQL_* env vars (see backend .env) and existing MySQL schema.
 */
import bcrypt from 'bcryptjs';
import { execute, queryOne, endPool } from '../src/lib/db.js';

async function main() {
  await execute(
    `INSERT INTO Role (name, description, is_active) VALUES ('admin', 'Full platform access', 1)
     ON DUPLICATE KEY UPDATE description = VALUES(description)`
  );
  await execute(
    `INSERT INTO Role (name, description, is_active) VALUES ('instructional_designer', 'Create and manage instructional design projects', 1)
     ON DUPLICATE KEY UPDATE description = VALUES(description)`
  );
  await execute(
    `INSERT INTO Role (name, description, is_active) VALUES ('reviewer', 'Review and approve project outputs', 1)
     ON DUPLICATE KEY UPDATE description = VALUES(description)`
  );

  console.log('Roles ensured.');

  await execute(
    `INSERT INTO Organization (id, name, industry, website_url, description)
     VALUES (1, 'Demo Organization', 'Education Technology', 'https://example.com', 'Demo organization for testing')
     ON DUPLICATE KEY UPDATE
       name = VALUES(name),
       industry = VALUES(industry),
       website_url = VALUES(website_url),
       description = VALUES(description)`
  );

  const adminRole = await queryOne(`SELECT id FROM Role WHERE name = 'admin'`);
  const designerRole = await queryOne(`SELECT id FROM Role WHERE name = 'instructional_designer'`);
  const passwordHash = await bcrypt.hash('Admin123!', 10);
  const designerHash = await bcrypt.hash('Designer123!', 10);

  await execute(
    `INSERT INTO User (full_name, email, password_hash, role_id, organization_id, is_active)
     VALUES ('Admin User', 'admin@example.com', ?, ?, 1, 1)
     ON DUPLICATE KEY UPDATE full_name = VALUES(full_name), role_id = VALUES(role_id), organization_id = VALUES(organization_id)`,
    [passwordHash, adminRole.id]
  );
  await execute(
    `INSERT INTO User (full_name, email, password_hash, role_id, organization_id, is_active)
     VALUES ('Instructional Designer', 'designer@example.com', ?, ?, 1, 1)
     ON DUPLICATE KEY UPDATE full_name = VALUES(full_name), role_id = VALUES(role_id), organization_id = VALUES(organization_id)`,
    [designerHash, designerRole.id]
  );

  console.log('Admin user: admin@example.com — password: Admin123!');
  console.log('Designer user: designer@example.com — password: Designer123!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await endPool();
  });
