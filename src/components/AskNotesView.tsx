import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  MessageSquare,
  Send,
  Trash2,
} from 'lucide-react';
import type { StudyLanguage, StudySession } from '../types';
import { askNotes, clearAskHistory } from '../lib/api';
import { SafeProse } from './SafeProse';

interface AskNotesViewProps {
  session: StudySession;
  language: StudyLanguage;
  onSessionUpdated: (session: StudySession) => void;
}

export function AskNotesView({
  session,
  language,
  onSessionUpdated,
}: AskNotesViewProps) {
  const [question, setQuestion] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);

  const summary =
    session.summaries[language] ??
    session.summaries.english ??
    session.summaries.roman_urdu;
  const suggestedQuestions = summary?.suggestedQuestions ?? [];

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [session.chatMessages.length]);

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? question).trim();
    if (text.length < 2 || isSending) return;

    setError(null);
    setIsSending(true);
    if (!promptText) {
      setQuestion('');
    }
    try {
      const updated = await askNotes(session.id, text, language);
      onSessionUpdated(updated);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not get an answer from your notes.'
      );
      if (!promptText) {
        setQuestion(text);
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleClear = async () => {
    setIsClearing(true);
    setError(null);
    try {
      const updated = await clearAskHistory(session.id);
      onSessionUpdated(updated);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Could not clear chat history.'
      );
    } finally {
      setIsClearing(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col gap-5">
      {/* Header Strip */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 font-display">
            Ask Your Notes
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Grounded in {session.sourceType === 'pdf' ? session.fileName : session.title} ·{' '}
            Replying in{' '}
            <span className="font-medium text-slate-700">
              {language === 'roman_urdu' ? 'Roman Urdu' : 'Simple English'}
            </span>
          </p>
        </div>

        {session.chatMessages.length > 0 && (
          <button
            type="button"
            disabled={isClearing}
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{isClearing ? 'Clearing...' : 'Clear Chat'}</span>
          </button>
        )}
      </div>

      {/* Conversation Container */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 min-h-[380px] flex flex-col justify-between gap-6">
        {session.chatMessages.length === 0 ? (
          <div className="my-auto py-8 text-center space-y-5">
            <div className="mx-auto w-11 h-11 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-semibold text-slate-900">
                {language === 'roman_urdu'
                  ? 'Apne notes se kuch bhi poochein'
                  : 'Ask any question about your uploaded notes'}
              </h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                {language === 'roman_urdu'
                  ? 'Parhai sirf aap ke notes aur PDF ke mutabiq asaan jawab dega.'
                  : 'Parhai answers strictly from your uploaded material in clear, simple language.'}
              </p>
            </div>

            {suggestedQuestions.length > 0 && (
              <div className="pt-2 space-y-2 max-w-xl mx-auto">
                <div className="text-xs font-medium text-slate-500">
                  Suggested questions from your material
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                  {suggestedQuestions.map((sq, idx) => (
                    <button
                      key={idx}
                      type="button"
                      disabled={isSending}
                      onClick={() => handleSend(sq)}
                      className="p-3 text-xs sm:text-sm font-medium text-slate-700 bg-slate-50 hover:bg-blue-50 hover:text-blue-900 border border-slate-200 hover:border-blue-200 rounded-lg transition-colors text-left leading-snug"
                    >
                      {sq}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            {session.chatMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div className="text-[11px] font-medium text-slate-400 mb-1 px-1">
                  {msg.role === 'user' ? 'You' : 'Parhai Teacher'}
                </div>
                <div
                  className={`max-w-[90%] sm:max-w-[80%] rounded-xl px-4 py-3 ${
                    msg.role === 'user'
                      ? 'bg-blue-700 text-white text-[15px] leading-relaxed'
                      : 'bg-slate-50 border border-slate-200 text-slate-800'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  ) : (
                    <SafeProse text={msg.content} />
                  )}
                </div>
              </div>
            ))}

            {isSending && (
              <div className="flex flex-col items-start">
                <div className="text-[11px] font-medium text-slate-400 mb-1 px-1">
                  Parhai Teacher
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 inline-flex items-center gap-2 text-sm text-slate-600">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
                  <span>
                    {language === 'roman_urdu'
                      ? 'Aap ke notes check kar raha hoon...'
                      : 'Checking your notes...'}
                  </span>
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        )}

        {/* Composer */}
        <div className="pt-4 border-t border-slate-100 space-y-3">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-end gap-3"
          >
            <textarea
              rows={2}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                language === 'roman_urdu'
                  ? 'Apna sawal likhein (e.g., Is formula ka matlab Roman Urdu mein samjhao)...'
                  : 'Ask a question about your uploaded notes... (Enter to send)'
              }
              aria-label="Ask a question about your notes"
              maxLength={1500}
              className="flex-1 px-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-600 transition-colors resize-none"
            />
            <button
              type="submit"
              disabled={isSending || question.trim().length < 2}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors disabled:opacity-40 whitespace-nowrap shrink-0 min-h-[46px]"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Ask</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
