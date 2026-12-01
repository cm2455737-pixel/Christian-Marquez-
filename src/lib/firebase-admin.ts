import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

function getFirebaseProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID) {
    return process.env.FIREBASE_PROJECT_ID;
  }
  if (process.env.GCLOUD_PROJECT) {
    return process.env.GCLOUD_PROJECT;
  }
  try {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const candidatePaths = [
      path.resolve(__dirname, '../../firebase-applet-config.json'),
      path.resolve(process.cwd(), 'firebase-applet-config.json'),
      '/workspace/firebase-applet-config.json',
    ];
    for (const configPath of candidatePaths) {
      if (fs.existsSync(configPath)) {
        const content = fs.readFileSync(configPath, 'utf8');
        const parsed = JSON.parse(content);
        if (parsed?.projectId) {
          return String(parsed.projectId);
        }
      }
    }
  } catch (err) {
    console.warn('Could not read firebase-applet-config.json:', err);
  }
  return 'banded-inn-mk4jk';
}

if (!getApps().length) {
  initializeApp({
    projectId: getFirebaseProjectId(),
  });
}

export const adminAuth = getAuth();

