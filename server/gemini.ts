import crypto from 'node:crypto';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  ChatMessage,
  ConceptExplanation,
  ExplanationStyle,
  KeyConcept,
  QuizDifficulty,
  QuizQuestion,
  StudyLanguage,
  StudyQuiz,
  StudySummary,
} from '../src/types.ts';
import {
  readUploadedPdfBase64,
  type StoredSessionRecord,
} from './store.ts';

const MODEL_NAME = 'gemini-4-hydrogen';

export class GeminiServiceError extends Error {
  status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.name = 'GeminiServiceError';
    this.status = status;
  }
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiServiceError(
      'Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.',
      503
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function mapGeminiError(err: unknown): GeminiServiceError {
  if (err instanceof GeminiServiceError) {
    return err;
  }
  const message =
    err instanceof Error ? err.message : 'Unexpected error calling Gemini API';
  const lower = message.toLowerCase();

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('403') ||
    lower.includes('api key')
  ) {
    return new GeminiServiceError(
      'Invalid or unauthorized Gemini API key. Please check your key in Settings > Secrets.',
      403
    );
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return new GeminiServiceError(
      'AI study assistant rate limit reached. Please wait a moment and try again.',
      429
    );
  }
  if (lower.includes('400')) {
    return new GeminiServiceError(
      'The uploaded document could not be processed. Try a smaller PDF or paste text notes directly.',
      400
    );
  }
  return new GeminiServiceError(
    'Unable to generate response from Parhai AI right now. Please try again.',
    502
  );
}

async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  const delays = [600, 1500];
  let lastError: unknown;
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      const isTransient =
        msg.includes('503') ||
        msg.includes('unavailable') ||
        msg.includes('timeout') ||
        msg.includes('econnreset');
      if (!isTransient || attempt === delays.length) {
        throw mapGeminiError(err);
      }
      await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
    }
  }
  throw mapGeminiError(lastError);
}

function languageInstruction(language: StudyLanguage): string {
  if (language === 'roman_urdu') {
    return [
      'Write all explanations, summaries, and questions in natural, conversational Roman Urdu (Urdu written in the English/Latin alphabet, as Pakistani and North Indian students naturally speak and text).',
      'Keep key technical/scientific terms in English inside brackets or naturally mixed (e.g., "Photosynthesis ka matlab hai...", "Supply aur Demand ka rule yeh kehta hai...").',
      'Keep the tone warm, encouraging, and crystal clear — like a great tutor sitting next to the student.',
    ].join(' ');
  }
  return [
    'Write in clear, simple, student-friendly English.',
    'Avoid dense academic jargon; whenever a technical term is needed, define it plainly right away.',
    'Keep the tone warm, encouraging, and easy to follow.',
  ].join(' ');
}

export interface MaterialInput {
  pdfBase64?: string;
  notesText?: string;
}

async function buildMaterialParts(
  input: MaterialInput,
  promptText: string
): Promise<Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>> {
  const parts: Array<
    { text: string } | { inlineData: { mimeType: string; data: string } }
  > = [];

  if (input.pdfBase64) {
    parts.push({
      inlineData: {
        mimeType: 'application/pdf',
        data: input.pdfBase64,
      },
    });
  }

  if (input.notesText) {
    parts.push({
      text: `STUDENT STUDY MATERIAL:\n---\n${input.notesText.slice(0, 120000)}\n---`,
    });
  }

  parts.push({ text: promptText });
  return parts;
}

export async function getSessionMaterialInput(
  session: StoredSessionRecord
): Promise<MaterialInput> {
  if (session.pdfStorageId) {
    const pdfBase64 = await readUploadedPdfBase64(session.pdfStorageId);
    return { pdfBase64 };
  }
  return { notesText: session.notesText ?? '' };
}

export interface InitialAnalysisResult {
  suggestedTitle: string;
  suggestedSubject: string;
  summary: StudySummary;
}

