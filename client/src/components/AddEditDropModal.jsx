import React, { useEffect, useState } from 'react';
import { X, Droplets } from 'lucide-react';
import { COLOR_THEMES } from '../utils/colors';

const FREQUENCY_PRESETS = [
  { value: 8, label: '8× / day', hint: 'Every ~2h' },
  { value: 4, label: '4× / day', hint: 'Every ~4h' },
  { value: 3, label: '3× / day', hint: 'Every ~5h' },
  { value: 6, label: '6× / day', hint: 'Every ~2.5h' },
  { value: 2, label: '2× / day', hint: 'Morning & night' },
  { value: 1, label: '1× / day', hint: 'Once daily' }
];

const EYE_OPTIONS = [
  { value: 'both', label: 'Both Eyes' },
  { value: 'left', label: 'Left Eye' },
  { value: 'right', label: 'Right Eye' }
];

export default function AddEditDropModal({ open, initial, onClose, onSave }) {
  const [name, setName] = useState('');
  const [dailyTarget, setDailyTarget] = useState(4);
  const [eyeSide, setEyeSide] = useState('both');
  const [dosageNote, setDosageNote] = useState('1 drop each eye');
  const [intervalHours, setIntervalHours] = useState('');
  const [color, setColor] = useState('teal');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (initial) {
      setName(initial.name || '');
      setDailyTarget(initial.dailyTarget || 4);
      setEyeSide(initial.eyeSide || 'both');
      setDosageNote(initial.dosageNote || '1 drop');
      setIntervalHours(initial.intervalHours ? String(initial.intervalHours) : '');
      setColor(initial.color || 'teal');
      setNotes(initial.notes || '');
    } else {
      setName('');
      setDailyTarget(4);
      setEyeSide('both');
      setDosageNote('1 drop each eye');
      setIntervalHours('4');
      setColor('teal');
      setNotes('');
    }
    setError('');
  }, [open, initial]);

  if (!open) return null;

  function applyPreset(val) {
    setDailyTarget(val);
    const suggested = Math.max(0.5, Math.round((16 / val) * 2) / 2);
    setIntervalHours(String(suggested));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter an eye drop name.');
      return;
    }
    const targetNum = Number(dailyTarget);
    if (!Number.isInteger(targetNum) || targetNum < 1 || targetNum > 24) {
      setError('Daily target must be a whole number between 1 and 24.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSave({
        name: name.trim(),
        dailyTarget: targetNum,
        eyeSide,
        dosageNote: dosageNote.trim() || '1 drop',
        intervalHours: intervalHours ? Number(intervalHours) : null,
        color,
        notes: notes.trim()
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Could not save eye drop.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drop-modal-title"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900 animate-slideUp">
        <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-950/70 dark:text-teal-300">
              <Droplets className="h-5 w-5" />
            </div>
            <h2 id="drop-modal-title" className="text-lg font-bold">
              {initial ? 'Edit Eye Drop' : 'Add New Eye Drop'}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700 dark:border-rose-800/80 dark:bg-rose-950/60 dark:text-rose-300">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="drop-name"
              className="block text-sm font-semibold text-slate-700 dark:text-slate-200"
            >
              Eye Drop Name
            </label>
            <input
              id="drop-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Refresh Tears, Moxifloxacin, Pred Forte"
              maxLength={80}
              autoFocus
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <span className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
              How many times a day?
            </span>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {FREQUENCY_PRESETS.map((preset) => {
                const active = Number(dailyTarget) === preset.value;
                return (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => applyPreset(preset.value)}
                    className={`rounded-xl border px-3 py-2.5 text-left transition ${
                      active
                        ? 'border-teal-500 bg-teal-50 text-teal-800 ring-2 ring-teal-500/25 dark:bg-teal-950/70 dark:text-teal-200'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="text-sm font-bold">{preset.label}</div>
                    <div className="text-[11px] opacity-75">{preset.hint}</div>
                  </button>
                );
              })}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="custom-target"
                  className="block text-xs font-medium text-slate-500 dark:text-slate-400"
                >
                  Custom times/day (1–24)
                </label>
                <input
                  id="custom-target"
                  type="number"
                  min={1}
                  max={24}
                  value={dailyTarget}
                  onChange={(e) => setDailyTarget(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold tabular-nums focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label
                  htmlFor="interval-hours"
                  className="block text-xs font-medium text-slate-500 dark:text-slate-400"
                >
                  Spacing (hours apart)
                </label>
                <input
                  id="interval-hours"
                  type="number"
                  min={0.5}
                  max={24}
                  step={0.5}
                  value={intervalHours}
                  onChange={(e) => setIntervalHours(e.target.value)}
                  placeholder="Auto"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold tabular-nums focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Which eye?
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                {EYE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setEyeSide(opt.value)}
                    className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                      eyeSide === opt.value
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {opt.label.replace(' Eye', '').replace(' Eyes', '')}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="dosage-note"
                className="block text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                Dose label
              </label>
              <input
                id="dosage-note"
                type="text"
                value={dosageNote}
                onChange={(e) => setDosageNote(e.target.value)}
                placeholder="1 drop each eye"
                maxLength={60}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          <div>
            <span className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
              Card Color
            </span>
            <div className="mt-2 flex flex-wrap gap-2.5">
              {Object.entries(COLOR_THEMES).map(([key, theme]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setColor(key)}
                  aria-label={theme.name}
                  className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
                    color === key
                      ? `ring-2 ring-offset-2 dark:ring-offset-slate-900 ${theme.ring}`
                      : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  <span className={`h-6 w-6 rounded-full ${theme.dot}`} />
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="drop-notes"
              className="block text-sm font-semibold text-slate-700 dark:text-slate-200"
            >
              Doctor / Bottle Notes (optional)
            </label>
            <textarea
              id="drop-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Wait 5 minutes before putting the next drop"
              maxLength={300}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-teal-700 disabled:opacity-60"
            >
              {saving ? 'Saving...' : initial ? 'Save Changes' : 'Add Eye Drop'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
