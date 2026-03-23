import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { fileURLToPath } from 'url';

import { config } from './config/index.js';
import authRoutes from './routes/authRoutes.js';
import projectRoutes from './routes/projectRoutes.js';
import uploadRoutes from './routes/uploadRoutes.js';
import contentBriefRoutes from './routes/contentBriefRoutes.js';
import parametersRoutes from './routes/parametersRoutes.js';
import outlineRoutes from './routes/outlineRoutes.js';
import iddRoutes from './routes/iddRoutes.js';
import storyboardRoutes from './routes/storyboardRoutes.js';
import storyboardScreenRoutes from './routes/storyboardScreenRoutes.js';
import brandingRoutes from './routes/brandingRoutes.js';
import exportRoutes from './routes/exportRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import aiSettingsRoutes from './routes/aiSettingsRoutes.js';
import { authenticate } from './middleware/auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin: config.clientUrl || '*',
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(
  rateLimit({
    windowMs: config.rateLimit.windowMs,
    max: config.rateLimit.max,
    message: { error: 'Too many requests' },
  })
);

app.use('/api/auth', authRoutes);
app.use('/api/projects', projectRoutes);

app.use('/api/projects/:id/upload', authenticate, uploadRoutes);
app.use('/api/projects/:id/files', authenticate, uploadRoutes);
app.use('/api/projects/:id/parameters', authenticate, parametersRoutes);
app.use('/api/projects/:id/export', authenticate, exportRoutes);
app.use('/api/projects/:id/exports', authenticate, exportRoutes);
app.use('/api/projects/:id', authenticate, iddRoutes);
app.use('/api/projects/:id', authenticate, outlineRoutes);
app.use('/api/projects/:id', authenticate, contentBriefRoutes);
app.use('/api/projects/:id', authenticate, storyboardRoutes);
app.use('/api/projects/:id', authenticate, brandingRoutes);

app.use('/api/storyboard/screens', authenticate, storyboardScreenRoutes);
app.use('/api/admin', authenticate, adminRoutes);
app.use('/api/ai-settings', authenticate, aiSettingsRoutes);

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

export default app;
