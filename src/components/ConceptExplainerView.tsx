import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Download,
  Loader2,
} from 'lucide-react';
import type {
  ConceptExplanation,
  ExplanationStyle,
  StudyLanguage,
  StudySession,
} from '../types';
import { explainConcept } from '../lib/api';
import {
  exportAllExplanationsToPdf,
  exportExplanationToPdf,
} from '../lib/pdfExport';

interface ConceptExplainerViewProps {
  session: StudySession;
  language: StudyLanguage;
  initialConcept?: string | null;
  onConsumeInitialConcept?: () => void;
  onSessionUpdated: (session: StudySession) => void;
}

export function ConceptExplainerView({
  session,
  language,
  initialConcept,
  onConsumeInitialConcept,
  onSessionUpdated,
}: ConceptExplainerViewProps) {
  const [conceptInput, setConceptInput] = useState('');
  const [style, setStyle] = useState<ExplanationStyle>('simple');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeExplanation, setActiveExplanation] =
    useState<ConceptExplanation | null>(session.explanations[0] ?? null);
  const [showCheckAnswer, setShowCheckAnswer] = useState(false);

  const summary =
    session.summaries[language] ??
    session.summaries.english ??
    session.summaries.roman_urdu;
  const keyConcepts = summary?.keyConcepts ?? [];

  const runExplanation = async (
    conceptText: string,
    targetStyle: ExplanationStyle,
    targetLang: StudyLanguage
  ) => {
    const trimmed = conceptText.trim();
    if (trimmed.length < 2) {
      setError('Enter a concept or pick one from the list above.');
      return;
    }
    setError(null);
    setIsLoading(true);
    setShowCheckAnswer(false);
    try {
      const result = await explainConcept(session.id, {
        concept: trimmed,
        style: targetStyle,
        language: targetLang,
      });
      setActiveExplanation(result.explanation);
      onSessionUpdated(result.session);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not generate explanation right now.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (initialConcept) {
      setConceptInput(initialConcept);
      runExplanation(initialConcept, style, language);
      onConsumeInitialConcept?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialConcept]);

  useEffect(() => {
    setActiveExplanation(session.explanations[0] ?? null);
    setShowCheckAnswer(false);
  }, [session.id]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runExplanation(conceptInput, style, language);
  };

  const styleLabel = (s: ExplanationStyle) => {
    if (s === 'simple') return 'Super Simple';
    if (s === 'analogy') return 'Everyday Analogy';
    return 'Exam Ready';
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Control Panel */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 font-display">
              Concept Explainer
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Pick a concept from your notes or type anything confusing to break
              it down in{' '}
              <span className="font-medium text-slate-900">
                {language === 'roman_urdu' ? 'Roman Urdu' : 'Simple English'}
              </span>
              .
            </p>
          </div>

          {/* Explanation Depth Style */}
          <div
            className="inline-flex items-center p-1 bg-slate-100 rounded-lg self-start shrink-0"
            role="group"
            aria-label="Explanation style"
          >
            {(['simple', 'analogy', 'exam'] as ExplanationStyle[]).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setStyle(opt)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[34px] ${
                  style === opt
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {styleLabel(opt)}
              </button>
            ))}
          </div>
        </div>

        {/* Custom Concept Form */}
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={conceptInput}
            onChange={(e) => setConceptInput(e.target.value)}
            placeholder={
              language === 'roman_urdu'
                ? 'Koi bhi topic ya term likhein (e.g., ATP Synthase, Demand Elasticity)...'
                : 'Type any concept, formula, or term from your notes...'
            }
            aria-label="Concept to explain"
            maxLength={240}
            className="flex-1 px-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-600 transition-colors min-h-[44px]"
          />
          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[44px] disabled:opacity-60"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Explaining...</span>
              </>
            ) : (
              <span>
                {language === 'roman_urdu' ? 'Samjhao' : 'Explain Concept'}
              </span>
            )}
          </button>
        </form>

        {/* Extracted Concepts Quick Picker */}
        {keyConcepts.length > 0 && (
          <div className="space-y-2 pt-1">
            <div className="text-xs font-medium text-slate-500">
              Topics detected in your notes
            </div>
            <div className="flex flex-wrap gap-2">
              {keyConcepts.map((kc) => (
                <button
                  key={kc.id}
                  type="button"
                  disabled={isLoading}
                  onClick={() => {
                    setConceptInput(kc.term);
                    runExplanation(kc.term, style, language);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 min-h-[34px] disabled:opacity-50 ${
                    activeExplanation?.concept === kc.term
                      ? 'bg-blue-50 border-blue-300 text-blue-900'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {kc.term}
                </button>
              ))}
            </div>
          </div>
        )}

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

      {/* Active Explanation Output */}
      {isLoading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-4 animate-pulse">
          <div className="h-4 w-40 bg-slate-200 rounded" />
          <div className="h-7 w-72 bg-slate-200 rounded" />
          <div className="h-20 w-full bg-slate-100 rounded" />
          <div className="h-24 w-full bg-slate-100 rounded" />
        </div>
      ) : activeExplanation ? (
        <article className="bg-white border border-slate-200 rounded-xl p-5 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <div className="text-xs font-medium text-slate-500">
                {styleLabel(activeExplanation.style)} ·{' '}
                {activeExplanation.language === 'roman_urdu'
                  ? 'Roman Urdu'
                  : 'Simple English'}
              </div>
              <h3 className="text-2xl font-bold text-slate-900 font-display mt-1">
                {activeExplanation.conceptTitle}
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {activeExplanation.language !== language && (
                <button
                  type="button"
                  onClick={() =>
                    runExplanation(activeExplanation.concept, style, language)
                  }
                  className="px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
                >
                  {language === 'roman_urdu'
                    ? 'Translate to Roman Urdu'
                    : 'Translate to Simple English'}
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  exportExplanationToPdf(
                    activeExplanation,
                    session.title,
                    session.subject
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export PDF</span>
              </button>
            </div>
          </div>

          {/* Core Idea */}
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-slate-900">
              The Core Idea
            </h4>
            <p className="text-[15px] sm:text-base text-slate-700 leading-relaxed max-w-prose">
              {activeExplanation.coreIdea}
            </p>
          </div>

          {/* Everyday Analogy */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-1.5">
            <div className="text-xs font-semibold text-blue-700">
              Everyday Analogy
            </div>
            <p className="text-[15px] text-slate-800 leading-relaxed max-w-prose">
              {activeExplanation.everydayAnalogy}
            </p>
          </div>

          {/* Step by Step */}
          {activeExplanation.stepByStep.length > 0 && (
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-slate-900">
                Step-by-Step Breakdown
              </h4>
              <ol className="space-y-2.5">
                {activeExplanation.stepByStep.map((step, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-3 text-[15px] text-slate-700 leading-relaxed"
                  >
                    <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums mt-1 shrink-0">
                      {String(idx + 1).padStart(2, '0')}.
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Exam Tip / Common Mistake */}
          {activeExplanation.examTip && (
            <div className="pt-4 border-t border-slate-100 space-y-1">
              <h4 className="text-sm font-semibold text-slate-900">
                Common Mistake &amp; Exam Tip
              </h4>
              <p className="text-sm text-slate-700 leading-relaxed max-w-prose">
                {activeExplanation.examTip}
              </p>
            </div>
          )}

          {/* Quick Self-Check */}
          {activeExplanation.quickCheck?.question && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold text-slate-500">
                    Quick Self-Check
                  </div>
                  <p className="text-sm font-medium text-slate-900 mt-1">
                    {activeExplanation.quickCheck.question}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCheckAnswer((v) => !v)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg whitespace-nowrap shrink-0 min-h-[34px]"
                >
                  <span>{showCheckAnswer ? 'Hide Answer' : 'Reveal Answer'}</span>
                  {showCheckAnswer ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              {showCheckAnswer && (
                <p className="text-sm text-slate-700 pt-2 border-t border-slate-200 leading-relaxed">
                  {activeExplanation.quickCheck.answer}
                </p>
              )}
            </div>
          )}
        </article>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
          <div className="mx-auto w-11 h-11 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
            <BookOpen className="w-5 h-5" />
          </div>
          <h3 className="text-base font-semibold text-slate-900">
            Select a concept above to start
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Choose any extracted concept from your notes or type a tough term in
            your own words. Parhai will break it down clearly.
          </p>
        </div>
      )}

      {/* Past Explanations History */}
      {session.explanations.length > 1 && (
        <section className="space-y-3 pt-2">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-slate-700">
              Saved Explanations ({session.explanations.length})
            </h3>
            <button
              type="button"
              onClick={() =>
                exportAllExplanationsToPdf(
                  session.explanations,
                  session.title,
                  session.subject
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export All PDF</span>
            </button>
          </div>
          <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-xl overflow-hidden">
            {session.explanations.map((item) => {
              const isCurrent = activeExplanation?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveExplanation(item);
                    setShowCheckAnswer(false);
                  }}
                  className={`w-full px-4 py-3 text-left flex items-center justify-between gap-4 transition-colors ${
                    isCurrent ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {item.conceptTitle}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {styleLabel(item.style)} ·{' '}
                      {item.language === 'roman_urdu'
                        ? 'Roman Urdu'
                        : 'Simple English'}
                    </div>
                  </div>
                  <span className="text-xs font-medium text-blue-700 shrink-0">
                    {isCurrent ? 'Viewing' : 'Open'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
