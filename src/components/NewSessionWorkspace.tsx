import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  FileText,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import type { StudyLanguage, StudySession } from '../types';
import { createStudySession, formatFileSize } from '../lib/api';

interface NewSessionWorkspaceProps {
  preferredLanguage: StudyLanguage;
  onLanguageChange: (lang: StudyLanguage) => void;
  onSessionCreated: (session: StudySession) => void;
}

const SAMPLE_NOTES = `Cellular Respiration & ATP Production

Cellular respiration is the metabolic process by which cells convert chemical energy from glucose (sugar) into adenosine triphosphate (ATP), the usable energy currency of the cell. The overall chemical equation is:
C6H12O6 + 6 O2 -> 6 CO2 + 6 H2O + ~30-32 ATP.

There are four main stages:
1. Glycolysis (occurs in the cytoplasm, anaerobic): One 6-carbon glucose molecule is split into two 3-carbon pyruvate molecules. It requires an initial investment of 2 ATP and produces 4 ATP (net gain of 2 ATP) plus 2 NADH electron carriers.
2. Pyruvate Oxidation (mitochondrial matrix): Each pyruvate loses one carbon as CO2 and combines with Coenzyme A to form Acetyl-CoA, generating 1 NADH per pyruvate.
3. Krebs Cycle / Citric Acid Cycle (mitochondrial matrix): Acetyl-CoA enters a cyclic pathway that releases the remaining carbons as CO2. Per glucose molecule (2 turns), it produces 2 ATP, 6 NADH, and 2 FADH2.
4. Oxidative Phosphorylation & Electron Transport Chain (inner mitochondrial membrane): NADH and FADH2 donate high-energy electrons to protein complexes. As electrons move down the chain, protons (H+) are pumped into the intermembrane space, creating an electrochemical gradient. Oxygen acts as the final electron acceptor, combining with electrons and H+ to form water. Protons then flow back through ATP synthase (chemiosmosis), generating about 26-28 ATP.

Without oxygen, cells switch to fermentation (lactic acid fermentation in muscles or alcoholic fermentation in yeast), which regenerates NAD+ so glycolysis can continue producing 2 ATP per glucose.`;

