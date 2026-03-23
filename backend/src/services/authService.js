import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma.js';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';

const SALT_ROUNDS = 10;

export async function registerUser({ fullName, email, password, roleName = 'instructional_designer', organizationId }) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new Error('Email already registered');
  }

  const role = await prisma.role.findUnique({ where: { name: roleName } });
  if (!role) {
    throw new Error('Invalid role');
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const user = await prisma.user.create({
    data: {
      fullName,
      email,
      passwordHash,
      roleId: role.id,
      organizationId: organizationId || null,
      isActive: true,
    },
    include: { role: true },
  });

  return sanitizeUser(user);
}

export async function loginUser(email, password) {
  const user = await prisma.user.findUnique({
    where: { email },
    include: { role: true },
  });

  if (!user || !user.isActive) {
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

  const user = await prisma.user.findUnique({
    where: { id: decoded.userId },
    include: { role: true },
  });

  if (!user || !user.isActive) {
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
  return rest;
}
