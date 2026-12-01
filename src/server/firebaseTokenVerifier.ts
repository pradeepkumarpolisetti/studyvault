import fs from 'fs';
import path from 'path';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export interface VerifiedFirebaseCaller {
  uid: string;
  email: string;
  name: string;
}

function getFirebaseProjectId(): string {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw) as { projectId?: string };
  if (!parsed.projectId || parsed.projectId === 'remixed-project-id') {
    throw new Error('Firebase projectId is not configured.');
  }
  return parsed.projectId;
}

function getFirebaseAdminAuth() {
  const projectId = getFirebaseProjectId();
  const app = getApps().length > 0 ? getApp() : initializeApp({ projectId });
  return getAuth(app);
}

/**
 * Verifies a Firebase ID token passed in the Authorization Bearer header.
 * Uses projectId-only verification (requires no GCP IAM grants).
 */
export async function verifyBearerFirebaseToken(
  authorizationHeader: string | undefined
): Promise<VerifiedFirebaseCaller> {
  if (!authorizationHeader || !authorizationHeader.startsWith('Bearer ')) {
    throw new Error('UNAUTHORIZED: Missing Authorization Bearer token.');
  }

  const token = authorizationHeader.slice('Bearer '.length).trim();
  if (!token) {
    throw new Error('UNAUTHORIZED: Empty Firebase ID token.');
  }

  const decoded = await getFirebaseAdminAuth().verifyIdToken(token);
  if (!decoded.uid) {
    throw new Error('UNAUTHORIZED: Invalid token payload.');
  }
  if (!decoded.email_verified) {
    throw new Error('FORBIDDEN: Verified email account is required.');
  }

  return {
    uid: decoded.uid,
    email: decoded.email || '',
    name: typeof decoded.name === 'string' && decoded.name ? decoded.name : 'Student',
  };
}
