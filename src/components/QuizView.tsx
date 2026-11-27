import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type {
  QuizDifficulty,
  StudyLanguage,
  StudyQuiz,
  StudySession,
} from '../types';
import { generateQuiz, submitQuizAttempt } from '../lib/api';

interface QuizViewProps {
  session: StudySession;
  language: StudyLanguage;
  onSessionUpdated: (session: StudySession) => void;
  onJumpToExplain: (concept: string) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export function QuizView({
  session,
  language,
  onSessionUpdated,
  onJumpToExplain,
}: QuizViewProps) {
  const [questionCount, setQuestionCount] = useState<5 | 10>(5);
  const [difficulty, setDifficulty] = useState<QuizDifficulty>('medium');
  const [focusConcept, setFocusConcept] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeQuizId, setActiveQuizId] = useState<string | null>(
    session.quizzes[0]?.id ?? null
  );
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<number[]>([]);
  const [checkedQuestions, setCheckedQuestions] = useState<boolean[]>([]);

  const summary =
    session.summaries[language] ??
    session.summaries.english ??
    session.summaries.roman_urdu;
  const keyConcepts = summary?.keyConcepts ?? [];

  const activeQuiz: StudyQuiz | null =
    session.quizzes.find((q) => q.id === activeQuizId) ??
    session.quizzes[0] ??
    null;

  useEffect(() => {
    const first = session.quizzes[0] ?? null;
    setActiveQuizId(first?.id ?? null);
    setCurrentIdx(0);
    if (first?.attempt) {
      setSelectedAnswers(first.attempt.answers);
      setCheckedQuestions(first.questions.map(() => true));
    } else if (first) {
      setSelectedAnswers(first.questions.map(() => -1));
      setCheckedQuestions(first.questions.map(() => false));
    } else {
      setSelectedAnswers([]);
      setCheckedQuestions([]);
    }
  }, [session.id]);

  const loadQuizIntoPlayer = (quiz: StudyQuiz) => {
    setActiveQuizId(quiz.id);
    setCurrentIdx(0);
    if (quiz.attempt) {
      setSelectedAnswers(quiz.attempt.answers);
      setCheckedQuestions(quiz.questions.map(() => true));
    } else {
      setSelectedAnswers(quiz.questions.map(() => -1));
      setCheckedQuestions(quiz.questions.map(() => false));
    }
  };

