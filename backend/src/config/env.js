import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = path.resolve(__dirname, '../../..');

function loadDotEnvIfPresent() {
  const envPath = path.join(PROJECT_ROOT, '.env');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    const val = line.slice(eqIndex + 1).trim().replace(/^(['"])(.*)\1$/, '$2');
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadDotEnvIfPresent();

export const ENV = Object.freeze({
  port: Number(process.env.PORT || 3000),
  adminerPort: Number(process.env.ADMINER_PORT || 8080),
  pg: Object.freeze({
    host: process.env.POSTGRES_HOST || '127.0.0.1',
    port: Number(process.env.POSTGRES_PORT || 5433),
    database: process.env.POSTGRES_DB || 'lildaisy_fruits',
    user: process.env.POSTGRES_USER || 'lildaisy',
    password: process.env.POSTGRES_PASSWORD || 'lildaisy_secret_2026',
  }),
  feedbackSheetUrl: String(process.env.FEEDBACK_SHEET_URL || '').trim(),
  admin: Object.freeze({
    phone: String(process.env.ADMIN_PHONE || '0123456789').trim(),
    password: String(process.env.ADMIN_PASSWORD || '123'),
    name: String(process.env.ADMIN_NAME || 'Quản trị viên Lil’Daisy').trim(),
  }),
});