export async function analyzeStudyMaterial(
  input: MaterialInput,
  language: StudyLanguage
): Promise<InitialAnalysisResult> {
  const ai = getAiClient();

  const prompt = [
    'Analyze the attached study material (PDF or student notes) thoroughly.',
    'Extract a concise session title, academic subject, a clear short summary, 4 to 6 key takeaways, 5 to 8 core concepts with crisp one-line definitions, and 4 starter questions a student would ask to test or deepen their understanding.',
    languageInstruction(language),
  ].join(' ');

  const parts = await buildMaterialParts(input, prompt);

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: MODEL_NAME,
      contents: { parts },
      config: {
        systemInstruction:
          'You are Parhai, an expert personal AI teacher helping students turn difficult study material into clear, structured understanding. Stay strictly faithful to the provided study material.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            suggestedTitle: {
              type: Type.STRING,
              description: 'Short, clear 3-7 word title for this study session.',
            },
            suggestedSubject: {
              type: Type.STRING,
              description:
                'Academic subject name in 1-3 words (e.g., Biology, Calculus, Economics, Computer Science).',
            },
            overview: {
              type: Type.STRING,
              description:
                'A short, easy-to-read 3-5 sentence summary explaining the core theme of the notes.',
            },
            takeaways: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '4 to 6 concise bullet-point takeaways.',
            },
            keyConcepts: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  term: { type: Type.STRING },
                  oneLiner: { type: Type.STRING },
                  difficulty: {
                    type: Type.STRING,
                    description: 'Either "core" or "advanced".',
                  },
                },
                required: ['term', 'oneLiner', 'difficulty'],
              },
              description: '5 to 8 key concepts extracted from the material.',
            },
            suggestedQuestions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description:
                '4 helpful questions a student could ask about these notes.',
            },
          },
          required: [
            'suggestedTitle',
            'suggestedSubject',
            'overview',
            'takeaways',
            'keyConcepts',
            'suggestedQuestions',
          ],
        },
      },
    })
  );

  const raw = (response.text ?? '{}').trim();
  const parsed = JSON.parse(raw) as {
    suggestedTitle: string;
    suggestedSubject: string;
    overview: string;
    takeaways: string[];
    keyConcepts: Array<{ term: string; oneLiner: string; difficulty: string }>;
    suggestedQuestions: string[];
  };

  const keyConcepts: KeyConcept[] = (parsed.keyConcepts ?? []).map((item) => ({
    id: crypto.randomUUID(),
    term: item.term,
    oneLiner: item.oneLiner,
    difficulty: item.difficulty === 'advanced' ? 'advanced' : 'core',
  }));

  return {
    suggestedTitle: parsed.suggestedTitle || 'Study Session',
    suggestedSubject: parsed.suggestedSubject || 'General Studies',
    summary: {
      language,
      overview: parsed.overview || '',
      takeaways: parsed.takeaways ?? [],
      keyConcepts,
      suggestedQuestions: parsed.suggestedQuestions ?? [],
      generatedAt: new Date().toISOString(),
    },
  };
}

export async function generateSummaryInLanguage(
  session: StoredSessionRecord,
  language: StudyLanguage
): Promise<StudySummary> {
  const input = await getSessionMaterialInput(session);
  const analysis = await analyzeStudyMaterial(input, language);
  return analysis.summary;
}

export async function explainConceptFromMaterial(
  session: StoredSessionRecord,
  concept: string,
  style: ExplanationStyle,
  language: StudyLanguage
): Promise<ConceptExplanation> {
  const ai = getAiClient();
  const input = await getSessionMaterialInput(session);

  const styleGuide =
    style === 'simple'
      ? 'Explain like I am learning this for the very first time (ELI5). Use ultra-simple words and zero intimidation.'
      : style === 'analogy'
        ? 'Lead with a vivid, unforgettable everyday analogy (sports, cooking, traffic, shopping, mobile battery, etc.) and map each part back to the concept.'
        : 'Give an exam-ready breakdown: crisp definition, key mechanism/formula steps, and what graders specifically look for.';

  const prompt = [
    `Explain the following concept or topic from the student's uploaded study material: "${concept}".`,
    styleGuide,
    languageInstruction(language),
    'Make sure every detail aligns accurately with the uploaded study material.',
  ].join(' ');

  const parts = await buildMaterialParts(input, prompt);

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: MODEL_NAME,
      contents: { parts },
      config: {
        systemInstruction:
          'You are Parhai, a patient, engaging AI teacher. Break down complex ideas into clear mental models, relatable analogies, and step-by-step clarity.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            conceptTitle: {
              type: Type.STRING,
              description: 'Clean heading for the concept explained.',
            },
            coreIdea: {
              type: Type.STRING,
              description: '2-4 sentences explaining the main idea clearly.',
            },
            everydayAnalogy: {
              type: Type.STRING,
              description: 'A relatable real-world analogy that makes it click.',
            },
            stepByStep: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '3 to 5 sequential steps explaining how it works.',
            },
            examTip: {
              type: Type.STRING,
              description:
                'One common mistake students make or a practical exam tip.',
            },
            quickCheck: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                answer: { type: Type.STRING },
              },
              required: ['question', 'answer'],
            },
          },
          required: [
            'conceptTitle',
            'coreIdea',
            'everydayAnalogy',
            'stepByStep',
            'examTip',
            'quickCheck',
          ],
        },
      },
    })
  );

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    conceptTitle: string;
    coreIdea: string;
    everydayAnalogy: string;
    stepByStep: string[];
    examTip: string;
    quickCheck: { question: string; answer: string };
  };

  return {
    id: crypto.randomUUID(),
    concept,
    conceptTitle: parsed.conceptTitle || concept,
    style,
    language,
    coreIdea: parsed.coreIdea || '',
    everydayAnalogy: parsed.everydayAnalogy || '',
    stepByStep: parsed.stepByStep ?? [],
    examTip: parsed.examTip || '',
    quickCheck: parsed.quickCheck ?? { question: '', answer: '' },
    createdAt: new Date().toISOString(),
  };
}

