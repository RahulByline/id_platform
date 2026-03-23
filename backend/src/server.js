import app from './app.js';
import { config } from './config/index.js';
import { prisma } from './lib/prisma.js';
import fs from 'fs/promises';

async function ensureDirs() {
  await fs.mkdir(config.upload?.dir || './uploads', { recursive: true });
  await fs.mkdir(config.export?.dir || './exports', { recursive: true });
}

async function main() {
  await ensureDirs();
  app.listen(config.port, () => {
    console.log(`Server running on http://localhost:${config.port}`);
  });
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
