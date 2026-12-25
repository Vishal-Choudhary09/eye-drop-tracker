import React, { useState } from 'react';
import {
  Droplet,
  Undo2,
  Check,
  Clock,
  Pencil,
  Trash2,
  Eye,
  PlusCircle
} from 'lucide-react';
import { getTheme } from '../utils/colors';
import { formatTime, getEyeSideLabel, getNextDueInfo } from '../utils/time';

export default function DropCard({
  med,
  nowMs,
  isToday,
  busy,
  onLogDrop,
  onUndoLast,
  onEdit,
  onDelete,
  onLogPast
}) {
  const theme = getTheme(med.color);
  const [pulse, setPulse] = useState(false);

  const due = getNextDueInfo(med, nowMs, isToday);
  const usePips = med.dailyTarget <= 12;

  const recentTimes = (med.entries || [])
    .slice(0, 6)
    .map((e) => formatTime(e.takenAt))
    .reverse();

  function handleTap() {
    setPulse(true);
    setTimeout(() => setPulse(false), 260);
    onLogDrop(med);
  }

  return (
    <article
      className={`flex flex-col rounded-2xl border border-t-4 border-slate-200/90 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-slate-800 dark:bg-slate-900 ${
        theme.borderTop
      } ${med.completed ? 'ring-1 ring-emerald-400/40 dark:ring-emerald-600/30' : ''} ${
        pulse ? 'animate-pop' : ''
      }`}
    >
      {/* Top Row */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold tracking-tight truncate">
              {med.name}
            </h3>
            {med.completed && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300">
                <Check className="h-3 w-3" />
                Done
              </span>
            )}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-bold ring-1 ring-inset ${theme.badge}`}
            >
              {med.dailyTarget}× / day
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <Eye className="h-3 w-3" />
              {getEyeSideLabel(med.eyeSide)}
            </span>
            {med.dosageNote && (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                • {med.dosageNote}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => onEdit(med)}
            aria-label={`Edit ${med.name}`}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            onClick={() => onDelete(med)}
            aria-label={`Remove ${med.name}`}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Big Count Display */}
      <div className="mt-5 flex items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-1.5">
          <span className="text-4xl font-extrabold tracking-tight tabular-nums">
            {med.count}
          </span>
          <span className="text-lg font-semibold text-slate-400 tabular-nums">
            / {med.dailyTarget}
          </span>
          <span className="ml-1 text-xs font-medium text-slate-500 dark:text-slate-400">
            times
          </span>
        </div>

        <span
          className={`text-xs font-semibold ${
            med.completed
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {med.completed
            ? med.overTarget > 0
              ? `+${med.overTarget} extra`
              : 'Target reached'
            : `${med.remaining} left today`}
        </span>
      </div>

      {/* Segmented Dose Pips (visualizes 8, 4, 3 drops clearly!) */}
      <div className="mt-3">
        {usePips ? (
          <div
            className="grid gap-1.5"
            style={{
              gridTemplateColumns: `repeat(${med.dailyTarget}, minmax(0, 1fr))`
            }}
            aria-label={`${med.count} of ${med.dailyTarget} drops taken`}
          >
            {Array.from({ length: med.dailyTarget }).map((_, idx) => {
              const filled = idx < med.count;
              return (
                <div
                  key={idx}
                  className={`h-3.5 rounded-full transition-all duration-300 ${
                    filled ? theme.pipFilled : theme.pipEmpty
                  }`}
                />
              );
            })}
          </div>
        ) : (
          <div className="h-3.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-all duration-300 ${theme.bar}`}
              style={{ width: `${med.percent}%` }}
            />
          </div>
        )}
      </div>

      {/* Last Taken & Next Due */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
          <Clock className="h-3.5 w-3.5" />
          Last:{' '}
          <strong className="font-semibold text-slate-700 dark:text-slate-200">
            {formatTime(med.lastTakenAt)}
          </strong>
        </span>

        {due && (
          <span
            className={`font-semibold ${
              due.state === 'done'
                ? 'text-emerald-600 dark:text-emerald-400'
                : due.state === 'overdue'
                ? 'text-amber-600 dark:text-amber-400'
                : due.state === 'due'
                ? 'text-teal-600 dark:text-teal-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {due.label}
          </span>
        )}
      </div>

      {/* Recent Time Chips */}
      {recentTimes.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {recentTimes.map((timeStr, idx) => (
            <span
              key={`${timeStr}-${idx}`}
              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums ${theme.chip}`}
            >
              {timeStr}
            </span>
          ))}
          {med.entries.length > 6 && (
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              +{med.entries.length - 6} more
            </span>
          )}
        </div>
      )}

      {/* Primary Action Buttons */}
      <div className="mt-auto pt-5 flex items-center gap-2">
        <button
          onClick={handleTap}
          disabled={busy}
          className={`flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-base font-bold transition active:scale-[0.98] disabled:opacity-60 ${
            med.completed
              ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm shadow-emerald-600/20'
              : theme.button
          }`}
        >
          <Droplet className="h-5 w-5 fill-current" />
          {med.completed ? 'Log Extra (+1)' : '+1 Drop Done'}
        </button>

        <button
          onClick={() => onUndoLast(med)}
          disabled={busy || med.count === 0}
          title="Undo last drop entry"
          aria-label={`Undo last drop for ${med.name}`}
          className="inline-flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-35 disabled:cursor-not-allowed dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
        >
          <Undo2 className="h-5 w-5" />
        </button>
      </div>

      {/* Subtle manual past-time entry trigger */}
      <button
        onClick={() => onLogPast(med)}
        className="mt-2.5 inline-flex items-center justify-center gap-1 text-xs font-medium text-slate-500 transition hover:text-teal-600 dark:text-slate-400 dark:hover:text-teal-400"
      >
        <PlusCircle className="h-3.5 w-3.5" />
        Add missed time / note
      </button>
    </article>
  );
}
