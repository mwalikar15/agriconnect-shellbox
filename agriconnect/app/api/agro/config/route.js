import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function getEnvValue(key, fallback = '') {
  if (process.env[key]) return process.env[key];

  // Auto-read fallback from runtime secrets file or .env.local
  const candidateFiles = [
    '/etc/agriconnect/secrets/agriconnect.env',
    path.join(process.cwd(), '.env.local'),
    path.join(process.cwd(), '.env'),
  ];

  for (const file of candidateFiles) {
    try {
      if (fs.existsSync(file)) {
        const content = fs.readFileSync(file, 'utf8');
        const match = content.match(new RegExp(`^\\s*${key}\\s*=\\s*["']?([^"'\\r\\n]+)["']?`, 'm'));
        if (match && match[1]) {
          const val = match[1].trim();
          process.env[key] = val; // cache in process.env
          return val;
        }
      }
    } catch {
      // ignore read error
    }
  }

  return fallback;
}

export async function GET() {
  const appId =
    getEnvValue('NEXT_PUBLIC_AGROMONITORING_APP_ID') ||
    getEnvValue('AGROMONITORING_APP_ID') ||
    getEnvValue('AGROMONITORING_API_KEY') ||
    '';

  const baseUrl =
    getEnvValue('NEXT_PUBLIC_AGROMONITORING_BASE_URL') ||
    getEnvValue('AGROMONITORING_BASE_URL') ||
    'https://api.agromonitoring.com/agro/1.0';

  return NextResponse.json({
    appId,
    baseUrl,
  });
}
