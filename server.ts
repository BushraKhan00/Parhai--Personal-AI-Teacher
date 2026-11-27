import crypto from 'node:crypto';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import type {
  ChatMessage,
  ExplanationStyle,
  QuizDifficulty,
  StudyLanguage,
} from './src/types.ts';
import {
  analyzeStudyMaterial,
  askQuestionFromMaterial,
  explainConceptFromMaterial,
  GeminiServiceError,
  generateQuizFromMaterial,
  generateSummaryInLanguage,
} from './server/gemini.ts';
import {
  createSessionRecord,
  deleteSessionRecord,
  deleteUploadedPdf,
  getSessionForWorkspace,
  isValidUuid,
  listSessionsForWorkspace,
  saveUploadedPdf,
  toPublicSession,
  updateSessionRecord,
  type StoredSessionRecord,
} from './server/store.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
  },
});

function getWorkspaceId(req: express.Request): string | null {
  const headerVal = req.header('X-Workspace-Id');
  if (!headerVal || !isValidUuid(headerVal.trim())) {
    return null;
  }
  return headerVal.trim();
}

function parseLanguage(val: unknown): StudyLanguage {
  return val === 'roman_urdu' ? 'roman_urdu' : 'english';
}

function parseStyle(val: unknown): ExplanationStyle {
  if (val === 'exam' || val === 'analogy') {
    return val;
  }
  return 'simple';
}

function parseDifficulty(val: unknown): QuizDifficulty {
  if (val === 'easy' || val === 'exam') {
    return val;
  }
  return 'medium';
}

function isPdfBuffer(buffer: Buffer): boolean {
  if (buffer.length < 5) return false;
  return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
}

