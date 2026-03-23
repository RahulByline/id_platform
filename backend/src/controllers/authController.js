import { validationResult } from 'express-validator';
import * as authService from '../services/authService.js';

export async function login(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }
    const { email, password } = req.body;
    const result = await authService.loginUser(email, password);
    return res.json(result);
  } catch (err) {
    return res.status(401).json({ error: err.message || 'Login failed' });
  }
}

export async function register(req, res) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }
    const { fullName, email, password, roleName, organizationId } = req.body;
    const user = await authService.registerUser({
      fullName,
      email,
      password,
      roleName: roleName || 'instructional_designer',
      organizationId,
    });
    return res.status(201).json({ user });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Registration failed' });
  }
}

export async function refresh(req, res) {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) {
      return res.status(400).json({ error: 'Refresh token required' });
    }
    const result = await authService.refreshTokens(refreshToken);
    return res.json(result);
  } catch (err) {
    return res.status(401).json({ error: err.message || 'Invalid refresh token' });
  }
}

export async function logout(req, res) {
  // Stateless JWT - client should discard tokens
  return res.json({ message: 'Logged out' });
}

export async function me(req, res) {
  return res.json({ user: req.user });
}
