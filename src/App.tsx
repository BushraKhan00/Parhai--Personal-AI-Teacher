import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Loader2, Menu, Plus } from 'lucide-react';
import type {
  StudyLanguage,
  StudySession,
  StudySessionListItem,
  StudyTab,
} from './types';
import {
  deleteStudySession,
  getSession,
  listSessions,
  toSessionListItem,
} from './lib/api';
import { Sidebar } from './components/Sidebar';
import { NewSessionWorkspace } from './components/NewSessionWorkspace';
import { SummaryView } from './components/SummaryView';
import { ConceptExplainerView } from './components/ConceptExplainerView';
import { QuizView } from './components/QuizView';
import { AskNotesView } from './components/AskNotesView';

export default function App() {
  const [sessions, setSessions] = useState<StudySessionListItem[]>([]);
  const [activeSession, setActiveSession] = useState<StudySession | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(true);
  const [activeTab, setActiveTab] = useState<StudyTab>('summary');
  const [language, setLanguage] = useState<StudyLanguage>('english');
  const [explainConceptSeed, setExplainConceptSeed] = useState<string | null>(
    null
  );
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isSessionLoading, setIsSessionLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refreshSessions = useCallback(async () => {
    const items = await listSessions();
    setSessions(items);
    return items;
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const items = await refreshSessions();
        if (!active) return;
        if (items.length > 0) {
          setIsCreatingNew(false);
          const first = await getSession(items[0].id);
          if (!active) return;
          setActiveSession(first);
          setLanguage(first.preferredLanguage);
        }
      } catch (err: unknown) {
        if (!active) return;
        setLoadError(
          err instanceof Error ? err.message : 'Unable to load study sessions.'
        );
      } finally {
        if (active) setIsInitialLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshSessions]);

  const handleSelectSession = async (id: string) => {
    setLoadError(null);
    setIsCreatingNew(false);
    setIsSessionLoading(true);
    try {
      const full = await getSession(id);
      setActiveSession(full);
      setLanguage(full.preferredLanguage);
      setActiveTab('summary');
    } catch (err: unknown) {
      setLoadError(
        err instanceof Error ? err.message : 'Could not open study session.'
      );
    } finally {
      setIsSessionLoading(false);
    }
  };

  const handleSessionCreated = (created: StudySession) => {
    setActiveSession(created);
    setLanguage(created.preferredLanguage);
    setIsCreatingNew(false);
    setActiveTab('summary');
    setSessions((prev) => [
      toSessionListItem(created),
      ...prev.filter((s) => s.id !== created.id),
    ]);
  };

  const handleSessionUpdated = (updated: StudySession) => {
    setActiveSession(updated);
    setSessions((prev) =>
      prev.map((item) =>
        item.id === updated.id ? toSessionListItem(updated) : item
      )
    );
  };

  const handleDeleteSession = async (id: string) => {
    await deleteStudySession(id);
    const remaining = sessions.filter((s) => s.id !== id);
    setSessions(remaining);

    if (activeSession?.id === id) {
      if (remaining.length > 0) {
        await handleSelectSession(remaining[0].id);
      } else {
        setActiveSession(null);
        setIsCreatingNew(true);
      }
    }
  };

  const handleJumpToExplain = (concept: string) => {
    setExplainConceptSeed(concept);
    setActiveTab('explain');
  };

  const tabs: Array<{ id: StudyTab; label: string }> = [
    { id: 'summary', label: 'Summary' },
    { id: 'explain', label: 'Concept Explainer' },
    { id: 'quiz', label: 'MCQ Quiz' },
    { id: 'ask', label: 'Ask Notes' },
  ];

  return (
    <div className="h-screen w-full flex overflow-hidden bg-slate-50 text-slate-900">
      <Sidebar
        sessions={sessions}
        activeSessionId={activeSession?.id ?? null}
        isCreatingNew={isCreatingNew}
        isOpenMobile={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
        onSelectSession={handleSelectSession}
        onStartNew={() => {
          setIsCreatingNew(true);
          setLoadError(null);
        }}
        onDeleteSession={handleDeleteSession}
      />

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top Bar Contract: 3 clean zones, single row, whitespace-nowrap */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="Open study sessions menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 min-w-0 text-sm">
              <span className="font-bold text-slate-900 font-display lg:hidden whitespace-nowrap shrink-0">
                Parhai
              </span>
              {!isCreatingNew && activeSession ? (
                <>
                  <span
                    className="text-slate-300 lg:hidden"
                    aria-hidden="true"
                  >
                    /
                  </span>
                  <span className="font-semibold text-slate-900 truncate max-w-[200px] sm:max-w-md">
                    {activeSession.title}
                  </span>
                  <span className="hidden md:inline text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="hidden md:inline text-xs text-slate-500 whitespace-nowrap shrink-0">
                    {activeSession.subject}
                  </span>
                </>
              ) : (
                <span className="hidden lg:inline font-medium text-slate-600 whitespace-nowrap">
                  New Study Session
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {!isCreatingNew && (
              <button
                type="button"
                onClick={() => setIsCreatingNew(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Material</span>
              </button>
            )}
          </div>
        </header>

        {/* Workspace Mode Toolbar (shown when studying an active session) */}
        {!isCreatingNew && activeSession && !isSessionLoading && (
          <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
            {/* Study Tool Tabs */}
            <nav
              aria-label="Study workspace sections"
              className="flex items-center gap-1 overflow-x-auto no-scrollbar"
            >
              {tabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                      isActive
                        ? 'bg-blue-50 text-blue-800 font-semibold'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>

            {/* Teaching Language Switch */}
            <div
              className="inline-flex items-center p-1 bg-slate-100 rounded-lg self-start sm:self-auto shrink-0"
              role="group"
              aria-label="Teaching language"
            >
              <button
                type="button"
                onClick={() => setLanguage('english')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[32px] ${
                  language === 'english'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Simple English
              </button>
              <button
                type="button"
                onClick={() => setLanguage('roman_urdu')}
                className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[32px] ${
                  language === 'roman_urdu'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Roman Urdu
              </button>
            </div>
          </div>
        )}

        {/* Main Scrollable Viewport */}
        <main className="flex-1 overflow-y-auto">
          {loadError && (
            <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-6">
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{loadError}</span>
              </div>
            </div>
          )}

          {isInitialLoading || isSessionLoading ? (
            <div className="h-full min-h-[320px] flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-blue-700" />
              <span className="text-sm font-medium">
                Loading your study desk...
              </span>
            </div>
          ) : isCreatingNew || !activeSession ? (
            <NewSessionWorkspace
              preferredLanguage={language}
              onLanguageChange={setLanguage}
              onSessionCreated={handleSessionCreated}
            />
          ) : activeTab === 'summary' ? (
            <SummaryView
              session={activeSession}
              allSessions={sessions}
              language={language}
              onSessionUpdated={handleSessionUpdated}
              onJumpToExplain={handleJumpToExplain}
              onSwitchTab={setActiveTab}
              onSelectSession={handleSelectSession}
            />
          ) : activeTab === 'explain' ? (
            <ConceptExplainerView
              session={activeSession}
              language={language}
              initialConcept={explainConceptSeed}
              onConsumeInitialConcept={() => setExplainConceptSeed(null)}
              onSessionUpdated={handleSessionUpdated}
            />
          ) : activeTab === 'quiz' ? (
            <QuizView
              session={activeSession}
              language={language}
              onSessionUpdated={handleSessionUpdated}
              onJumpToExplain={handleJumpToExplain}
            />
          ) : (
            <AskNotesView
              session={activeSession}
              language={language}
              onSessionUpdated={handleSessionUpdated}
            />
          )}
        </main>
      </div>
    </div>
  );
}
