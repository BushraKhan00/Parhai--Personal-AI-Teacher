import { useMemo, useState } from 'react';
import {
  BookOpen,
  FileText,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { StudySessionListItem } from '../types';
import { formatRelativeDate } from '../lib/api';

interface SidebarProps {
  sessions: StudySessionListItem[];
  activeSessionId: string | null;
  isCreatingNew: boolean;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  onSelectSession: (id: string) => void;
  onStartNew: () => void;
  onDeleteSession: (id: string) => Promise<void>;
}

export function Sidebar({
  sessions,
  activeSessionId,
  isCreatingNew,
  isOpenMobile,
  onCloseMobile,
  onSelectSession,
  onStartNew,
  onDeleteSession,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.subject.toLowerCase().includes(q)
    );
  }, [sessions, searchQuery]);

  const stats = useMemo(() => {
    const scored = sessions.filter((s) => s.bestQuizScore !== null);
    const avgScore =
      scored.length > 0
        ? Math.round(
            scored.reduce((acc, s) => acc + (s.bestQuizScore ?? 0), 0) /
              scored.length
          )
        : null;
    const totalQuizzes = sessions.reduce((acc, s) => acc + s.quizCount, 0);
    return {
      totalSessions: sessions.length,
      totalQuizzes,
      avgScore,
    };
  }, [sessions]);

  const handleConfirmDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteSession(id);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-[272px]">
      {/* Brand Header */}
      <div className="flex items-center justify-between h-14 px-5 border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={onStartNew}
          className="text-xl font-bold tracking-tight text-slate-900 font-display whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
        >
          Parhai
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-2 -mr-2 text-slate-500 hover:text-slate-900 rounded-md min-h-[40px] min-w-[40px] flex items-center justify-center"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Primary Action & Search */}
      <div className="p-4 space-y-3 border-b border-slate-100 shrink-0">
        <button
          type="button"
          onClick={() => {
            onStartNew();
            onCloseMobile();
          }}
          className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[42px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 ${
            isCreatingNew
              ? 'bg-blue-700 text-white'
              : 'bg-slate-900 text-white hover:bg-slate-800'
          }`}
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>New Study Session</span>
        </button>

        {sessions.length > 0 && (
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search sessions..."
              aria-label="Search study sessions"
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-600 transition-colors"
            />
          </div>
        )}
      </div>

      {/* Session List */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
        <div className="px-2 pb-1.5 flex items-center justify-between text-xs font-medium text-slate-500">
          <span>Study Sessions</span>
          <span className="tabular-nums">{filteredSessions.length}</span>
        </div>

        {sessions.length === 0 ? (
          <div className="px-2 py-8 text-center">
            <p className="text-sm text-slate-500 leading-relaxed">
              No saved sessions yet. Upload a PDF or paste lecture notes to begin.
            </p>
          </div>
        ) : filteredSessions.length === 0 ? (
          <div className="px-2 py-6 text-center">
            <p className="text-sm text-slate-500">
              No sessions match "{searchQuery}".
            </p>
          </div>
        ) : (
          filteredSessions.map((session) => {
            const isActive = !isCreatingNew && session.id === activeSessionId;
            const isConfirming = confirmDeleteId === session.id;

            return (
              <div
                key={session.id}
                className={`group rounded-lg transition-colors ${
                  isActive
                    ? 'bg-blue-50/80 border border-blue-200'
                    : 'hover:bg-slate-50 border border-transparent'
                }`}
              >
                <div className="flex items-start gap-2.5 p-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSession(session.id);
                      onCloseMobile();
                    }}
                    className="flex-1 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                  >
                    <div className="flex items-center gap-2">
                      {session.sourceType === 'pdf' ? (
                        <FileText
                          className={`w-4 h-4 shrink-0 ${
                            isActive ? 'text-blue-700' : 'text-slate-400'
                          }`}
                        />
                      ) : (
                        <BookOpen
                          className={`w-4 h-4 shrink-0 ${
                            isActive ? 'text-blue-700' : 'text-slate-400'
                          }`}
                        />
                      )}
                      <span
                        className={`text-sm font-semibold truncate ${
                          isActive ? 'text-blue-950' : 'text-slate-900'
                        }`}
                      >
                        {session.title}
                      </span>
                    </div>
                    <div className="mt-1 pl-6 flex items-center gap-1.5 text-xs text-slate-500 truncate tabular-nums">
                      <span className="truncate">{session.subject}</span>
                      <span aria-hidden="true">·</span>
                      <span className="shrink-0">
                        {formatRelativeDate(session.updatedAt)}
                      </span>
                      {session.bestQuizScore !== null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-700 font-medium shrink-0">
                            {session.bestQuizScore}%
                          </span>
                        </>
                      )}
                    </div>
                  </button>

                  {!isConfirming && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(session.id)}
                      aria-label={`Delete ${session.title}`}
                      className="opacity-70 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100 p-1.5 text-slate-400 hover:text-rose-600 rounded transition-opacity shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {isConfirming && (
                  <div className="px-2.5 pb-2.5 pt-1 flex items-center justify-between gap-2 border-t border-slate-200/70">
                    <span className="text-xs text-slate-600">Delete session?</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 rounded"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === session.id}
                        onClick={() => handleConfirmDelete(session.id)}
                        className="px-2.5 py-1 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded disabled:opacity-50"
                      >
                        {deletingId === session.id ? 'Deleting...' : 'Delete'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Footer Study Metrics */}
      <div className="p-4 border-t border-slate-200 bg-slate-50/70 shrink-0">
        <div className="grid grid-cols-3 gap-2 text-left">
          <div>
            <div className="text-[11px] text-slate-500">Sessions</div>
            <div className="text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
              {stats.totalSessions}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Quizzes</div>
            <div className="text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
              {stats.totalQuizzes}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Avg Best</div>
            <div className="text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
              {stats.avgScore !== null ? `${stats.avgScore}%` : '—'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex shrink-0 h-full">{sidebarContent}</aside>

      {/* Mobile / Tablet Drawer */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
