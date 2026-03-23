import dotenv from 'dotenv';

dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '5000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL,
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || 'change-me-in-production',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'change-me-in-production',
    accessExpiry: process.env.JWT_ACCESS_EXPIRY || '15m',
    refreshExpiry: process.env.JWT_REFRESH_EXPIRY || '7d',
  },
  ai: {
    provider: process.env.AI_PROVIDER || 'ollama', // 'gemini' | 'ollama'
    apiUrl: process.env.AI_API_URL,
    apiKey: process.env.AI_API_KEY,
    model: process.env.AI_MODEL || 'gemini-1.5-flash',
    timeout: parseInt(process.env.AI_TIMEOUT_MS || '180000', 10), // 3 min default for slow AI
    maxRetries: 2,
    mockMode: process.env.AI_MOCK_MODE === 'true',
  },
  upload: {
    dir: process.env.UPLOAD_DIR || './uploads',
    maxSize: 50 * 1024 * 1024, // 50MB
    allowedTypes: [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
      'text/plain',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.ms-powerpoint',
    ],
    allowedExtensions: ['.pdf', '.docx', '.doc', '.txt', '.pptx', '.ppt'],
  },
  export: {
    dir: process.env.EXPORT_DIR || './exports',
  },
  // Allow either a single origin or a comma-separated list of origins.
  // Example: CLIENT_URL=http://localhost:5173,https://id-platform.legatolxp.online
  clientUrl: (() => {
    const raw = process.env.CLIENT_URL || 'http://localhost:5173';
    if (!raw.includes(',')) return raw;
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  })(),
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
    max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100', 10),
  },
};