export function NewSessionWorkspace({
  preferredLanguage,
  onLanguageChange,
  onSessionCreated,
}: NewSessionWorkspaceProps) {
  const [inputMode, setInputMode] = useState<'pdf' | 'notes'>('pdf');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [notesText, setNotesText] = useState('');
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imageError, setImageError] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const wordCount = notesText.trim()
    ? notesText.trim().split(/\s+/).filter(Boolean).length
    : 0;

  const handleFileSelect = (file: File | null) => {
    setError(null);
    if (!file) return;
    const ext = file.name.toLowerCase();
    const validType =
      file.type === 'application/pdf' ||
      file.type === 'text/plain' ||
      file.type === 'text/markdown' ||
      ext.endsWith('.pdf') ||
      ext.endsWith('.txt') ||
      ext.endsWith('.md');

    if (!validType) {
      setError('Please choose a PDF, TXT, or Markdown (.md) file.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setError('File size must be 15 MB or smaller.');
      return;
    }
    setSelectedFile(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0] ?? null;
    handleFileSelect(file);
  };

  const handleLoadSample = () => {
    setInputMode('notes');
    setSelectedFile(null);
    setTitle('Cellular Respiration & ATP');
    setSubject('Biology');
    setNotesText(SAMPLE_NOTES);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (inputMode === 'pdf' && !selectedFile) {
      setError('Please select a PDF or text file to upload.');
      return;
    }
    if (inputMode === 'notes' && notesText.trim().length < 30) {
      setError('Please paste at least a short paragraph of study notes (30+ characters).');
      return;
    }

    setIsSubmitting(true);
    try {
      const session = await createStudySession({
        file: inputMode === 'pdf' ? selectedFile : null,
        notesText: inputMode === 'notes' ? notesText.trim() : undefined,
        title: title.trim() || undefined,
        subject: subject.trim() || undefined,
        language: preferredLanguage,
      });
      onSessionCreated(session);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not start study session. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Column: Editorial Context & Visual */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 font-display text-balance leading-[1.15]">
              Turn difficult study material into clear understanding.
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-prose">
              Upload a textbook PDF or paste your lecture notes. Parhai builds
              crisp summaries, explains tough concepts in Simple English or
              Roman Urdu, and quizzes you on what matters.
            </p>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 aspect-video">
            {!imageError ? (
              <img
                src="/src/assets/images/parhai_study_desk_1795778938751.jpg"
                alt="Sunlit study desk with an open textbook, blue notebook, and cup of chai"
                referrerPolicy="no-referrer"
                onError={() => setImageError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-blue-50 p-6 text-center">
                <BookOpen className="w-10 h-10 text-blue-700 mb-2" />
                <span className="text-sm font-medium text-slate-700">
                  Parhai Personal Study Desk
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-4 pt-2 border-t border-slate-200">
            <div>
              <div className="text-sm font-semibold text-slate-900">
                01. Short Summaries & Key Terms
              </div>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                Distill long chapters into clear takeaways and core definitions.
              </p>
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900">
                02. Simple English or Roman Urdu
              </div>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                Switch languages anytime with relatable everyday analogies.
              </p>
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900">
                03. Exam MCQs & Grounded Q&amp;A
              </div>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                Practice with instant feedback and ask doubts directly from your notes.
              </p>
            </div>
          </div>
        </div>

        {/* Right Column: Study Material Ingestion Form */}
        <div className="lg:col-span-7">
          <form
            onSubmit={handleSubmit}
            className="h-full bg-white border border-slate-200 rounded-xl p-5 sm:p-7 flex flex-col justify-between gap-6"
          >
            <div className="space-y-5">
              {/* Top Row: Mode Switcher + Sample Button */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  className="inline-flex items-center p-1 bg-slate-100 rounded-lg"
                  role="tablist"
                  aria-label="Study material input mode"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={inputMode === 'pdf'}
                    onClick={() => {
                      setInputMode('pdf');
                      setError(null);
                    }}
                    className={`px-3.5 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
                      inputMode === 'pdf'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Upload PDF / File
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={inputMode === 'notes'}
                    onClick={() => {
                      setInputMode('notes');
                      setError(null);
                    }}
                    className={`px-3.5 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
                      inputMode === 'notes'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Paste Notes
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleLoadSample}
                  className="text-sm font-medium text-blue-700 hover:text-blue-800 hover:underline whitespace-nowrap shrink-0 py-1.5"
                >
                  Try Sample Biology Notes
                </button>
              </div>

              {/* Optional Metadata Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="session-title"
                    className="block text-xs font-medium text-slate-600 mb-1.5"
                  >
                    Session Title (optional)
                  </label>
                  <input
                    id="session-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Auto-detected from notes"
                    maxLength={100}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-600 transition-colors"
                  />
                </div>
                <div>
                  <label
                    htmlFor="session-subject"
                    className="block text-xs font-medium text-slate-600 mb-1.5"
                  >
                    Subject (optional)
                  </label>
                  <input
                    id="session-subject"
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g., Physics, Economics"
                    maxLength={60}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-600 transition-colors"
                  />
                </div>
              </div>

              {/* Dropzone or Textarea */}
              {inputMode === 'pdf' ? (
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
                    onChange={(e) =>
                      handleFileSelect(e.target.files?.[0] ?? null)
                    }
                    className="hidden"
                  />

                  {!selectedFile ? (
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDragging(true);
                      }}
                      onDragLeave={() => setIsDragging(false)}
                      onDrop={handleDrop}
                      onClick={() => fileInputRef.current?.click()}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          fileInputRef.current?.click();
                        }
                      }}
                      className={`border-2 border-dashed rounded-xl px-6 py-12 text-center cursor-pointer transition-colors ${
                        isDragging
                          ? 'border-blue-600 bg-blue-50/60'
                          : 'border-slate-300 bg-slate-50/70 hover:border-slate-400 hover:bg-slate-50'
                      }`}
                    >
                      <div className="mx-auto w-11 h-11 rounded-lg bg-white border border-slate-200 flex items-center justify-center mb-3 text-blue-700">
                        <Upload className="w-5 h-5" />
                      </div>
                      <p className="text-sm font-semibold text-slate-900">
                        Drop your PDF or study file here, or click to browse
                      </p>
                      <p className="text-xs text-slate-500 mt-1.5">
                        Supports PDF, TXT, and Markdown files up to 15 MB
                      </p>
                    </div>
                  ) : (
                    <div className="border border-slate-200 bg-slate-50 rounded-xl p-4 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700 shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {selectedFile.name}
                          </p>
                          <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                            {formatFileSize(selectedFile.size)} · Ready to analyze
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFile(null);
                          if (fileInputRef.current) {
                            fileInputRef.current.value = '';
                          }
                        }}
                        aria-label="Remove selected file"
                        className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="notes-textarea"
                      className="text-xs font-medium text-slate-600"
                    >
                      Lecture Notes or Chapter Text
                    </label>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {wordCount} words
                    </span>
                  </div>
                  <textarea
                    id="notes-textarea"
                    rows={9}
                    value={notesText}
                    onChange={(e) => setNotesText(e.target.value)}
                    placeholder="Paste textbook paragraphs, lecture slides, definitions, or messy class notes here..."
                    className="w-full px-3.5 py-3 text-sm leading-relaxed bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-600 transition-colors resize-y min-h-[210px]"
                  />
                </div>
              )}

              {/* Teaching Language Selector */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <div>
                  <div className="text-sm font-medium text-slate-900">
                    Preferred Teaching Language
                  </div>
                  <div className="text-xs text-slate-500">
                    You can switch between English and Roman Urdu anytime inside
                    your session.
                  </div>
                </div>
                <div
                  className="inline-flex items-center p-1 bg-slate-100 rounded-lg self-start sm:self-auto shrink-0"
                  role="group"
                  aria-label="Teaching language"
                >
                  <button
                    type="button"
                    onClick={() => onLanguageChange('english')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[34px] ${
                      preferredLanguage === 'english'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Simple English
                  </button>
                  <button
                    type="button"
                    onClick={() => onLanguageChange('roman_urdu')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[34px] ${
                      preferredLanguage === 'roman_urdu'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Roman Urdu
                  </button>
                </div>
              </div>
            </div>

            {/* Error & Primary Submit */}
            <div className="space-y-3 pt-2 border-t border-slate-100">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-60 disabled:cursor-not-allowed min-h-[46px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Reading notes and building your study guide...</span>
                  </>
                ) : (
                  <span>Start Studying</span>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