function handleRouteError(res: express.Response, err: unknown): void {
  if (err instanceof GeminiServiceError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res
        .status(413)
        .json({ error: 'File exceeds the 15 MB limit. Please upload a smaller PDF.' });
      return;
    }
    res.status(400).json({ error: err.message });
    return;
  }
  console.error('Server error:', err);
  res.status(500).json({
    error: 'Something went wrong while processing your study request.',
  });
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // List study sessions for the active student workspace
  app.get('/api/sessions', async (req, res) => {
    try {
      const workspaceId = getWorkspaceId(req);
      if (!workspaceId) {
        res.status(400).json({ error: 'Valid X-Workspace-Id header is required.' });
        return;
      }
      const sessions = await listSessionsForWorkspace(workspaceId);
      res.json({ sessions });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Fetch a single study session
  app.get('/api/sessions/:id', async (req, res) => {
    try {
      const workspaceId = getWorkspaceId(req);
      if (!workspaceId) {
        res.status(400).json({ error: 'Valid X-Workspace-Id header is required.' });
        return;
      }
      const record = await getSessionForWorkspace(workspaceId, req.params.id);
      if (!record) {
        res.status(404).json({ error: 'Study session not found.' });
        return;
      }
      res.json({ session: toPublicSession(record) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Create a new study session from an uploaded PDF/text file or pasted notes
  app.post('/api/sessions', upload.single('file'), async (req, res) => {
    try {
      const workspaceId = getWorkspaceId(req);
      if (!workspaceId) {
        res.status(400).json({ error: 'Valid X-Workspace-Id header is required.' });
        return;
      }

      const rawTitle =
        typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const rawSubject =
        typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
      const rawNotes =
        typeof req.body?.notesText === 'string' ? req.body.notesText.trim() : '';
      const language = parseLanguage(req.body?.language);
      const file = req.file;

      if (!file && rawNotes.length < 30) {
        res.status(400).json({
          error:
            'Please upload a PDF/text file or paste at least a short paragraph of study notes (30+ characters).',
        });
        return;
      }

      let sourceType: 'pdf' | 'notes' = 'notes';
      let pdfStorageId: string | undefined;
      let notesText: string | undefined;
      let fileName: string | undefined;
      let fileSizeBytes: number | undefined;
      let wordCount: number | undefined;
      let notesPreview: string | undefined;

      if (file) {
        const ext = path.extname(file.originalname).toLowerCase();
        const isPdf =
          file.mimetype === 'application/pdf' ||
          ext === '.pdf';
        const isText =
          file.mimetype === 'text/plain' ||
          file.mimetype === 'text/markdown' ||
          ext === '.txt' ||
          ext === '.md';

        if (!isPdf && !isText) {
          res.status(400).json({
            error: 'Unsupported file format. Please upload a PDF, TXT, or MD file.',
          });
          return;
        }

        const safeDisplayName = path.basename(file.originalname).slice(0, 120);

        if (isPdf) {
          if (!isPdfBuffer(file.buffer)) {
            res.status(400).json({
              error: 'The uploaded file does not appear to be a valid PDF document.',
            });
            return;
          }
          sourceType = 'pdf';
          fileName = safeDisplayName;
          fileSizeBytes = file.size;
          pdfStorageId = await saveUploadedPdf(file.buffer);
        } else {
          const decoded = file.buffer.toString('utf8').trim();
          if (decoded.length < 30) {
            res.status(400).json({
              error: 'The uploaded text file is too short to study from.',
            });
            return;
          }
          sourceType = 'notes';
          fileName = safeDisplayName;
          fileSizeBytes = file.size;
          notesText = decoded;
          wordCount = decoded.split(/\s+/).filter(Boolean).length;
          notesPreview = decoded.slice(0, 1200);
        }
      } else {
        sourceType = 'notes';
        notesText = rawNotes;
        wordCount = rawNotes.split(/\s+/).filter(Boolean).length;
        notesPreview = rawNotes.slice(0, 1200);
      }

      const materialInput = pdfStorageId
        ? { pdfBase64: file!.buffer.toString('base64') }
        : { notesText };

      let analysis;
      try {
        analysis = await analyzeStudyMaterial(materialInput, language);
      } catch (err) {
        if (pdfStorageId) {
          await deleteUploadedPdf(pdfStorageId);
        }
        throw err;
      }

      const now = new Date().toISOString();

      const newSession: StoredSessionRecord = {
        id: crypto.randomUUID(),
        workspaceId,
        title: rawTitle || analysis.suggestedTitle,
        subject: rawSubject || analysis.suggestedSubject,
        sourceType,
        fileName,
        fileSizeBytes,
        wordCount,
        notesPreview,
        preferredLanguage: language,
        pdfStorageId,
        notesText,
        summaries: {
          [language]: analysis.summary,
        },
        explanations: [],
        quizzes: [],
        chatMessages: [],
        createdAt: now,
        updatedAt: now,
      };

      await createSessionRecord(newSession);
      res.status(201).json({ session: toPublicSession(newSession) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Update preferred language or generate summary in target language
  app.post('/api/sessions/:id/summary', async (req, res) => {
    try {
      const workspaceId = getWorkspaceId(req);
      if (!workspaceId) {
        res.status(400).json({ error: 'Valid X-Workspace-Id header is required.' });
        return;
      }

      const session = await getSessionForWorkspace(workspaceId, req.params.id);
      if (!session) {
        res.status(404).json({ error: 'Study session not found.' });
        return;
      }

      const language = parseLanguage(req.body?.language);
      const forceRefresh = Boolean(req.body?.forceRefresh);

      if (!forceRefresh && session.summaries[language]) {
        const updated = await updateSessionRecord(
          workspaceId,
          session.id,
          (curr) => ({
            ...curr,
            preferredLanguage: language,
            updatedAt: new Date().toISOString(),
          })
        );
        if (!updated) {
          res.status(404).json({ error: 'Study session not found.' });
          return;
        }
        res.json({ session: toPublicSession(updated) });
        return;
      }

      const summary = await generateSummaryInLanguage(session, language);
      const updated = await updateSessionRecord(
        workspaceId,
        session.id,
        (curr) => ({
          ...curr,
          preferredLanguage: language,
          summaries: {
            ...curr.summaries,
            [language]: summary,
          },
          updatedAt: new Date().toISOString(),
        })
      );

      if (!updated) {
        res.status(404).json({ error: 'Study session not found.' });
        return;
      }

      res.json({ session: toPublicSession(updated) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Explain a concept in Simple English or Roman Urdu
  app.post('/api/sessions/:id/explain', async (req, res) => {
    try {
      const workspaceId = getWorkspaceId(req);
      if (!workspaceId) {
        res.status(400).json({ error: 'Valid X-Workspace-Id header is required.' });
        return;
      }

      const session = await getSessionForWorkspace(workspaceId, req.params.id);
      if (!session) {
        res.status(404).json({ error: 'Study session not found.' });
        return;
      }

      const concept =
        typeof req.body?.concept === 'string' ? req.body.concept.trim() : '';
      if (concept.length < 2 || concept.length > 240) {
        res.status(400).json({
          error: 'Please enter a concept or topic (2 to 240 characters).',
        });
        return;
      }

      const style = parseStyle(req.body?.style);
      const language = parseLanguage(req.body?.language);

      const explanation = await explainConceptFromMaterial(
        session,
        concept,
        style,
        language
      );

      const updated = await updateSessionRecord(
        workspaceId,
        session.id,
        (curr) => ({
          ...curr,
          preferredLanguage: language,
          explanations: [explanation, ...curr.explanations].slice(0, 30),
          updatedAt: new Date().toISOString(),
        })
      );

      if (!updated) {
        res.status(404).json({ error: 'Study session not found.' });
        return;
      }

      res.json({
        explanation,
        session: toPublicSession(updated),
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Generate an MCQ quiz from the uploaded material
  app.post('/api/sessions/:id/quiz', async (req, res) => {
    try {
      const workspaceId = getWorkspaceId(req);
      if (!workspaceId) {
        res.status(400).json({ error: 'Valid X-Workspace-Id header is required.' });
        return;
      }

      const session = await getSessionForWorkspace(workspaceId, req.params.id);
      if (!session) {
        res.status(404).json({ error: 'Study session not found.' });
        return;
      }

      const rawCount = Number(req.body?.count);
      const count = rawCount === 10 ? 10 : 5;
      const difficulty = parseDifficulty(req.body?.difficulty);
      const language = parseLanguage(req.body?.language);
      const focusConcept =
        typeof req.body?.focusConcept === 'string' &&
        req.body.focusConcept.trim().length > 0
          ? req.body.focusConcept.trim().slice(0, 120)
          : undefined;

      const quiz = await generateQuizFromMaterial(
        session,
        count,
        difficulty,
        language,
        focusConcept
      );

      const updated = await updateSessionRecord(
        workspaceId,
        session.id,
        (curr) => ({
          ...curr,
          preferredLanguage: language,
          quizzes: [quiz, ...curr.quizzes].slice(0, 20),
          updatedAt: new Date().toISOString(),
        })
      );

      if (!updated) {
        res.status(404).json({ error: 'Study session not found.' });
        return;
      }

      res.json({
        quiz,
        session: toPublicSession(updated),
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Submit quiz attempt and store score
  app.post('/api/sessions/:id/quiz/:quizId/attempt', async (req, res) => {
    try {
      const workspaceId = getWorkspaceId(req);
      if (!workspaceId) {
        res.status(400).json({ error: 'Valid X-Workspace-Id header is required.' });
        return;
      }

      const answers = Array.isArray(req.body?.answers)
        ? (req.body.answers as unknown[]).map((a) =>
            typeof a === 'number' && Number.isInteger(a) ? a : -1
          )
        : null;

      if (!answers) {
        res.status(400).json({ error: 'Quiz answers array is required.' });
        return;
      }

      let foundQuiz = false;
      const updated = await updateSessionRecord(
        workspaceId,
        req.params.id,
        (curr) => {
          const quizzes = curr.quizzes.map((quiz) => {
            if (quiz.id !== req.params.quizId) {
              return quiz;
            }
            foundQuiz = true;
            let score = 0;
            const weakSet = new Set<string>();
            quiz.questions.forEach((q, idx) => {
              if (answers[idx] === q.correctIndex) {
                score += 1;
              } else if (q.conceptTag) {
                weakSet.add(q.conceptTag);
              }
            });
            const total = quiz.questions.length;
            const percentage =
              total > 0 ? Math.round((score / total) * 100) : 0;

            return {
              ...quiz,
              attempt: {
                submittedAt: new Date().toISOString(),
                answers: answers.slice(0, total),
                score,
                total,
                percentage,
                weakConcepts: Array.from(weakSet),
              },
            };
          });

          return {
            ...curr,
            quizzes,
            updatedAt: new Date().toISOString(),
          };
        }
      );

      if (!updated || !foundQuiz) {
        res.status(404).json({ error: 'Study session or quiz not found.' });
        return;
      }

      res.json({ session: toPublicSession(updated) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Ask a question from uploaded notes
  app.post('/api/sessions/:id/ask', async (req, res) => {
    try {
      const workspaceId = getWorkspaceId(req);
      if (!workspaceId) {
        res.status(400).json({ error: 'Valid X-Workspace-Id header is required.' });
        return;
      }

      const session = await getSessionForWorkspace(workspaceId, req.params.id);
      if (!session) {
        res.status(404).json({ error: 'Study session not found.' });
        return;
      }

      const question =
        typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      if (question.length < 2 || question.length > 1500) {
        res.status(400).json({
          error: 'Please ask a question between 2 and 1,500 characters.',
        });
        return;
      }

      const language = parseLanguage(req.body?.language);
      const answer = await askQuestionFromMaterial(
        session,
        question,
        language,
        session.chatMessages
      );

      const now = new Date().toISOString();
      const userMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'user',
        content: question,
        language,
        createdAt: now,
      };
      const assistantMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: answer,
        language,
        createdAt: new Date().toISOString(),
      };

      const updated = await updateSessionRecord(
        workspaceId,
        session.id,
        (curr) => ({
          ...curr,
          preferredLanguage: language,
          chatMessages: [...curr.chatMessages, userMsg, assistantMsg].slice(-60),
          updatedAt: new Date().toISOString(),
        })
      );

      if (!updated) {
        res.status(404).json({ error: 'Study session not found.' });
        return;
      }

      res.json({
        message: assistantMsg,
        session: toPublicSession(updated),
      });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Clear Q&A conversation for a session
  app.delete('/api/sessions/:id/ask', async (req, res) => {
    try {
      const workspaceId = getWorkspaceId(req);
      if (!workspaceId) {
        res.status(400).json({ error: 'Valid X-Workspace-Id header is required.' });
        return;
      }
      const updated = await updateSessionRecord(
        workspaceId,
        req.params.id,
        (curr) => ({
          ...curr,
          chatMessages: [],
          updatedAt: new Date().toISOString(),
        })
      );
      if (!updated) {
        res.status(404).json({ error: 'Study session not found.' });
        return;
      }
      res.json({ session: toPublicSession(updated) });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Delete a study session
  app.delete('/api/sessions/:id', async (req, res) => {
    try {
      const workspaceId = getWorkspaceId(req);
      if (!workspaceId) {
        res.status(400).json({ error: 'Valid X-Workspace-Id header is required.' });
        return;
      }
      const deleted = await deleteSessionRecord(workspaceId, req.params.id);
      if (!deleted) {
        res.status(404).json({ error: 'Study session not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      handleRouteError(res, err);
    }
  });

  // Multer & malformed JSON error handler for /api routes
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err) {
        handleRouteError(res, err);
        return;
      }
      next();
    }
  );

  // Vite dev middleware vs production static serving
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Parhai server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Parhai server:', err);
  process.exit(1);
});
