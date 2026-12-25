import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Flame,
  CheckCircle2,
  Droplet,
  Clock
} from 'lucide-react';
import { formatDateHeading, getLocalDateKey } from '../utils/time';

export default function SummaryBar({
  dateKey,
  onPrevDate,
  onNextDate,
  onToday,
  onPickDate,
  summary
}) {
  const todayKey = getLocalDateKey();
  const isToday = dateKey === todayKey;

  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (summary.percent / 100) * circumference;

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        {/* Progress Ring + Date Controls */}
        <div className="flex items-center gap-4 sm:gap-5">
          <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
            <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
              <circle
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                strokeWidth="9"
                className="stroke-slate-200 dark:stroke-slate-800"
              />
              <circle
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className={`transition-all duration-500 ${
                  summary.allCompleted ? 'stroke-emerald-500' : 'stroke-teal-500'
                }`}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xl font-extrabold tabular-nums">
                {summary.percent}%
              </span>
              <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Done
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={onPrevDate}
                aria-label="Previous day"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
                {formatDateHeading(dateKey)}
              </h2>

              <button
                onClick={onNextDate}
                disabled={isToday}
                aria-label="Next day"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              {!isToday && (
                <button
                  onClick={onToday}
                  className="rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-100 dark:bg-teal-950/60 dark:text-teal-300"
                >
                  Jump to Today
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="date"
                value={dateKey}
                max={todayKey}
                onChange={(e) => e.target.value && onPickDate(e.target.value)}
                aria-label="Pick a date"
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              />
              <span className="text-sm text-slate-600 dark:text-slate-300">
                {summary.allCompleted
                  ? 'All eye drops completed for the day!'
                  : `${summary.remaining} drop${summary.remaining === 1 ? '' : 's'} remaining today`}
              </span>
            </div>
          </div>
        </div>

        {/* Stat Pills */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/70">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Droplet className="h-3.5 w-3.5 text-teal-500" />
              Drops Given
            </div>
            <p className="mt-1 text-xl font-extrabold tabular-nums">
              {summary.totalTaken}
              <span className="text-sm font-medium text-slate-400">
                {' '}
                / {summary.totalTarget}
              </span>
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/70">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Clock className="h-3.5 w-3.5 text-sky-500" />
              Remaining
            </div>
            <p className="mt-1 text-xl font-extrabold tabular-nums">
              {summary.remaining}
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/70">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              Completed
            </div>
            <p className="mt-1 text-xl font-extrabold tabular-nums">
              {summary.completedMeds}
              <span className="text-sm font-medium text-slate-400">
                {' '}
                / {summary.totalMeds}
              </span>
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/70">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
              <Flame className="h-3.5 w-3.5 text-amber-500" />
              Streak
            </div>
            <p className="mt-1 text-xl font-extrabold tabular-nums">
              {summary.streak}
              <span className="text-xs font-medium text-slate-400 ml-1">
                {summary.streak === 1 ? 'day' : 'days'}
              </span>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
