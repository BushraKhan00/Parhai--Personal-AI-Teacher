export type StudyLanguage = 'english' | 'roman_urdu';

export type ExplanationStyle = 'simple' | 'exam' | 'analogy';

export type QuizDifficulty = 'easy' | 'medium' | 'exam';

export type StudyTab = 'summary' | 'explain' | 'quiz' | 'ask';

export interface KeyConcept {
  id: string;
  term: string;
  oneLiner: string;
  difficulty: 'core' | 'advanced';
}

export interface StudySummary {
  language: StudyLanguage;
  overview: string;
  takeaways: string[];
  keyConcepts: KeyConcept[];
  suggestedQuestions: string[];
  generatedAt: string;
}

export interface ConceptExplanation {
  id: string;
  concept: string;
  conceptTitle: string;
  style: ExplanationStyle;
  language: StudyLanguage;
  coreIdea: string;
  everydayAnalogy: string;
  stepByStep: string[];
  examTip: string;
  quickCheck: {
    question: string;
    answer: string;
  };
  createdAt: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  conceptTag: string;
}

export interface QuizAttempt {
  submittedAt: string;
  answers: number[];
  score: number;
  total: number;
  percentage: number;
  weakConcepts: string[];
}

export interface StudyQuiz {
  id: string;
  title: string;
  difficulty: QuizDifficulty;
  language: StudyLanguage;
  focusConcept?: string;
  questions: QuizQuestion[];
  createdAt: string;
  attempt?: QuizAttempt;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  language: StudyLanguage;
  createdAt: string;
}

export interface StudySession {
  id: string;
  workspaceId: string;
  title: string;
  subject: string;
  sourceType: 'pdf' | 'notes';
  fileName?: string;
  fileSizeBytes?: number;
  wordCount?: number;
  notesPreview?: string;
  preferredLanguage: StudyLanguage;
  summaries: Partial<Record<StudyLanguage, StudySummary>>;
  explanations: ConceptExplanation[];
  quizzes: StudyQuiz[];
  chatMessages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface StudySessionListItem {
  id: string;
  title: string;
  subject: string;
  sourceType: 'pdf' | 'notes';
  fileName?: string;
  fileSizeBytes?: number;
  wordCount?: number;
  preferredLanguage: StudyLanguage;
  quizCount: number;
  completedQuizCount: number;
  averageQuizScore: number | null;
  bestQuizScore: number | null;
  lastQuizScore: number | null;
  createdAt: string;
  updatedAt: string;
}
