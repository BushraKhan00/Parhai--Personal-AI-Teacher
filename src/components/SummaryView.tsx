import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import type {
  StudyLanguage,
  StudySession,
  StudySessionListItem,
  StudyTab,
} from '../types';
import { formatFileSize, updateSummaryLanguage } from '../lib/api';
import { StudyProgressDashboard } from './StudyProgressDashboard';

interface SummaryViewProps {
  session: StudySession;
  allSessions: StudySessionListItem[];
  language: StudyLanguage;
  onSessionUpdated: (session: StudySession) => void;
  onJumpToExplain: (concept: string) => void;
  onSwitchTab: (tab: StudyTab) => void;
  onSelectSession: (id: string) => void;
}

export function SummaryView({
  session,
  allSessions,
  language,
  onSessionUpdated,
  onJumpToExplain,
  onSwitchTab,
  onSelectSession,
}: SummaryViewProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSource, setShowSource] = useState(false);

  const activeSummary =
    session.summaries[language] ??
    session.summaries.english ??
    session.summaries.roman_urdu;

  const isMissingCurrentLanguage = !session.summaries[language];

  const handleGenerateLanguageSummary = async (forceRefresh = false) => {
    setError(null);
    setIsLoading(true);
    try {
      const updated = await updateSummaryLanguage(
        session.id,
        language,
        forceRefresh
      );
      onSessionUpdated(updated);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not generate summary right now.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8">
      {/* Language Mismatch Prompt Banner if user toggled language */}
      {isMissingCurrentLanguage && (
        <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-sm font-semibold text-slate-900">
              {language === 'roman_urdu'
                ? 'Roman Urdu summary ready nahi hai'
                : 'Simple English summary not generated yet'}
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              {language === 'roman_urdu'
                ? 'Click below to convert your short summary and key concepts into easy Roman Urdu.'
                : 'Click below to generate the summary and key concepts in Simple English.'}
            </p>
          </div>
          <button
            type="button"
            disabled={isLoading}
            onClick={() => handleGenerateLanguageSummary(false)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[42px] disabled:opacity-60"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Translating...</span>
              </>
            ) : (
              <span>
                {language === 'roman_urdu'
                  ? 'Generate in Roman Urdu'
                  : 'Generate in Simple English'}
              </span>
            )}
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Executive Summary Section */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <div className="text-xs font-medium text-slate-500">
              Short Summary ·{' '}
              {activeSummary?.language === 'roman_urdu'
                ? 'Roman Urdu'
                : 'Simple English'}
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 font-display mt-1">
              What this material is about
            </h2>
          </div>

          <button
            type="button"
            disabled={isLoading}
            onClick={() => handleGenerateLanguageSummary(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px] disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
            />
            <span>Refresh Summary</span>
          </button>
        </div>

        {activeSummary ? (
          <>
            <p className="text-[15px] sm:text-base text-slate-700 leading-relaxed max-w-prose">
              {activeSummary.overview}
            </p>

            {/* Key Takeaways */}
            {activeSummary.takeaways.length > 0 && (
              <div className="pt-2 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Key Takeaways
                </h3>
                <ul className="space-y-2.5">
                  {activeSummary.takeaways.map((point, index) => (
                    <li
                      key={index}
                      className="flex items-start gap-3 text-[15px] text-slate-700 leading-relaxed"
                    >
                      <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums mt-1 shrink-0">
                        {String(index + 1).padStart(2, '0')}.
                      </span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        ) : (
          <p className="text-sm text-slate-500">
            Summary is not available yet. Click Refresh Summary to generate it.
          </p>
        )}

        {/* Quick Next Steps */}
        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onSwitchTab('quiz')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[42px]"
          >
            <span>Take an MCQ Quiz</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onSwitchTab('ask')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[42px]"
          >
            <span>Ask Questions About Notes</span>
          </button>
        </div>
      </section>

      {/* Student Progress Dashboard */}
      <StudyProgressDashboard
        session={session}
        allSessions={allSessions}
        language={language}
        onSwitchTab={onSwitchTab}
        onJumpToExplain={onJumpToExplain}
        onSelectSession={onSelectSession}
      />

      {/* Extracted Key Concepts */}
      {activeSummary && activeSummary.keyConcepts.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 font-display">
                Core Concepts to Master
              </h2>
              <p className="text-sm text-slate-600 mt-0.5">
                Click any concept for a step-by-step explanation and everyday
                analogy.
              </p>
            </div>
            <span className="text-xs font-medium text-slate-500 tabular-nums">
              {activeSummary.keyConcepts.length} concepts
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeSummary.keyConcepts.map((concept) => (
              <div
                key={concept.id}
                className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-3 hover:border-slate-300 transition-colors"
              >
                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="text-base font-semibold text-slate-900">
                      {concept.term}
                    </h3>
                    <span className="text-xs text-slate-500 shrink-0">
                      {concept.difficulty === 'advanced'
                        ? 'Advanced'
                        : 'Core'}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {concept.oneLiner}
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-100 flex justify-end">
                  <button
                    type="button"
                    onClick={() => onJumpToExplain(concept.term)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-800 py-1 whitespace-nowrap shrink-0"
                  >
                    <span>
                      {language === 'roman_urdu'
                        ? 'Roman Urdu mein samjho'
                        : 'Explain clearly'}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Collapsible Source Material Info */}
      <section className="border-t border-slate-200 pt-5">
        <button
          type="button"
          onClick={() => setShowSource((v) => !v)}
          className="flex items-center justify-between w-full text-left py-2 text-sm font-medium text-slate-700 hover:text-slate-900"
        >
          <span>
            Source Material ·{' '}
            {session.sourceType === 'pdf'
              ? `${session.fileName ?? 'Uploaded PDF'} (${formatFileSize(session.fileSizeBytes)})`
              : `${session.wordCount ?? 0} words of study notes`}
          </span>
          {showSource ? (
            <ChevronUp className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          )}
        </button>

        {showSource && (
          <div className="mt-3 p-4 bg-white border border-slate-200 rounded-xl text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">
            {session.sourceType === 'pdf'
              ? `Uploaded PDF document: ${session.fileName ?? 'document.pdf'} (${formatFileSize(session.fileSizeBytes)}). Parhai reads this entire PDF directly when generating explanations, quizzes, and answers.`
              : session.notesPreview || 'Text notes loaded in session.'}
          </div>
        )}
      </section>
    </div>
  );
}