  const handleGenerateQuiz = async () => {
    setError(null);
    setIsGenerating(true);
    try {
      const result = await generateQuiz(session.id, {
        count: questionCount,
        difficulty,
        language,
        focusConcept: focusConcept || undefined,
      });
      onSessionUpdated(result.session);
      loadQuizIntoPlayer(result.quiz);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Could not generate MCQ quiz.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSelectOption = (optionIdx: number) => {
    if (!activeQuiz || activeQuiz.attempt || checkedQuestions[currentIdx]) {
      return;
    }
    setSelectedAnswers((prev) => {
      const next = [...prev];
      next[currentIdx] = optionIdx;
      return next;
    });
  };

  const handleCheckCurrent = () => {
    if (!activeQuiz || selectedAnswers[currentIdx] === -1) return;
    setCheckedQuestions((prev) => {
      const next = [...prev];
      next[currentIdx] = true;
      return next;
    });
  };

  const handleFinishQuiz = async () => {
    if (!activeQuiz) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const updated = await submitQuizAttempt(
        session.id,
        activeQuiz.id,
        selectedAnswers
      );
      onSessionUpdated(updated);
      setCheckedQuestions(activeQuiz.questions.map(() => true));
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Could not save quiz score.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRetakePractice = () => {
    if (!activeQuiz) return;
    setCurrentIdx(0);
    setSelectedAnswers(activeQuiz.questions.map(() => -1));
    setCheckedQuestions(activeQuiz.questions.map(() => false));
  };

  const allAnswered =
    activeQuiz !== null &&
    selectedAnswers.length === activeQuiz.questions.length &&
    selectedAnswers.every((a) => a >= 0);

  const currentQuestion = activeQuiz?.questions[currentIdx] ?? null;
  const isCurrentChecked = checkedQuestions[currentIdx] ?? false;
  const currentSelected = selectedAnswers[currentIdx] ?? -1;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Quiz Configurator Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 font-display">
              MCQ Quiz Studio
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Test your understanding with questions grounded in your uploaded
              notes ({language === 'roman_urdu' ? 'Roman Urdu' : 'Simple English'}).
            </p>
          </div>

          <button
            type="button"
            disabled={isGenerating}
            onClick={handleGenerateQuiz}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[44px] disabled:opacity-60"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Generating MCQs...</span>
              </>
            ) : (
              <span>Generate New Quiz</span>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
          {/* Question Count */}
          <div>
            <div className="text-xs font-medium text-slate-500 mb-1.5">
              Questions
            </div>
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg w-full">
              {([5, 10] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => setQuestionCount(cnt)}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors tabular-nums min-h-[34px] ${
                    questionCount === cnt
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cnt} MCQs
                </button>
              ))}
            </div>
          </div>

          {/* Difficulty */}
          <div>
            <div className="text-xs font-medium text-slate-500 mb-1.5">
              Difficulty
            </div>
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg w-full">
              {(
                [
                  { id: 'easy', label: 'Easy' },
                  { id: 'medium', label: 'Medium' },
                  { id: 'exam', label: 'Exam' },
                ] as const
              ).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDifficulty(d.id)}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors min-h-[34px] ${
                    difficulty === d.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {/* Topic Filter */}
          <div>
            <label
              htmlFor="quiz-focus-topic"
              className="block text-xs font-medium text-slate-500 mb-1.5"
            >
              Topic Focus
            </label>
            <select
              id="quiz-focus-topic"
              value={focusConcept}
              onChange={(e) => setFocusConcept(e.target.value)}
              className="w-full px-3 py-2 text-xs font-medium bg-slate-100 border border-transparent rounded-lg text-slate-800 focus:outline-none focus:bg-white focus:border-blue-600 min-h-[42px]"
            >
              <option value="">All Topics in Notes</option>
              {keyConcepts.map((kc) => (
                <option key={kc.id} value={kc.term}>
                  {kc.term}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {/* Active Quiz Area */}
      {isGenerating ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5 animate-pulse">
          <div className="h-4 w-36 bg-slate-200 rounded" />
          <div className="h-6 w-3/4 bg-slate-200 rounded" />
          <div className="space-y-3">
            <div className="h-12 w-full bg-slate-100 rounded-lg" />
            <div className="h-12 w-full bg-slate-100 rounded-lg" />
            <div className="h-12 w-full bg-slate-100 rounded-lg" />
            <div className="h-12 w-full bg-slate-100 rounded-lg" />
          </div>
        </div>
      ) : activeQuiz && currentQuestion ? (
        <div className="space-y-6">
          {/* Completed Quiz Results Summary */}
          {activeQuiz.attempt && (
            <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-medium text-slate-500">
                    Quiz Completed · {activeQuiz.title}
                  </div>
                  <div className="mt-1 flex items-baseline gap-3">
                    <span className="text-3xl font-bold text-slate-900 font-display tabular-nums">
                      {activeQuiz.attempt.percentage}%
                    </span>
                    <span className="text-sm text-slate-600 tabular-nums">
                      {activeQuiz.attempt.score} of {activeQuiz.attempt.total}{' '}
                      correct
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleGenerateQuiz}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>New Quiz</span>
                </button>
              </div>

              {activeQuiz.attempt.weakConcepts.length > 0 && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <div className="text-xs font-medium text-slate-600">
                    Concepts to review from missed questions
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {activeQuiz.attempt.weakConcepts.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => onJumpToExplain(tag)}
                        className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        Explain "{tag}"
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Question Card */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-7 space-y-6">
            {/* Progress & Question Dots */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="text-xs font-medium text-slate-500 tabular-nums">
                Question {currentIdx + 1} of {activeQuiz.questions.length} ·{' '}
                {currentQuestion.conceptTag}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {activeQuiz.questions.map((q, idx) => {
                  const ans = selectedAnswers[idx];
                  const isChecked = checkedQuestions[idx];
                  const isCorrect = ans === q.correctIndex;
                  let btnClass =
                    'bg-slate-100 text-slate-600 hover:bg-slate-200';
                  if (idx === currentIdx) {
                    btnClass = 'bg-slate-900 text-white';
                  } else if (isChecked && isCorrect) {
                    btnClass = 'bg-emerald-100 text-emerald-800';
                  } else if (isChecked && !isCorrect) {
                    btnClass = 'bg-rose-100 text-rose-800';
                  } else if (ans >= 0) {
                    btnClass = 'bg-blue-100 text-blue-800';
                  }
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIdx(idx)}
                      aria-label={`Go to question ${idx + 1}`}
                      className={`w-8 h-8 rounded-md text-xs font-semibold tabular-nums transition-colors ${btnClass}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Question Stem */}
            <h3 className="text-lg sm:text-xl font-semibold text-slate-900 leading-snug">
              {currentQuestion.question}
            </h3>

            {/* Options */}
            <div className="space-y-3">
              {currentQuestion.options.map((option, optIdx) => {
                const isSelected = currentSelected === optIdx;
                const isCorrectOption = optIdx === currentQuestion.correctIndex;

                let containerStyle =
                  'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 text-slate-800';
                let badgeStyle = 'bg-slate-100 text-slate-700';

                if (isCurrentChecked) {
                  if (isCorrectOption) {
                    containerStyle =
                      'border-emerald-500 bg-emerald-50/70 text-emerald-950';
                    badgeStyle = 'bg-emerald-600 text-white';
                  } else if (isSelected && !isCorrectOption) {
                    containerStyle =
                      'border-rose-400 bg-rose-50/70 text-rose-950';
                    badgeStyle = 'bg-rose-600 text-white';
                  } else {
                    containerStyle =
                      'border-slate-200 bg-slate-50/60 text-slate-500';
                  }
                } else if (isSelected) {
                  containerStyle =
                    'border-blue-600 bg-blue-50/70 text-blue-950';
                  badgeStyle = 'bg-blue-700 text-white';
                }

                return (
                  <button
                    key={optIdx}
                    type="button"
                    disabled={isCurrentChecked || Boolean(activeQuiz.attempt)}
                    onClick={() => handleSelectOption(optIdx)}
                    className={`w-full text-left p-3.5 sm:p-4 rounded-xl border transition-colors flex items-start gap-3.5 min-h-[52px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${containerStyle}`}
                  >
                    <span
                      className={`w-7 h-7 rounded-md text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums ${badgeStyle}`}
                    >
                      {OPTION_LETTERS[optIdx]}
                    </span>
                    <span className="flex-1 text-[15px] leading-relaxed">
                      {option}
                    </span>
                    {isCurrentChecked && isCorrectOption && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 shrink-0 mt-1">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Correct</span>
                      </span>
                    )}
                    {isCurrentChecked && isSelected && !isCorrectOption && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 shrink-0 mt-1">
                        <XCircle className="w-4 h-4" />
                        <span>Incorrect</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Answer Explanation after Check */}
            {isCurrentChecked && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1.5">
                <div className="text-xs font-semibold text-slate-700">
                  Explanation
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {currentQuestion.explanation}
                </p>
              </div>
            )}

            {/* Navigation & Action Footer */}
            <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  className="px-3.5 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg disabled:opacity-40 min-h-[40px]"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={currentIdx === activeQuiz.questions.length - 1}
                  onClick={() =>
                    setCurrentIdx((i) =>
                      Math.min(activeQuiz.questions.length - 1, i + 1)
                    )
                  }
                  className="px-3.5 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg disabled:opacity-40 min-h-[40px]"
                >
                  Next
                </button>
              </div>

              <div className="flex items-center gap-2.5">
                {!activeQuiz.attempt && !isCurrentChecked && (
                  <button
                    type="button"
                    disabled={currentSelected === -1}
                    onClick={handleCheckCurrent}
                    className="px-4 py-2 text-sm font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg disabled:opacity-40 min-h-[40px]"
                  >
                    Check Answer
                  </button>
                )}

                {!activeQuiz.attempt ? (
                  <button
                    type="button"
                    disabled={!allAnswered || isSubmitting}
                    onClick={handleFinishQuiz}
                    className="px-5 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-40 min-h-[40px]"
                  >
                    {isSubmitting ? 'Saving Score...' : 'Submit Quiz'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleRetakePractice}
                    className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg min-h-[40px]"
                  >
                    Practice Again
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
          <div className="mx-auto w-11 h-11 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <h3 className="text-base font-semibold text-slate-900">
            Ready to test your knowledge?
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Choose the number of questions and difficulty above, then click
            Generate New Quiz to practice MCQs created directly from your notes.
          </p>
        </div>
      )}

      {/* Past Quizzes Table */}
      {session.quizzes.length > 1 && (
        <section className="space-y-3 pt-2">
          <h3 className="text-sm font-semibold text-slate-700">
            Quiz History ({session.quizzes.length})
          </h3>
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
            {session.quizzes.map((q) => {
              const isCurrent = activeQuiz?.id === q.id;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => loadQuizIntoPlayer(q)}
                  className={`w-full px-4 py-3 text-left flex items-center justify-between gap-4 transition-colors ${
                    isCurrent ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {q.title}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {q.questions.length} MCQs · {q.difficulty} ·{' '}
                      {q.language === 'roman_urdu'
                        ? 'Roman Urdu'
                        : 'Simple English'}
                    </div>
                  </div>
                  <div className="text-sm font-semibold tabular-nums shrink-0">
                    {q.attempt ? (
                      <span className="text-emerald-700">
                        {q.attempt.score}/{q.attempt.total} ({q.attempt.percentage}%)
                      </span>
                    ) : (
                      <span className="text-slate-500 text-xs">In progress</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
