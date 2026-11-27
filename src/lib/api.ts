import type {
  ConceptExplanation,
  ExplanationStyle,
  QuizDifficulty,
  StudyLanguage,
  StudyQuiz,
  StudySession,
  StudySessionListItem,
} from '../types';

const WORKSPACE_STORAGE_KEY = 'parhai_workspace_id';

function createFallbackUuidV4(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getWorkspaceId(): string {
  try {
    const existing = localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (
      existing &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        existing
      )
    ) {
      return existing;
    }
    const created =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : createFallbackUuidV4();
    localStorage.setItem(WORKSPACE_STORAGE_KEY, created);
    return created;
  } catch {
    return createFallbackUuidV4();
  }
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('X-Workspace-Id', getWorkspaceId());
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      typeof data?.error === 'string'
        ? data.error
        : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export async function listSessions(): Promise<StudySessionListItem[]> {
  const data = await apiFetch<{ sessions: StudySessionListItem[] }>(
    '/api/sessions'
  );
  return data.sessions;
}

export async function getSession(id: string): Promise<StudySession> {
  const data = await apiFetch<{ session: StudySession }>(`/api/sessions/${id}`);
  return data.session;
}

export async function createStudySession(params: {
  file?: File | null;
  notesText?: string;
  title?: string;
  subject?: string;
  language: StudyLanguage;
}): Promise<StudySession> {
  const form = new FormData();
  if (params.file) {
    form.append('file', params.file);
  }
  if (params.notesText) {
    form.append('notesText', params.notesText);
  }
  if (params.title) {
    form.append('title', params.title);
  }
  if (params.subject) {
    form.append('subject', params.subject);
  }
  form.append('language', params.language);

  const data = await apiFetch<{ session: StudySession }>('/api/sessions', {
    method: 'POST',
    body: form,
  });
  return data.session;
}

export async function updateSummaryLanguage(
  sessionId: string,
  language: StudyLanguage,
  forceRefresh = false
): Promise<StudySession> {
  const data = await apiFetch<{ session: StudySession }>(
    `/api/sessions/${sessionId}/summary`,
    {
      method: 'POST',
      body: JSON.stringify({ language, forceRefresh }),
    }
  );
  return data.session;
}

export async function explainConcept(
  sessionId: string,
  params: {
    concept: string;
    style: ExplanationStyle;
    language: StudyLanguage;
  }
): Promise<{ explanation: ConceptExplanation; session: StudySession }> {
  return apiFetch<{ explanation: ConceptExplanation; session: StudySession }>(
    `/api/sessions/${sessionId}/explain`,
    {
      method: 'POST',
      body: JSON.stringify(params),
    }
  );
}

export async function generateQuiz(
  sessionId: string,
  params: {
    count: 5 | 10;
    difficulty: QuizDifficulty;
    language: StudyLanguage;
    focusConcept?: string;
  }
): Promise<{ quiz: StudyQuiz; session: StudySession }> {
  return apiFetch<{ quiz: StudyQuiz; session: StudySession }>(
    `/api/sessions/${sessionId}/quiz`,
    {
      method: 'POST',
      body: JSON.stringify(params),
    }
  );
}

export async function submitQuizAttempt(
  sessionId: string,
  quizId: string,
  answers: number[]
): Promise<StudySession> {
  const data = await apiFetch<{ session: StudySession }>(
    `/api/sessions/${sessionId}/quiz/${quizId}/attempt`,
    {
      method: 'POST',
      body: JSON.stringify({ answers }),
    }
  );
  return data.session;
}

export async function askNotes(
  sessionId: string,
  question: string,
  language: StudyLanguage
): Promise<StudySession> {
  const data = await apiFetch<{ session: StudySession }>(
    `/api/sessions/${sessionId}/ask`,
    {
      method: 'POST',
      body: JSON.stringify({ question, language }),
    }
  );
  return data.session;
}

export async function clearAskHistory(sessionId: string): Promise<StudySession> {
  const data = await apiFetch<{ session: StudySession }>(
    `/api/sessions/${sessionId}/ask`,
    {
      method: 'DELETE',
    }
  );
  return data.session;
}

export async function deleteStudySession(sessionId: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(`/api/sessions/${sessionId}`, {
    method: 'DELETE',
  });
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function toSessionListItem(
  session: StudySession
): StudySessionListItem {
  const completed = session.quizzes.filter((q) => q.attempt);
  const scores = completed.map((q) => q.attempt!.percentage);
  const averageQuizScore =
    scores.length > 0
      ? Math.round(scores.reduce((acc, s) => acc + s, 0) / scores.length)
      : null;
  return {
    id: session.id,
    title: session.title,
    subject: session.subject,
    sourceType: session.sourceType,
    fileName: session.fileName,
    fileSizeBytes: session.fileSizeBytes,
    wordCount: session.wordCount,
    preferredLanguage: session.preferredLanguage,
    quizCount: session.quizzes.length,
    completedQuizCount: completed.length,
    averageQuizScore,
    bestQuizScore: scores.length > 0 ? Math.max(...scores) : null,
    lastQuizScore:
      completed.length > 0
        ? completed[completed.length - 1].attempt!.percentage
        : null,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
  };
}

