import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  StudySession,
  StudySessionListItem,
} from '../src/types.ts';

export interface StoredSessionRecord extends StudySession {
  pdfStorageId?: string;
  notesText?: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const SESSIONS_FILE = path.resolve(DATA_DIR, 'sessions.json');

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

let writeChain: Promise<void> = Promise.resolve();

async function ensureStorageDirs(): Promise<void> {
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
}

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

function resolveSafeUploadPath(storageId: string): string {
  if (!isValidUuid(storageId)) {
    throw new Error('Invalid storage identifier');
  }
  const resolved = path.resolve(UPLOADS_DIR, `${storageId}.pdf`);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Resolved path escapes uploads directory');
  }
  return resolved;
}

async function readAllSessions(): Promise<StoredSessionRecord[]> {
  await ensureStorageDirs();
  try {
    const raw = await fs.readFile(SESSIONS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter(
          (item): item is StoredSessionRecord =>
            Boolean(item && typeof item === 'object' && typeof item.id === 'string')
        )
      : [];
  } catch (err: unknown) {
    if (
      err &&
      typeof err === 'object' &&
      'code' in err &&
      (err as { code?: string }).code === 'ENOENT'
    ) {
      return [];
    }
    throw err;
  }
}

async function writeAllSessions(sessions: StoredSessionRecord[]): Promise<void> {
  await ensureStorageDirs();
  const tmpFile = path.resolve(DATA_DIR, `sessions.${crypto.randomUUID()}.tmp`);
  await fs.writeFile(tmpFile, JSON.stringify(sessions, null, 2), 'utf8');
  await fs.rename(tmpFile, SESSIONS_FILE);
}

function enqueueWrite<T>(fn: () => Promise<T>): Promise<T> {
  const result = writeChain.then(fn, fn);
  writeChain = result.then(
    () => undefined,
    () => undefined
  );
  return result;
}

export async function saveUploadedPdf(buffer: Buffer): Promise<string> {
  await ensureStorageDirs();
  const storageId = crypto.randomUUID();
  const targetPath = resolveSafeUploadPath(storageId);
  await fs.writeFile(targetPath, buffer);
  return storageId;
}

export async function readUploadedPdfBase64(storageId: string): Promise<string> {
  const targetPath = resolveSafeUploadPath(storageId);
  const buffer = await fs.readFile(targetPath);
  return buffer.toString('base64');
}

export async function deleteUploadedPdf(storageId: string): Promise<void> {
  try {
    const targetPath = resolveSafeUploadPath(storageId);
    await fs.unlink(targetPath);
  } catch {
    // Ignore missing file on cleanup
  }
}

export function toPublicSession(record: StoredSessionRecord): StudySession {
  if (!record || typeof record !== 'object') {
    throw new Error('Study session record is missing.');
  }
  const { pdfStorageId: _pdf, notesText: _notes, ...publicFields } = record;
  return publicFields;
}

export function toSessionListItem(
  record: StoredSessionRecord
): StudySessionListItem {
  const completedQuizzes = record.quizzes.filter((q) => q.attempt);
  const scores = completedQuizzes.map((q) => q.attempt!.percentage);
  const bestQuizScore = scores.length > 0 ? Math.max(...scores) : null;
  const averageQuizScore =
    scores.length > 0
      ? Math.round(scores.reduce((acc, s) => acc + s, 0) / scores.length)
      : null;
  const lastQuizScore =
    completedQuizzes.length > 0
      ? completedQuizzes[completedQuizzes.length - 1].attempt!.percentage
      : null;

  return {
    id: record.id,
    title: record.title,
    subject: record.subject,
    sourceType: record.sourceType,
    fileName: record.fileName,
    fileSizeBytes: record.fileSizeBytes,
    wordCount: record.wordCount,
    preferredLanguage: record.preferredLanguage,
    quizCount: record.quizzes.length,
    completedQuizCount: completedQuizzes.length,
    averageQuizScore,
    bestQuizScore,
    lastQuizScore,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export async function listSessionsForWorkspace(
  workspaceId: string
): Promise<StudySessionListItem[]> {
  const all = await readAllSessions();
  return all
    .filter((s) => s.workspaceId === workspaceId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map(toSessionListItem);
}

export async function getSessionForWorkspace(
  workspaceId: string,
  sessionId: string
): Promise<StoredSessionRecord | null> {
  const all = await readAllSessions();
  return (
    all.find((s) => s.id === sessionId && s.workspaceId === workspaceId) ?? null
  );
}

export async function createSessionRecord(
  session: StoredSessionRecord
): Promise<StoredSessionRecord> {
  return enqueueWrite(async () => {
    const all = await readAllSessions();
    all.unshift(session);
    await writeAllSessions(all);
    return session;
  });
}

export async function updateSessionRecord(
  workspaceId: string,
  sessionId: string,
  updater: (current: StoredSessionRecord) => StoredSessionRecord
): Promise<StoredSessionRecord | null> {
  return enqueueWrite(async () => {
    const all = await readAllSessions();
    const index = all.findIndex(
      (s) => s.id === sessionId && s.workspaceId === workspaceId
    );
    if (index === -1) {
      return null;
    }
    const updated = updater(all[index]);
    all[index] = updated;
    await writeAllSessions(all);
    return updated;
  });
}

export async function deleteSessionRecord(
  workspaceId: string,
  sessionId: string
): Promise<boolean> {
  let pdfToDelete: string | undefined;
  const deleted = await enqueueWrite(async () => {
    const all = await readAllSessions();
    const target = all.find(
      (s) => s.id === sessionId && s.workspaceId === workspaceId
    );
    if (!target) {
      return false;
    }
    pdfToDelete = target.pdfStorageId;
    const filtered = all.filter(
      (s) => !(s.id === sessionId && s.workspaceId === workspaceId)
    );
    await writeAllSessions(filtered);
    return true;
  });

  if (deleted && pdfToDelete) {
    await deleteUploadedPdf(pdfToDelete);
  }
  return deleted;
}
