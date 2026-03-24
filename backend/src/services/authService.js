import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { queryOne, execute } from '../lib/db.js';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';
import { parseRolePermissions } from '../utils/permissions.js';

const SALT_ROUNDS = 10;

function mapUserRow(row) {
  if (!row) return null;
  const role = row.role_id
    ? {
        id: row.role_id,
        name: row.role_name,
        description: row.role_description,
        isActive: Boolean(row.role_is_active),
        permissionsJson: row.role_permissions_json,
        createdAt: row.role_created_at,
        updatedAt: row.role_updated_at,
      }
    : null;
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    passwordHash: row.password_hash,
    roleId: row.role_id_fk,
    organizationId: row.organization_id,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    role,
  };
}

async function findUserWithRoleByEmail(email) {
  const row = await queryOne(
    `SELECT u.id, u.full_name, u.email, u.password_hash, u.role_id AS role_id_fk, u.organization_id,
            u.is_active, u.created_at, u.updated_at,
            r.id AS role_id, r.name AS role_name, r.description AS role_description,
            r.is_active AS role_is_active, r.permissions_json AS role_permissions_json,
            r.createdAt AS role_created_at, r.updatedAt AS role_updated_at
     FROM User u
     INNER JOIN Role r ON r.id = u.role_id
     WHERE u.email = ?`,
    [email]
  );
  return mapUserRow(row);
}

export async function findUserWithRoleById(id) {
  const row = await queryOne(
    `SELECT u.id, u.full_name, u.email, u.password_hash, u.role_id AS role_id_fk, u.organization_id,
            u.is_active, u.created_at, u.updated_at,
            r.id AS role_id, r.name AS role_name, r.description AS role_description,
            r.is_active AS role_is_active, r.permissions_json AS role_permissions_json,
            r.createdAt AS role_created_at, r.updatedAt AS role_updated_at
     FROM User u
     INNER JOIN Role r ON r.id = u.role_id
     WHERE u.id = ?`,
    [id]
  );
  return mapUserRow(row);
}

export async function registerUser({ fullName, email, password, roleName = 'instructional_designer', organizationId }) {
  const existing = await queryOne(`SELECT id FROM User WHERE email = ?`, [email]);
  if (existing) {
    throw new Error('Email already registered');
  }

  const role = await queryOne(`SELECT id, is_active AS isActive FROM Role WHERE name = ?`, [roleName]);
  if (!role || !role.isActive) {
    throw new Error('Invalid role');
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const result = await execute(
    `INSERT INTO User (full_name, email, password_hash, role_id, organization_id, is_active)
     VALUES (?, ?, ?, ?, ?, 1)`,
    [fullName, email, passwordHash, role.id, organizationId ? parseInt(organizationId, 10) : null]
  );
  const user = await findUserWithRoleById(result.insertId);
  return sanitizeUser(user);
}

export async function loginUser(email, password) {
  const user = await findUserWithRoleByEmail(email);

  if (!user || !user.isActive || !user.role?.isActive) {
    throw new Error('Invalid credentials');
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new Error('Invalid credentials');
  }

  const accessToken = jwt.sign(
    { userId: user.id, email: user.email },
    config.jwt.accessSecret,
    { expiresIn: config.jwt.accessExpiry }
  );

  const refreshToken = jwt.sign(
    { userId: user.id, type: 'refresh' },
    config.jwt.refreshSecret,
    { expiresIn: config.jwt.refreshExpiry }
  );

  return {
    user: sanitizeUser(user),
    accessToken,
    refreshToken,
    expiresIn: config.jwt.accessExpiry,
  };
}

export async function refreshTokens(refreshToken) {
  const decoded = jwt.verify(refreshToken, config.jwt.refreshSecret);
  if (decoded.type !== 'refresh') {
    throw new Error('Invalid refresh token');
  }

  const user = await findUserWithRoleById(decoded.userId);

  if (!user || !user.isActive || !user.role?.isActive) {
    throw new Error('User not found');
  }

  const accessToken = jwt.sign(
    { userId: user.id, email: user.email },
    config.jwt.accessSecret,
    { expiresIn: config.jwt.accessExpiry }
  );

  return {
    accessToken,
    expiresIn: config.jwt.accessExpiry,
  };
}

function sanitizeUser(user) {
  const { passwordHash, ...rest } = user;
  if (!rest?.role) return rest;
  return {
    ...rest,
    role: {
      ...rest.role,
      permissions: parseRolePermissions(rest.role),
    },
  };
}
