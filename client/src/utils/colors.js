export const COLOR_THEMES = {
  teal: {
    name: 'Teal',
    dot: 'bg-teal-500',
    badge:
      'bg-teal-50 text-teal-700 ring-teal-200/80 dark:bg-teal-950/60 dark:text-teal-300 dark:ring-teal-800/70',
    borderTop: 'border-t-teal-500',
    pipFilled: 'bg-teal-500 shadow-sm shadow-teal-500/30',
    pipEmpty: 'bg-slate-200 dark:bg-slate-700/80',
    bar: 'bg-teal-500',
    button:
      'bg-teal-600 hover:bg-teal-700 active:bg-teal-800 text-white shadow-sm shadow-teal-600/25',
    chip: 'bg-teal-50 text-teal-800 dark:bg-teal-950/50 dark:text-teal-200',
    softBg: 'bg-teal-500/10 text-teal-600 dark:text-teal-300',
    ring: 'ring-teal-500'
  },
  sky: {
    name: 'Sky',
    dot: 'bg-sky-500',
    badge:
      'bg-sky-50 text-sky-700 ring-sky-200/80 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-800/70',
    borderTop: 'border-t-sky-500',
    pipFilled: 'bg-sky-500 shadow-sm shadow-sky-500/30',
    pipEmpty: 'bg-slate-200 dark:bg-slate-700/80',
    bar: 'bg-sky-500',
    button:
      'bg-sky-600 hover:bg-sky-700 active:bg-sky-800 text-white shadow-sm shadow-sky-600/25',
    chip: 'bg-sky-50 text-sky-800 dark:bg-sky-950/50 dark:text-sky-200',
    softBg: 'bg-sky-500/10 text-sky-600 dark:text-sky-300',
    ring: 'ring-sky-500'
  },
  indigo: {
    name: 'Indigo',
    dot: 'bg-indigo-500',
    badge:
      'bg-indigo-50 text-indigo-700 ring-indigo-200/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:ring-indigo-800/70',
    borderTop: 'border-t-indigo-500',
    pipFilled: 'bg-indigo-500 shadow-sm shadow-indigo-500/30',
    pipEmpty: 'bg-slate-200 dark:bg-slate-700/80',
    bar: 'bg-indigo-500',
    button:
      'bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white shadow-sm shadow-indigo-600/25',
    chip: 'bg-indigo-50 text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200',
    softBg: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-300',
    ring: 'ring-indigo-500'
  },
  emerald: {
    name: 'Emerald',
    dot: 'bg-emerald-500',
    badge:
      'bg-emerald-50 text-emerald-700 ring-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/70',
    borderTop: 'border-t-emerald-500',
    pipFilled: 'bg-emerald-500 shadow-sm shadow-emerald-500/30',
    pipEmpty: 'bg-slate-200 dark:bg-slate-700/80',
    bar: 'bg-emerald-500',
    button:
      'bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white shadow-sm shadow-emerald-600/25',
    chip: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200',
    softBg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300',
    ring: 'ring-emerald-500'
  },
  amber: {
    name: 'Amber',
    dot: 'bg-amber-500',
    badge:
      'bg-amber-50 text-amber-700 ring-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/70',
    borderTop: 'border-t-amber-500',
    pipFilled: 'bg-amber-500 shadow-sm shadow-amber-500/30',
    pipEmpty: 'bg-slate-200 dark:bg-slate-700/80',
    bar: 'bg-amber-500',
    button:
      'bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white shadow-sm shadow-amber-600/25',
    chip: 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200',
    softBg: 'bg-amber-500/10 text-amber-600 dark:text-amber-300',
    ring: 'ring-amber-500'
  },
  rose: {
    name: 'Rose',
    dot: 'bg-rose-500',
    badge:
      'bg-rose-50 text-rose-700 ring-rose-200/80 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-800/70',
    borderTop: 'border-t-rose-500',
    pipFilled: 'bg-rose-500 shadow-sm shadow-rose-500/30',
    pipEmpty: 'bg-slate-200 dark:bg-slate-700/80',
    bar: 'bg-rose-500',
    button:
      'bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white shadow-sm shadow-rose-600/25',
    chip: 'bg-rose-50 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200',
    softBg: 'bg-rose-500/10 text-rose-600 dark:text-rose-300',
    ring: 'ring-rose-500'
  }
};

export function getTheme(color) {
  return COLOR_THEMES[color] || COLOR_THEMES.teal;
}
