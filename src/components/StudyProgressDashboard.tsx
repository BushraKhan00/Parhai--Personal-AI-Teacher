import { useMemo, useState } from 'react';
import { ArrowRight, BarChart3, CheckCircle2, XCircle } from 'lucide-react';
import type {
  StudyLanguage,
  StudySession,
  StudySessionListItem,
  StudyTab,
} from '../types';
import { formatRelativeDate } from '../lib/api';

interface StudyProgressDashboardProps {
  session: StudySession;
  allSessions: StudySessionListItem[];
  language: StudyLanguage;
  onSwitchTab: (tab: StudyTab) => void;
  onJumpToExplain: (concept: string) => void;
  onSelectSession?: (id: string) => void;
}

export function StudyProgressDashboard({
  session,
  allSessions,
  language,
  onSwitchTab,
  onJumpToExplain,
  onSelectSession,
}: StudyProgressDashboardProps) {
  const [scope, setScope] = useState<'session' | 'overall'>('session');
  const [hoveredQuizIdx, setHoveredQuizIdx] = useState<number | null>(null);

  const sessionMetrics = useMemo(() => {
    // Chronological order (oldest -> newest) for score progression chart
    const completedQuizzes = [...session.quizzes]
      .filter((q) => Boolean(q.attempt))
      .reverse();

    const totalCompleted = completedQuizzes.length;
    const totalGenerated = session.quizzes.length;
    const percentages = completedQuizzes.map((q) => q.attempt!.percentage);
    const avgScore =
      percentages.length > 0
        ? Math.round(
            percentages.reduce((acc, val) => acc + val, 0) / percentages.length
          )
        : null;
    const bestScore =
      percentages.length > 0 ? Math.max(...percentages) : null;

    const totalCorrect = completedQuizzes.reduce(
      (acc, q) => acc + q.attempt!.score,
      0
    );
    const totalQuestions = completedQuizzes.reduce(
      (acc, q) => acc + q.attempt!.total,
      0
    );
    const totalMissed = Math.max(0, totalQuestions - totalCorrect);

    const weakConceptCounts = new Map<string, number>();
    completedQuizzes.forEach((q) => {
      q.attempt?.weakConcepts.forEach((concept) => {
        weakConceptCounts.set(
          concept,
          (weakConceptCounts.get(concept) ?? 0) + 1
        );
      });
    });
    const weakConcepts = Array.from(weakConceptCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([concept, count]) => ({ concept, count }));

    const userQuestionsAsked = session.chatMessages.filter(
      (m) => m.role === 'user'
    ).length;

    return {
      completedQuizzes,
      totalCompleted,
      totalGenerated,
      avgScore,
      bestScore,
      totalCorrect,
      totalQuestions,
      totalMissed,
      weakConcepts,
      conceptsExplained: session.explanations.length,
      userQuestionsAsked,
    };
  }, [session]);

  const overallMetrics = useMemo(() => {
    const totalCompletedQuizzes = allSessions.reduce(
      (acc, s) => acc + (s.completedQuizCount ?? 0),
      0
    );
    const scoredSessions = allSessions.filter(
      (s) => s.averageQuizScore !== null
    );
    const overallAverage =
      scoredSessions.length > 0
        ? Math.round(
            scoredSessions.reduce(
              (acc, s) => acc + (s.averageQuizScore ?? 0),
              0
            ) / scoredSessions.length
          )
        : null;
    const bestScores = allSessions
      .map((s) => s.bestQuizScore)
      .filter((v): v is number => v !== null);
    const highestScore =
      bestScores.length > 0 ? Math.max(...bestScores) : null;

    return {
      totalSessions: allSessions.length,
      totalCompletedQuizzes,
      overallAverage,
      highestScore,
      scoredSessions,
    };
  }, [allSessions]);

  const activeQuizPoint =
    hoveredQuizIdx !== null
      ? sessionMetrics.completedQuizzes[hoveredQuizIdx] ?? null
      : sessionMetrics.completedQuizzes[
          sessionMetrics.completedQuizzes.length - 1
        ] ?? null;

  // Donut chart geometry
  const donutRadius = 42;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const accuracyRatio =
    sessionMetrics.totalQuestions > 0
      ? sessionMetrics.totalCorrect / sessionMetrics.totalQuestions
      : 0;
  const correctStrokeLength = donutCircumference * accuracyRatio;

  // Bar chart geometry
  const chartWidth = 440;
  const chartHeight = 180;
  const padLeft = 36;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 28;
  const plotWidth = chartWidth - padLeft - padRight;
  const plotHeight = chartHeight - padTop - padBottom;
  const quizzesForChart = sessionMetrics.completedQuizzes.slice(-8);

  return (
    <section
      aria-label="Student Progress Dashboard"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-7 space-y-6"
    >
      {/* Header + Scope Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <div className="text-xs font-medium text-slate-500">
            Progress Dashboard
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 font-display mt-0.5">
            {language === 'roman_urdu'
              ? 'Aap ki Parhai Progress'
              : 'Your Learning Progress'}
          </h2>
        </div>

        <div
          className="inline-flex items-center p-1 bg-slate-100 rounded-lg self-start sm:self-auto shrink-0"
          role="group"
          aria-label="Progress dashboard scope"
        >
          <button
            type="button"
            onClick={() => setScope('session')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[34px] ${
              scope === 'session'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            This Session
          </button>
          <button
            type="button"
            onClick={() => setScope('overall')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[34px] ${
              scope === 'overall'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Sessions
          </button>
        </div>
      </div>

      {scope === 'session' ? (
        <>
          {/* 4-Column KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border border-slate-200 rounded-xl bg-slate-50/50">
            <div className="p-4">
              <div className="text-xs font-medium text-slate-500">
                Quizzes Completed
              </div>
              <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                <span className="text-2xl font-bold text-slate-900 font-display">
                  {sessionMetrics.totalCompleted}
                </span>
                {sessionMetrics.totalGenerated >
                  sessionMetrics.totalCompleted && (
                  <span className="text-xs text-slate-500">
                    of {sessionMetrics.totalGenerated}
                  </span>
                )}
              </div>
            </div>

            <div className="p-4">
              <div className="text-xs font-medium text-slate-500">
                Average Quiz Score
              </div>
              <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                <span className="text-2xl font-bold text-slate-900 font-display">
                  {sessionMetrics.avgScore !== null
                    ? `${sessionMetrics.avgScore}%`
                    : '—'}
                </span>
                {sessionMetrics.totalQuestions > 0 && (
                  <span className="text-xs text-slate-500">
                    {sessionMetrics.totalCorrect}/{sessionMetrics.totalQuestions}{' '}
                    ans
                  </span>
                )}
              </div>
            </div>

            <div className="p-4">
              <div className="text-xs font-medium text-slate-500">
                Best Score
              </div>
              <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                <span
                  className={`text-2xl font-bold font-display ${
                    sessionMetrics.bestScore !== null &&
                    sessionMetrics.bestScore >= 70
                      ? 'text-emerald-700'
                      : 'text-slate-900'
                  }`}
                >
                  {sessionMetrics.bestScore !== null
                    ? `${sessionMetrics.bestScore}%`
                    : '—'}
                </span>
                {sessionMetrics.bestScore !== null && (
                  <span className="text-xs text-slate-500">
                    {sessionMetrics.bestScore >= 70 ? 'Proficient' : 'Reviewing'}
                  </span>
                )}
              </div>
            </div>

            <div className="p-4">
              <div className="text-xs font-medium text-slate-500">
                Study Activity
              </div>
              <div className="mt-1.5 text-sm font-semibold text-slate-900 tabular-nums">
                {sessionMetrics.conceptsExplained} explained ·{' '}
                {sessionMetrics.userQuestionsAsked} asked
              </div>
            </div>
          </div>

          {/* Charts Area */}
          {sessionMetrics.totalCompleted === 0 ? (
            <div className="border border-dashed border-slate-300 rounded-xl p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-50/50">
              <div className="flex items-start gap-3.5 text-left">
                <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-blue-700 shrink-0">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    No completed quizzes yet for this session
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 mt-0.5 max-w-md">
                    {language === 'roman_urdu'
                      ? 'Apna pehla MCQ quiz complete karein taake score chart aur weak topics yahan nazar aayein.'
                      : 'Complete your first MCQ quiz to unlock your score trend chart, answer accuracy breakdown, and focus concepts.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSwitchTab('quiz')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[42px]"
              >
                <span>Take First Quiz</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Chart: Quiz Score Trend */}
              <div className="lg:col-span-7 space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Quiz Score Trend
                  </h3>
                  {activeQuizPoint?.attempt && (
                    <div className="text-xs text-slate-600 tabular-nums">
                      <span className="font-semibold text-slate-900">
                        {activeQuizPoint.title}
                      </span>{' '}
                      · {activeQuizPoint.attempt.score}/
                      {activeQuizPoint.attempt.total} (
                      {activeQuizPoint.attempt.percentage}%)
                    </div>
                  )}
                </div>

                <div className="border border-slate-200 rounded-xl p-3 sm:p-4 bg-slate-50/40">
                  <svg
                    viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                    className="w-full h-auto overflow-visible"
                    role="img"
                    aria-label="Quiz scores bar chart"
                  >
                    {/* Horizontal percentage gridlines */}
                    {[0, 50, 70, 100].map((tick) => {
                      const y =
                        padTop + plotHeight - (tick / 100) * plotHeight;
                      const isTarget = tick === 70;
                      return (
                        <g key={tick}>
                          <line
                            x1={padLeft}
                            x2={chartWidth - padRight}
                            y1={y}
                            y2={y}
                            stroke={isTarget ? '#94a3b8' : '#e2e8f0'}
                            strokeWidth={1}
                            strokeDasharray={isTarget ? '4 4' : undefined}
                          />
                          <text
                            x={padLeft - 8}
                            y={y + 4}
                            textAnchor="end"
                            className="fill-slate-400 text-[10px] font-mono tabular-nums"
                          >
                            {tick}%
                          </text>
                        </g>
                      );
                    })}

                    {/* Bars */}
                    {quizzesForChart.map((quiz, idx) => {
                      const pct = quiz.attempt?.percentage ?? 0;
                      const slotWidth = plotWidth / quizzesForChart.length;
                      const barWidth = Math.min(36, Math.max(16, slotWidth * 0.52));
                      const x = padLeft + idx * slotWidth + (slotWidth - barWidth) / 2;
                      const barHeight = Math.max(4, (pct / 100) * plotHeight);
                      const y = padTop + plotHeight - barHeight;
                      const isPassing = pct >= 70;
                      const isHovered = hoveredQuizIdx === idx;

                      return (
                        <g
                          key={quiz.id}
                          onMouseEnter={() => setHoveredQuizIdx(idx)}
                          onMouseLeave={() => setHoveredQuizIdx(null)}
                          onClick={() => setHoveredQuizIdx(idx)}
                          className="cursor-pointer"
                        >
                          <rect
                            x={x}
                            y={y}
                            width={barWidth}
                            height={barHeight}
                            rx={5}
                            fill={
                              isPassing
                                ? isHovered
                                  ? '#047857'
                                  : '#059669'
                                : isHovered
                                  ? '#1e40af'
                                  : '#1d4ed8'
                            }
                          />
                          <text
                            x={x + barWidth / 2}
                            y={y - 5}
                            textAnchor="middle"
                            className="fill-slate-700 text-[10px] font-mono font-semibold tabular-nums"
                          >
                            {pct}%
                          </text>
                          <text
                            x={x + barWidth / 2}
                            y={chartHeight - 8}
                            textAnchor="middle"
                            className="fill-slate-500 text-[10px] font-mono tabular-nums"
                          >
                            Q{idx + 1}
                          </text>
                        </g>
                      );
                    })}
                  </svg>

                  <div className="mt-2 pt-2 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span>Dashed line indicates 70% mastery target</span>
                    <span>
                      {quizzesForChart.length}{' '}
                      {quizzesForChart.length === 1 ? 'quiz' : 'quizzes'} shown
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Chart: Accuracy Ring & Focus Concepts */}
              <div className="lg:col-span-5 space-y-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  Answer Accuracy Breakdown
                </h3>

                <div className="border border-slate-200 rounded-xl p-4 sm:p-5 bg-slate-50/40 space-y-4">
                  <div className="flex items-center gap-5">
                    {/* Donut Ring */}
                    <div className="relative w-28 h-28 shrink-0">
                      <svg
                        viewBox="0 0 112 112"
                        className="w-full h-full -rotate-90"
                        role="img"
                        aria-label={`Answer accuracy: ${Math.round(accuracyRatio * 100)}% correct`}
                      >
                        <circle
                          cx="56"
                          cy="56"
                          r={donutRadius}
                          fill="none"
                          stroke="#e2e8f0"
                          strokeWidth="12"
                        />
                        <circle
                          cx="56"
                          cy="56"
                          r={donutRadius}
                          fill="none"
                          stroke="#059669"
                          strokeWidth="12"
                          strokeLinecap="round"
                          strokeDasharray={`${correctStrokeLength} ${donutCircumference}`}
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-xl font-bold text-slate-900 font-display tabular-nums">
                          {Math.round(accuracyRatio * 100)}%
                        </span>
                        <span className="text-[10px] text-slate-500">
                          Accuracy
                        </span>
                      </div>
                    </div>

                    {/* Explicit Dual-Coded Legend */}
                    <div className="space-y-2.5 flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>Correct</span>
                        </span>
                        <span className="font-semibold text-slate-900 tabular-nums">
                          {sessionMetrics.totalCorrect}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="inline-flex items-center gap-1.5 text-slate-600 font-medium">
                          <XCircle className="w-4 h-4 shrink-0 text-rose-600" />
                          <span>Missed</span>
                        </span>
                        <span className="font-semibold text-slate-900 tabular-nums">
                          {sessionMetrics.totalMissed}
                        </span>
                      </div>
                      <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span>Total Answered</span>
                        <span className="font-medium text-slate-700 tabular-nums">
                          {sessionMetrics.totalQuestions}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Weak Concepts to Revisit */}
                  {sessionMetrics.weakConcepts.length > 0 && (
                    <div className="pt-3 border-t border-slate-200 space-y-2">
                      <div className="text-xs font-medium text-slate-600">
                        Concepts to review
                      </div>
                      <div className="space-y-1.5">
                        {sessionMetrics.weakConcepts.map((item) => (
                          <div
                            key={item.concept}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="text-slate-700 truncate">
                              {item.concept} ·{' '}
                              <span className="text-slate-500 tabular-nums">
                                {item.count} missed
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => onJumpToExplain(item.concept)}
                              className="font-semibold text-blue-700 hover:text-blue-800 hover:underline whitespace-nowrap shrink-0"
                            >
                              Explain
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      ) : (
        /* Overall Across All Sessions View */
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border border-slate-200 rounded-xl bg-slate-50/50">
            <div className="p-4">
              <div className="text-xs font-medium text-slate-500">
                Study Sessions
              </div>
              <div className="mt-1 text-2xl font-bold text-slate-900 font-display tabular-nums">
                {overallMetrics.totalSessions}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs font-medium text-slate-500">
                Quizzes Completed
              </div>
              <div className="mt-1 text-2xl font-bold text-slate-900 font-display tabular-nums">
                {overallMetrics.totalCompletedQuizzes}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs font-medium text-slate-500">
                Overall Avg Score
              </div>
              <div className="mt-1 text-2xl font-bold text-slate-900 font-display tabular-nums">
                {overallMetrics.overallAverage !== null
                  ? `${overallMetrics.overallAverage}%`
                  : '—'}
              </div>
            </div>
            <div className="p-4">
              <div className="text-xs font-medium text-slate-500">
                Highest Score
              </div>
              <div className="mt-1 text-2xl font-bold text-emerald-700 font-display tabular-nums">
                {overallMetrics.highestScore !== null
                  ? `${overallMetrics.highestScore}%`
                  : '—'}
              </div>
            </div>
          </div>

          {overallMetrics.scoredSessions.length === 0 ? (
            <div className="border border-dashed border-slate-300 rounded-xl p-6 text-center space-y-2 bg-slate-50/50">
              <p className="text-sm font-medium text-slate-700">
                No completed quizzes across your study sessions yet.
              </p>
              <button
                type="button"
                onClick={() => onSwitchTab('quiz')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:text-blue-800 hover:underline"
              >
                <span>Start a quiz in this session</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Average Score by Study Session</span>
                <span>
                  {overallMetrics.scoredSessions.length} scored sessions
                </span>
              </div>
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
                {overallMetrics.scoredSessions.slice(0, 6).map((item) => {
                  const avg = item.averageQuizScore ?? 0;
                  const isCurrent = item.id === session.id;
                  return (
                    <div
                      key={item.id}
                      className={`p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isCurrent ? 'bg-blue-50/40' : 'bg-white'
                      }`}
                    >
                      <div className="min-w-0 sm:w-56 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (!isCurrent && onSelectSession) {
                              onSelectSession(item.id);
                            }
                          }}
                          className={`text-sm font-semibold text-left truncate block w-full ${
                            isCurrent
                              ? 'text-blue-900 cursor-default'
                              : 'text-slate-900 hover:text-blue-700 hover:underline'
                          }`}
                        >
                          {item.title}
                        </button>
                        <div className="text-xs text-slate-500 truncate tabular-nums">
                          {item.subject} · {item.completedQuizCount} quiz
                          {item.completedQuizCount === 1 ? '' : 'zes'} ·{' '}
                          {formatRelativeDate(item.updatedAt)}
                        </div>
                      </div>

                      <div className="flex-1 flex items-center gap-3">
                        <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              avg >= 70 ? 'bg-emerald-600' : 'bg-blue-700'
                            }`}
                            style={{ width: `${Math.max(4, avg)}%` }}
                          />
                        </div>
                        <span className="text-sm font-semibold text-slate-900 tabular-nums w-11 text-right shrink-0">
                          {avg}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
