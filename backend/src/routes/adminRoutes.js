import { Router } from 'express';
import { query, queryOne, execute, isDuplicateKeyError } from '../lib/db.js';
import { requireRole } from '../middleware/auth.js';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config/index.js';
import {
  getDefaultRolePermissions,
  parseRolePermissions,
  serializeRolePermissions,
} from '../utils/permissions.js';
import { estimateGeminiCostUsd } from '../utils/geminiPricing.js';

const router = Router();

router.use(requireRole('admin'));

function toRoleResponse(role) {
  return {
    ...role,
    permissions: parseRolePermissions(role),
  };
}

const orgLogoUpload = multer({
  storage: multer.diskStorage({
    destination: async (req, file, cb) => {
      const orgId = parseInt(req.params.id, 10);
      const dir = path.join(config.upload.dir, `organization_${orgId}`);
      await fs.mkdir(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.png';
      cb(null, `${uuidv4()}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowed = ['.png', '.jpg', '.jpeg', '.webp', '.svg'];
    if (!allowed.includes(ext)) return cb(new Error(`Logo file type ${ext} not allowed`));
    cb(null, true);
  },
});

router.get('/users', async (req, res) => {
  try {
    const rows = await query(
      `SELECT u.id, u.full_name AS fullName, u.email, u.password_hash AS passwordHash, u.role_id AS roleId,
              u.organization_id AS organizationId, u.is_active AS isActive, u.created_at AS createdAt, u.updated_at AS updatedAt,
              r.id AS r_id, r.name AS r_name, r.description AS r_description, r.is_active AS r_is_active,
              r.permissions_json AS r_permissions_json, r.createdAt AS r_createdAt, r.updatedAt AS r_updatedAt,
              o.id AS o_id, o.name AS o_name, o.industry AS o_industry, o.website_url AS o_websiteUrl,
              o.linkedin_url AS o_linkedinUrl, o.description AS o_description, o.logo_path AS o_logoPath,
              o.createdAt AS o_createdAt, o.updatedAt AS o_updatedAt
       FROM User u
       INNER JOIN Role r ON r.id = u.role_id
       LEFT JOIN Organization o ON o.id = u.organization_id
       ORDER BY u.created_at DESC`
    );
    const users = rows.map((row) => {
      const { passwordHash, ...u } = {
        id: row.id,
        fullName: row.fullName,
        email: row.email,
        passwordHash: row.passwordHash,
        roleId: row.roleId,
        organizationId: row.organizationId,
        isActive: Boolean(row.isActive),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        role: {
          id: row.r_id,
          name: row.r_name,
          description: row.r_description,
          isActive: Boolean(row.r_is_active),
          permissionsJson: row.r_permissions_json,
          createdAt: row.r_createdAt,
          updatedAt: row.r_updatedAt,
        },
        organization: row.o_id
          ? {
              id: row.o_id,
              name: row.o_name,
              industry: row.o_industry,
              websiteUrl: row.o_websiteUrl,
              linkedinUrl: row.o_linkedinUrl,
              description: row.o_description,
              logoPath: row.o_logoPath,
              createdAt: row.o_createdAt,
              updatedAt: row.o_updatedAt,
            }
          : null,
      };
      return {
        ...u,
        role: toRoleResponse(u.role),
      };
    });
    const sanitized = users.map(({ passwordHash: _p, ...rest }) => rest);
    return res.json(sanitized);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/roles', async (req, res) => {
  try {
    const roles = await query(
      `SELECT id, name, description, is_active AS isActive, permissions_json AS permissionsJson,
              createdAt, updatedAt
       FROM Role ORDER BY is_active DESC, name ASC`
    );
    return res.json(roles.map(toRoleResponse));
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/roles', async (req, res) => {
  try {
    const { name, description } = req.body || {};
    const roleName = typeof name === 'string' ? name.trim() : '';
    const roleDescription = typeof description === 'string' ? description.trim() : null;

    if (!roleName) return res.status(400).json({ error: 'Role name is required' });
    if (roleName.length > 50) return res.status(400).json({ error: 'Role name is too long' });
    if (roleDescription && roleDescription.length > 255)
      return res.status(400).json({ error: 'Role description is too long' });

    try {
      const ins = await execute(
        `INSERT INTO Role (name, description, is_active, permissions_json)
         VALUES (?, ?, 1, ?)`,
        [
          roleName,
          roleDescription || null,
          serializeRolePermissions(getDefaultRolePermissions(roleName), roleName),
        ]
      );
      const role = await queryOne(
        `SELECT id, name, description, is_active AS isActive, permissions_json AS permissionsJson,
                createdAt, updatedAt FROM Role WHERE id = ?`,
        [ins.insertId]
      );
      return res.status(201).json(toRoleResponse(role));
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        return res.status(409).json({ error: 'Role already exists' });
      }
      throw err;
    }
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/roles/:id/access', async (req, res) => {
  try {
    const roleId = parseInt(req.params.id, 10);
    const { isActive } = req.body || {};
    if (!Number.isFinite(roleId)) return res.status(400).json({ error: 'Invalid role id' });
    if (typeof isActive !== 'boolean') return res.status(400).json({ error: 'isActive must be boolean' });

    const role = await queryOne(`SELECT id, name FROM Role WHERE id = ?`, [roleId]);
    if (!role) return res.status(404).json({ error: 'Role not found' });
    if (role.name === 'admin' && !isActive) {
      return res.status(400).json({ error: 'Admin role cannot be disabled' });
    }

    await execute(`UPDATE Role SET is_active = ? WHERE id = ?`, [isActive ? 1 : 0, roleId]);
    const updated = await queryOne(
      `SELECT id, name, description, is_active AS isActive, permissions_json AS permissionsJson,
              createdAt, updatedAt FROM Role WHERE id = ?`,
      [roleId]
    );
    return res.json(toRoleResponse(updated));
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/roles/:id/permissions', async (req, res) => {
  try {
    const roleId = parseInt(req.params.id, 10);
    const { permissions } = req.body || {};
    if (!Number.isFinite(roleId)) return res.status(400).json({ error: 'Invalid role id' });
    if (!permissions || typeof permissions !== 'object') {
      return res.status(400).json({ error: 'permissions object is required' });
    }

    const role = await queryOne(`SELECT id, name FROM Role WHERE id = ?`, [roleId]);
    if (!role) return res.status(404).json({ error: 'Role not found' });

    await execute(`UPDATE Role SET permissions_json = ? WHERE id = ?`, [
      serializeRolePermissions(permissions, role.name),
      roleId,
    ]);
    const updated = await queryOne(
      `SELECT id, name, description, is_active AS isActive, permissions_json AS permissionsJson,
              createdAt, updatedAt FROM Role WHERE id = ?`,
      [roleId]
    );
    return res.json(toRoleResponse(updated));
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/organizations', async (req, res) => {
  try {
    const { name, industry, websiteUrl, linkedinUrl, description } = req.body || {};

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Organization name is required' });
    }
    const orgName = name.trim();
    if (orgName.length > 255) return res.status(400).json({ error: 'Organization name is too long' });

    const orgIndustry = industry && typeof industry === 'string' ? industry.trim() : null;
    if (orgIndustry && orgIndustry.length > 100) return res.status(400).json({ error: 'Industry is too long' });

    const orgWebsiteUrl = websiteUrl && typeof websiteUrl === 'string' ? websiteUrl.trim() : null;
    if (orgWebsiteUrl && orgWebsiteUrl.length > 500) {
      return res.status(400).json({ error: 'Website URL is too long' });
    }

    const orgLinkedInUrl = linkedinUrl && typeof linkedinUrl === 'string' ? linkedinUrl.trim() : null;
    if (orgLinkedInUrl && orgLinkedInUrl.length > 500) {
      return res.status(400).json({ error: 'LinkedIn URL is too long' });
    }

    const orgDescription = description && typeof description === 'string' ? description.trim() : null;

    const ins = await execute(
      `INSERT INTO Organization (name, industry, website_url, linkedin_url, description)
       VALUES (?, ?, ?, ?, ?)`,
      [orgName, orgIndustry, orgWebsiteUrl, orgLinkedInUrl, orgDescription]
    );
    const created = await queryOne(
      `SELECT id, name, industry, website_url AS websiteUrl, linkedin_url AS linkedinUrl,
              description, logo_path AS logoPath, createdAt, updatedAt
       FROM Organization WHERE id = ?`,
      [ins.insertId]
    );

    return res.status(201).json(created);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/organizations/:id', async (req, res) => {
  try {
    const orgId = parseInt(req.params.id, 10);
    if (!Number.isFinite(orgId)) return res.status(400).json({ error: 'Invalid organization id' });

    const { name, industry, websiteUrl, linkedinUrl, description } = req.body || {};

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Organization name is required' });
    }
    const orgName = name.trim();
    if (orgName.length > 255) return res.status(400).json({ error: 'Organization name is too long' });

    const orgIndustry = industry && typeof industry === 'string' ? industry.trim() : null;
    if (orgIndustry && orgIndustry.length > 100) return res.status(400).json({ error: 'Industry is too long' });

    const orgWebsiteUrl = websiteUrl && typeof websiteUrl === 'string' ? websiteUrl.trim() : null;
    if (orgWebsiteUrl && orgWebsiteUrl.length > 500) {
      return res.status(400).json({ error: 'Website URL is too long' });
    }

    const orgLinkedInUrl = linkedinUrl && typeof linkedinUrl === 'string' ? linkedinUrl.trim() : null;
    if (orgLinkedInUrl && orgLinkedInUrl.length > 500) {
      return res.status(400).json({ error: 'LinkedIn URL is too long' });
    }

    const orgDescription = description && typeof description === 'string' ? description.trim() : null;

    await execute(
      `UPDATE Organization SET name = ?, industry = ?, website_url = ?, linkedin_url = ?, description = ?
       WHERE id = ?`,
      [orgName, orgIndustry, orgWebsiteUrl, orgLinkedInUrl, orgDescription, orgId]
    );

    const updated = await queryOne(
      `SELECT id, name, industry, website_url AS websiteUrl, linkedin_url AS linkedinUrl,
              description, logo_path AS logoPath, createdAt, updatedAt
       FROM Organization WHERE id = ?`,
      [orgId]
    );

    return res.json(updated);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post(
  '/organizations/:id/logo',
  orgLogoUpload.single('logo'),
  async (req, res) => {
    try {
      const orgId = parseInt(req.params.id, 10);
      if (!Number.isFinite(orgId)) return res.status(400).json({ error: 'Invalid organization id' });
      if (!req.file) return res.status(400).json({ error: 'Logo file is required' });

      const logoPath = req.file.path;

      await execute(`UPDATE Organization SET logo_path = ? WHERE id = ?`, [logoPath, orgId]);

      const updated = await queryOne(
        `SELECT id, name, industry, website_url AS websiteUrl, linkedin_url AS linkedinUrl,
                description, logo_path AS logoPath, createdAt, updatedAt
         FROM Organization WHERE id = ?`,
        [orgId]
      );

      return res.json(updated);
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }
);

router.get('/organizations/:id/logo', async (req, res) => {
  try {
    const orgId = parseInt(req.params.id, 10);
    if (!Number.isFinite(orgId)) return res.status(400).json({ error: 'Invalid organization id' });

    const org = await queryOne(`SELECT id, logo_path AS logoPath FROM Organization WHERE id = ?`, [orgId]);

    if (!org?.logoPath) return res.status(404).json({ error: 'Logo not found' });

    const exists = await fs
      .access(org.logoPath)
      .then(() => true)
      .catch(() => false);

    if (!exists) return res.status(404).json({ error: 'Logo not found' });

    return res.sendFile(org.logoPath);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/organizations/:id', async (req, res) => {
  try {
    const orgId = parseInt(req.params.id, 10);
    if (!Number.isFinite(orgId)) return res.status(400).json({ error: 'Invalid organization id' });

    const org = await queryOne(`SELECT id FROM Organization WHERE id = ?`, [orgId]);
    if (!org) return res.status(404).json({ error: 'Organization not found' });

    const [uc, pc] = await Promise.all([
      queryOne(`SELECT COUNT(*) AS c FROM User WHERE organization_id = ?`, [orgId]),
      queryOne(`SELECT COUNT(*) AS c FROM Project WHERE organization_id = ?`, [orgId]),
    ]);
    const usersCount = Number(uc?.c) || 0;
    const projectsCount = Number(pc?.c) || 0;

    if (usersCount > 0 || projectsCount > 0) {
      return res.status(409).json({
        error: `Organization is in use by ${usersCount} user(s) and ${projectsCount} project(s). Reassign first.`,
      });
    }

    await execute(`DELETE FROM Organization WHERE id = ?`, [orgId]);
    return res.json({ message: 'Organization deleted' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/roles/:id', async (req, res) => {
  try {
    const roleId = parseInt(req.params.id, 10);
    if (!Number.isFinite(roleId)) return res.status(400).json({ error: 'Invalid role id' });

    const role = await queryOne(`SELECT id, name, is_active AS isActive FROM Role WHERE id = ?`, [roleId]);
    if (!role) return res.status(404).json({ error: 'Role not found' });
    if (!role.isActive) return res.status(400).json({ error: 'Cannot assign a disabled role' });

    const uc = await queryOne(`SELECT COUNT(*) AS c FROM User WHERE role_id = ?`, [roleId]);
    const usersCount = Number(uc?.c) || 0;
    if (usersCount > 0) {
      return res.status(409).json({
        error: `Role is used by ${usersCount} user(s). Reassign/deactivate users first.`,
      });
    }

    await execute(`DELETE FROM Role WHERE id = ?`, [roleId]);
    return res.json({ message: 'Role deleted' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/users/:id/role', async (req, res) => {
  try {
    const userId = parseInt(req.params.id, 10);
    const { roleId } = req.body || {};
    const nextRoleId = parseInt(roleId, 10);

    if (!Number.isFinite(userId)) return res.status(400).json({ error: 'Invalid user id' });
    if (!Number.isFinite(nextRoleId)) return res.status(400).json({ error: 'Invalid role id' });

    const role = await queryOne(`SELECT id, is_active AS isActive FROM Role WHERE id = ?`, [nextRoleId]);
    if (!role) return res.status(404).json({ error: 'Role not found' });
    if (!role.isActive) return res.status(400).json({ error: 'Cannot create user with a disabled role' });

    await execute(`UPDATE User SET role_id = ? WHERE id = ?`, [nextRoleId, userId]);

    const row = await queryOne(
      `SELECT u.id, u.full_name AS fullName, u.email, u.role_id AS roleId, u.organization_id AS organizationId,
              u.is_active AS isActive, u.created_at AS createdAt, u.updated_at AS updatedAt,
              r.id AS r_id, r.name AS r_name, r.description AS r_description, r.is_active AS r_is_active,
              r.permissions_json AS r_permissions_json, r.createdAt AS r_createdAt, r.updatedAt AS r_updatedAt
       FROM User u INNER JOIN Role r ON r.id = u.role_id WHERE u.id = ?`,
      [userId]
    );
    const updatedUser = {
      ...row,
      role: toRoleResponse({
        id: row.r_id,
        name: row.r_name,
        description: row.r_description,
        isActive: Boolean(row.r_is_active),
        permissionsJson: row.r_permissions_json,
        createdAt: row.r_createdAt,
        updatedAt: row.r_updatedAt,
      }),
    };
    delete updatedUser.r_id;
    delete updatedUser.r_name;
    delete updatedUser.r_description;
    delete updatedUser.r_is_active;
    delete updatedUser.r_permissions_json;
    delete updatedUser.r_createdAt;
    delete updatedUser.r_updatedAt;

    return res.json(updatedUser);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/users/:id/organization', async (req, res) => {
  try {
    const userId = parseInt(req.params.id, 10);
    const { organizationId } = req.body || {};

    if (!Number.isFinite(userId)) return res.status(400).json({ error: 'Invalid user id' });

    const nextOrgId =
      organizationId === '' || organizationId === null || organizationId === undefined
        ? null
        : parseInt(organizationId, 10);

    if (nextOrgId !== null && !Number.isFinite(nextOrgId)) {
      return res.status(400).json({ error: 'Invalid organization id' });
    }

    if (nextOrgId !== null) {
      const org = await queryOne(`SELECT id FROM Organization WHERE id = ?`, [nextOrgId]);
      if (!org) return res.status(404).json({ error: 'Organization not found' });
    }

    await execute(`UPDATE User SET organization_id = ? WHERE id = ?`, [nextOrgId, userId]);

    const row = await queryOne(
      `SELECT u.id, u.full_name AS fullName, u.email, u.role_id AS roleId, u.organization_id AS organizationId,
              u.is_active AS isActive, u.created_at AS createdAt, u.updated_at AS updatedAt,
              r.id AS r_id, r.name AS r_name, r.description AS r_description, r.is_active AS r_is_active,
              r.permissions_json AS r_permissions_json, r.createdAt AS r_createdAt, r.updatedAt AS r_updatedAt,
              o.id AS o_id, o.name AS o_name, o.industry AS o_industry, o.website_url AS o_websiteUrl,
              o.linkedin_url AS o_linkedinUrl, o.description AS o_description, o.logo_path AS o_logoPath,
              o.createdAt AS o_createdAt, o.updatedAt AS o_updatedAt
       FROM User u
       INNER JOIN Role r ON r.id = u.role_id
       LEFT JOIN Organization o ON o.id = u.organization_id
       WHERE u.id = ?`,
      [userId]
    );
    const updatedUser = {
      id: row.id,
      fullName: row.fullName,
      email: row.email,
      roleId: row.roleId,
      organizationId: row.organizationId,
      isActive: Boolean(row.isActive),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      role: toRoleResponse({
        id: row.r_id,
        name: row.r_name,
        description: row.r_description,
        isActive: Boolean(row.r_is_active),
        permissionsJson: row.r_permissions_json,
        createdAt: row.r_createdAt,
        updatedAt: row.r_updatedAt,
      }),
      organization: row.o_id
        ? {
            id: row.o_id,
            name: row.o_name,
            industry: row.o_industry,
            websiteUrl: row.o_websiteUrl,
            linkedinUrl: row.o_linkedinUrl,
            description: row.o_description,
            logoPath: row.o_logoPath,
            createdAt: row.o_createdAt,
            updatedAt: row.o_updatedAt,
          }
        : null,
    };

    return res.json(updatedUser);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/users/:id', async (req, res) => {
  try {
    const userId = parseInt(req.params.id, 10);
    if (!Number.isFinite(userId)) return res.status(400).json({ error: 'Invalid user id' });

    await execute(`UPDATE User SET is_active = 0 WHERE id = ?`, [userId]);

    const row = await queryOne(
      `SELECT u.id, u.full_name AS fullName, u.email, u.role_id AS roleId, u.organization_id AS organizationId,
              u.is_active AS isActive, u.created_at AS createdAt, u.updated_at AS updatedAt,
              r.id AS r_id, r.name AS r_name, r.description AS r_description, r.is_active AS r_is_active,
              r.permissions_json AS r_permissions_json, r.createdAt AS r_createdAt, r.updatedAt AS r_updatedAt,
              o.id AS o_id, o.name AS o_name, o.industry AS o_industry, o.website_url AS o_websiteUrl,
              o.linkedin_url AS o_linkedinUrl, o.description AS o_description, o.logo_path AS o_logoPath,
              o.createdAt AS o_createdAt, o.updatedAt AS o_updatedAt
       FROM User u
       INNER JOIN Role r ON r.id = u.role_id
       LEFT JOIN Organization o ON o.id = u.organization_id
       WHERE u.id = ?`,
      [userId]
    );
    const updated = {
      id: row.id,
      fullName: row.fullName,
      email: row.email,
      roleId: row.roleId,
      organizationId: row.organizationId,
      isActive: Boolean(row.isActive),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      role: toRoleResponse({
        id: row.r_id,
        name: row.r_name,
        description: row.r_description,
        isActive: Boolean(row.r_is_active),
        permissionsJson: row.r_permissions_json,
        createdAt: row.r_createdAt,
        updatedAt: row.r_updatedAt,
      }),
      organization: row.o_id
        ? {
            id: row.o_id,
            name: row.o_name,
            industry: row.o_industry,
            websiteUrl: row.o_websiteUrl,
            linkedinUrl: row.o_linkedinUrl,
            description: row.o_description,
            logoPath: row.o_logoPath,
            createdAt: row.o_createdAt,
            updatedAt: row.o_updatedAt,
          }
        : null,
    };

    return res.json(updated);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/users', async (req, res) => {
  try {
    const { fullName, email, password, roleId, organizationId, isActive } = req.body || {};

    if (!fullName || typeof fullName !== 'string' || !fullName.trim()) {
      return res.status(400).json({ error: 'fullName is required' });
    }
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return res.status(400).json({ error: 'Valid email is required' });
    }
    if (!password || typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }
    const parsedRoleId = parseInt(roleId, 10);
    if (!Number.isFinite(parsedRoleId)) {
      return res.status(400).json({ error: 'roleId is required' });
    }

    const role = await queryOne(`SELECT id FROM Role WHERE id = ?`, [parsedRoleId]);
    if (!role) return res.status(404).json({ error: 'Role not found' });

    const passwordHash = await bcrypt.hash(password, 10);

    try {
      const ins = await execute(
        `INSERT INTO User (full_name, email, password_hash, role_id, organization_id, is_active)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          fullName.trim(),
          email.trim().toLowerCase(),
          passwordHash,
          parsedRoleId,
          organizationId ? parseInt(organizationId, 10) : null,
          isActive === undefined ? 1 : isActive ? 1 : 0,
        ]
      );
      const row = await queryOne(
        `SELECT u.id, u.full_name AS fullName, u.email, u.role_id AS roleId, u.organization_id AS organizationId,
                u.is_active AS isActive, u.created_at AS createdAt, u.updated_at AS updatedAt,
                r.id AS r_id, r.name AS r_name, r.description AS r_description, r.is_active AS r_is_active,
                r.permissions_json AS r_permissions_json, r.createdAt AS r_createdAt, r.updatedAt AS r_updatedAt,
                o.id AS o_id, o.name AS o_name, o.industry AS o_industry, o.website_url AS o_websiteUrl,
                o.linkedin_url AS o_linkedinUrl, o.description AS o_description, o.logo_path AS o_logoPath,
                o.createdAt AS o_createdAt, o.updatedAt AS o_updatedAt
         FROM User u
         INNER JOIN Role r ON r.id = u.role_id
         LEFT JOIN Organization o ON o.id = u.organization_id
         WHERE u.id = ?`,
        [ins.insertId]
      );
      const created = {
        id: row.id,
        fullName: row.fullName,
        email: row.email,
        roleId: row.roleId,
        organizationId: row.organizationId,
        isActive: Boolean(row.isActive),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        role: toRoleResponse({
          id: row.r_id,
          name: row.r_name,
          description: row.r_description,
          isActive: Boolean(row.r_is_active),
          permissionsJson: row.r_permissions_json,
          createdAt: row.r_createdAt,
          updatedAt: row.r_updatedAt,
        }),
        organization: row.o_id
          ? {
              id: row.o_id,
              name: row.o_name,
              industry: row.o_industry,
              websiteUrl: row.o_websiteUrl,
              linkedinUrl: row.o_linkedinUrl,
              description: row.o_description,
              logoPath: row.o_logoPath,
              createdAt: row.o_createdAt,
              updatedAt: row.o_updatedAt,
            }
          : null,
      };
      return res.status(201).json(created);
    } catch (err) {
      if (isDuplicateKeyError(err)) return res.status(409).json({ error: 'Email already exists' });
      throw err;
    }
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/organizations', async (req, res) => {
  try {
    const orgs = await query(
      `SELECT id, name, industry, website_url AS websiteUrl, linkedin_url AS linkedinUrl,
              description, logo_path AS logoPath, createdAt, updatedAt
       FROM Organization ORDER BY name ASC`
    );
    return res.json(orgs);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/audit-logs', async (req, res) => {
  try {
    const { projectId, userId, limit = 100 } = req.query;
    const where = [];
    const params = [];
    if (projectId) {
      where.push('al.project_id = ?');
      params.push(parseInt(projectId, 10));
    }
    if (userId) {
      where.push('al.user_id = ?');
      params.push(parseInt(userId, 10));
    }
    const lim = Math.min(parseInt(limit, 10) || 100, 500);
    const sql = `SELECT al.id, al.user_id AS userId, al.project_id AS projectId, al.action_type AS actionType,
                        al.entity_type AS entityType, al.entity_id AS entityId, al.action_details_json AS actionDetailsJson,
                        al.ip_address AS ipAddress, al.created_at AS createdAt,
                        u.full_name AS user_fullName, u.email AS user_email
                 FROM AuditLog al
                 INNER JOIN User u ON u.id = al.user_id
                 ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
                 ORDER BY al.created_at DESC
                 LIMIT ${lim}`;
    const logs = await query(sql, params);
    const out = logs.map((l) => ({
      id: l.id,
      userId: l.userId,
      projectId: l.projectId,
      actionType: l.actionType,
      entityType: l.entityType,
      entityId: l.entityId,
      actionDetailsJson: l.actionDetailsJson,
      ipAddress: l.ipAddress,
      createdAt: l.createdAt,
      user: { fullName: l.user_fullName, email: l.user_email },
    }));
    return res.json(out);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/analytics/ai-usage', async (req, res) => {
  try {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const settings = await queryOne(
      `SELECT model, provider FROM AiSettings ORDER BY id DESC LIMIT 1`
    );

    const rows = await query(
      `SELECT model,
              COALESCE(SUM(prompt_tokens), 0) AS promptTokens,
              COALESCE(SUM(candidates_tokens), 0) AS candidatesTokens,
              COALESCE(SUM(total_tokens), 0) AS totalTokens,
              COUNT(*) AS requestCount
       FROM AiUsageEvent
       WHERE provider = 'gemini' AND created_at >= ?
       GROUP BY model
       ORDER BY totalTokens DESC`,
      [monthStart]
    );

    const provider = settings?.provider || 'gemini';

    const models = (rows || []).map((r) => {
      const promptTokens = Number(r.promptTokens) || 0;
      const candidatesTokens = Number(r.candidatesTokens) || 0;
      const totalTokens = Number(r.totalTokens) || 0;
      const cost = estimateGeminiCostUsd(r.model, promptTokens, candidatesTokens);
      return {
        model: r.model,
        promptTokens,
        candidatesTokens,
        totalTokens,
        tokens: totalTokens,
        requestCount: Number(r.requestCount) || 0,
        costUsd: Number(cost.toFixed(4)),
      };
    });

    const maxTok = Math.max(0, ...models.map((m) => m.totalTokens), 1);
    for (const m of models) {
      m.usagePercent = Math.round((m.totalTokens / maxTok) * 100);
    }

    const summary = {
      totalPromptTokens: models.reduce((s, m) => s + m.promptTokens, 0),
      totalCandidatesTokens: models.reduce((s, m) => s + m.candidatesTokens, 0),
      totalTokens: models.reduce((s, m) => s + m.totalTokens, 0),
      requestCount: models.reduce((s, m) => s + m.requestCount, 0),
      estimatedCostUsd: Number(
        models.reduce((s, m) => s + m.costUsd, 0).toFixed(4)
      ),
    };

    return res.json({
      month: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`,
      provider,
      source: 'gemini_api_usage_metadata',
      summary,
      models,
      pricingNote:
        'Token counts come from each Gemini generateContent response (usageMetadata). Costs use published input/output per-1M-token rates (see ai.google.dev/pricing); actual billing may differ.',
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