export async function generateQuizFromMaterial(
  session: StoredSessionRecord,
  count: number,
  difficulty: QuizDifficulty,
  language: StudyLanguage,
  focusConcept?: string
): Promise<StudyQuiz> {
  const ai = getAiClient();
  const input = await getSessionMaterialInput(session);

  const difficultyGuide =
    difficulty === 'easy'
      ? 'Make questions foundational, testing basic definitions and direct recall from the notes.'
      : difficulty === 'exam'
        ? 'Make questions challenging, application-based, and conceptual — like real university/board exam MCQs with plausible distractors.'
        : 'Make questions balanced medium difficulty, testing comprehension and cause-and-effect.';

  const focusGuide = focusConcept
    ? `Focus primarily on the concept: "${focusConcept}".`
    : 'Cover a balanced spread of the main ideas in the material.';

  const prompt = [
    `Create exactly ${count} multiple-choice questions (MCQs) strictly based on the attached study material.`,
    difficultyGuide,
    focusGuide,
    languageInstruction(language),
    'Each question must have exactly 4 distinct options and 1 unambiguous correct answer index (0, 1, 2, or 3). Include a helpful 2-sentence explanation for each question.',
  ].join(' ');

  const parts = await buildMaterialParts(input, prompt);

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: MODEL_NAME,
      contents: { parts },
      config: {
        systemInstruction:
          'You are Parhai, an expert exam tutor creating accurate, fair multiple-choice quizzes strictly grounded in the student’s study notes.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            quizTitle: {
              type: Type.STRING,
              description: 'Concise descriptive title for this quiz.',
            },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: 'Exactly 4 answer choices.',
                  },
                  correctIndex: {
                    type: Type.INTEGER,
                    description: '0-based index (0 to 3) of the correct option.',
                  },
                  explanation: {
                    type: Type.STRING,
                    description:
                      'Clear explanation of why the correct choice is right.',
                  },
                  conceptTag: {
                    type: Type.STRING,
                    description: 'Short 1-3 word concept name tested here.',
                  },
                },
                required: [
                  'question',
                  'options',
                  'correctIndex',
                  'explanation',
                  'conceptTag',
                ],
              },
            },
          },
          required: ['quizTitle', 'questions'],
        },
      },
    })
  );

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    quizTitle: string;
    questions: Array<{
      question: string;
      options: string[];
      correctIndex: number;
      explanation: string;
      conceptTag: string;
    }>;
  };

  const questions: QuizQuestion[] = (parsed.questions ?? []).map((q) => {
    const safeOptions = (q.options ?? []).slice(0, 4);
    while (safeOptions.length < 4) {
      safeOptions.push('None of the above');
    }
    const safeIndex =
      Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex <= 3
        ? q.correctIndex
        : 0;
    return {
      id: crypto.randomUUID(),
      question: q.question,
      options: safeOptions,
      correctIndex: safeIndex,
      explanation: q.explanation,
      conceptTag: q.conceptTag || 'Core Concept',
    };
  });

  return {
    id: crypto.randomUUID(),
    title: parsed.quizTitle || `${session.title} Quiz`,
    difficulty,
    language,
    focusConcept,
    questions,
    createdAt: new Date().toISOString(),
  };
}

export async function askQuestionFromMaterial(
  session: StoredSessionRecord,
  question: string,
  language: StudyLanguage,
  recentHistory: ChatMessage[]
): Promise<string> {
  const ai = getAiClient();
  const input = await getSessionMaterialInput(session);

  const historyText = recentHistory
    .slice(-8)
    .map(
      (msg) =>
        `${msg.role === 'user' ? 'Student' : 'Parhai'}: ${msg.content}`
    )
    .join('\n');

  const prompt = [
    historyText
      ? `RECENT CONVERSATION:\n${historyText}\n\n`
      : '',
    `STUDENT'S QUESTION: "${question}"`,
    languageInstruction(language),
    'Answer directly and helpfully based on the uploaded study material. Use short paragraphs or crisp bullet points for readability. If the answer is not covered in the uploaded notes, clearly state that it is outside the uploaded notes and then offer a brief helpful explanation.',
  ].join('\n');

  const parts = await buildMaterialParts(input, prompt);

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: MODEL_NAME,
      contents: { parts },
      config: {
        systemInstruction:
          'You are Parhai, a supportive personal AI teacher answering a student’s question strictly grounded in their uploaded PDF or notes. Keep explanations intuitive, well-structured, and encouraging.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    })
  );

  return (response.text ?? '').trim();
}
