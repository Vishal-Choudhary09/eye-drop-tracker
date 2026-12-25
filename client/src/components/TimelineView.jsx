import React, { useState } from 'react';
import { Trash2, Pencil, Check, X, Clock, Droplets } from 'lucide-react';
import { getTheme } from '../utils/colors';
import {
  formatDateHeading,
  formatTime,
  getEyeSideLabel,
  toTimeInputValue,
  combineDateKeyAndTime
} from '../utils/time';

export default function TimelineView({
  dateKey,
  timeline,
  onUpdateEntry,
  onDeleteEntry
}) {
  const [editingId, setEditingId] = useState(null);
  const [timeVal, setTimeVal] = useState('');
  const [noteVal, setNoteVal] = useState('');
  const [sideVal, setSideVal] = useState('both');

  function startEdit(entry) {
    setEditingId(entry._id);
    setTimeVal(toTimeInputValue(entry.takenAt));
    setNoteVal(entry.note || '');
    setSideVal(entry.eyeSide || 'both');
  }

  async function saveEdit(entry) {
    await onUpdateEntry(entry._id, {
      takenAt: combineDateKeyAndTime(entry.dateKey, timeVal),
      eyeSide: sideVal,
      note: noteVal.trim()
    });
    setEditingId(null);
  }

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h2 className="text-lg font-bold">
            Entry Log — {formatDateHeading(dateKey)}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Every drop entry is automatically stored with its exact timestamp.
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700 tabular-nums dark:bg-slate-800 dark:text-slate-200">
          {timeline.length} {timeline.length === 1 ? 'entry' : 'entries'}
        </span>
      </div>

      {timeline.length === 0 ? (
        <div className="py-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800">
            <Droplets className="h-6 w-6" />
          </div>
          <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-300">
            No drops logged on {dateKey}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Tap &ldquo;+1 Drop Done&rdquo; on the Daily Drops tab to record an entry.
          </p>
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
          {timeline.map((entry) => {
            const theme = getTheme(entry.medicationColor);
            const isEditing = editingId === entry._id;

            return (
              <li key={entry._id} className="py-3.5 first:pt-1 last:pb-1">
                {isEditing ? (
                  <div className="flex flex-col gap-3 rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/70">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold">{entry.medicationName}</span>
                      <input
                        type="time"
                        value={timeVal}
                        onChange={(e) => setTimeVal(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold tabular-nums dark:border-slate-600 dark:bg-slate-900"
                      />
                      <select
                        value={sideVal}
                        onChange={(e) => setSideVal(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium dark:border-slate-600 dark:bg-slate-900"
                      >
                        <option value="both">Both eyes</option>
                        <option value="left">Left eye</option>
                        <option value="right">Right eye</option>
                      </select>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={noteVal}
                        onChange={(e) => setNoteVal(e.target.value)}
                        placeholder="Add a note..."
                        className="flex-1 min-w-[160px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-600 dark:bg-slate-900"
                      />
                      <button
                        onClick={() => saveEdit(entry)}
                        className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-700"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Save
                      </button>
                      <button
                        onClick={() => setEditingId(null)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium dark:border-slate-600"
                      >
                        <X className="h-3.5 w-3.5" />
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`h-3 w-3 shrink-0 rounded-full ${theme.dot}`} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold truncate">
                            {entry.medicationName}
                          </span>
                          <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {getEyeSideLabel(entry.eyeSide)}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Clock className="h-3 w-3" />
                            {formatTime(entry.takenAt)}
                          </span>
                          {entry.note && <span>• {entry.note}</span>}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => startEdit(entry)}
                        aria-label="Edit entry"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => onDeleteEntry(entry._id)}
                        aria-label="Delete entry"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
