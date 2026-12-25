import React from 'react';
import { CheckCircle2, AlertCircle, Undo2, X } from 'lucide-react';

export default function Toast({ toast, onUndo, onDismiss }) {
  if (!toast) return null;

  const isError = toast.type === 'error';

  return (
    <div className="fixed bottom-5 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 animate-slideUp">
      <div
        className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 shadow-xl ${
          isError
            ? 'border-rose-200 bg-rose-600 text-white dark:border-rose-700'
            : 'border-slate-800 bg-slate-900 text-white dark:border-slate-700 dark:bg-slate-800'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {isError ? (
            <AlertCircle className="h-5 w-5 shrink-0" />
          ) : (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
          )}
          <span className="text-sm font-medium truncate">{toast.message}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {toast.canUndo && (
            <button
              onClick={onUndo}
              className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-xs font-bold text-white transition hover:bg-white/25"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Undo
            </button>
          )}
          <button
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="rounded-lg p-1 text-white/70 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
