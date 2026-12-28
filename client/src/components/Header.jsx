import React from 'react';
import {
  Droplets,
  Moon,
  Sun,
  Plus,
  CheckCircle2,
  Loader2,
  CloudOff,
  CalendarDays,
  ListChecks,
  BarChart3,
  ShieldCheck,
  Bell
} from 'lucide-react';

export default function Header({
  activeTab,
  onTabChange,
  darkMode,
  onToggleDark,
  syncStatus,
  onOpenAdd,
  onOpenSecurity,
  onOpenReminders,
  remindersEnabled
}) {
  const tabs = [
    { id: 'today', label: 'Daily Drops', icon: CalendarDays },
    { id: 'log', label: 'Entry Log', icon: ListChecks },
    { id: 'history', label: 'History', icon: BarChart3 }
  ];

  const syncBadge = {
    saved: {
      icon: CheckCircle2,
      text: 'Auto-saved',
      className:
        'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70'
    },
    saving: {
      icon: Loader2,
      text: 'Saving...',
      className:
        'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70',
      spin: true
    },
    error: {
      icon: CloudOff,
      text: 'Sync error',
      className:
        'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/70'
    }
  }[syncStatus || 'saved'];

  const SyncIcon = syncBadge.icon;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/85">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex h-16 items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 to-sky-600 text-white shadow-sm shadow-teal-500/30">
              <Droplets className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight leading-tight">
                DropTrack
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-tight hidden sm:block">
                Eye drop entry &amp; daily count
              </p>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/90">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => onTabChange(tab.id)}
                  className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                    active
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${syncBadge.className}`}
              title="All drop entries are automatically saved to MongoDB"
            >
              <SyncIcon className={`h-3.5 w-3.5 ${syncBadge.spin ? 'animate-spin' : ''}`} />
              {syncBadge.text}
            </span>

            <button
              onClick={onOpenAdd}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Add Drop</span>
            </button>

            <button
              onClick={onOpenReminders}
              aria-label="Free reminders and SMS alerts"
              title="Free Phone / SMS Reminders"
              className={`relative flex h-9 items-center gap-1 rounded-xl border px-2.5 text-xs font-semibold transition ${
                remindersEnabled
                  ? 'border-teal-200/80 bg-teal-50/80 text-teal-700 hover:bg-teal-100 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-300'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              <Bell className="h-4 w-4" />
              <span className="hidden lg:inline">Alerts</span>
              {remindersEnabled && (
                <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-teal-500 ring-2 ring-white dark:ring-slate-900" />
              )}
            </button>

            <button
              onClick={onOpenSecurity}
              aria-label="Security and encryption settings"
              title="Security & AES-256-GCM Encryption"
              className="flex h-9 items-center gap-1 rounded-xl border border-emerald-200/80 bg-emerald-50/80 px-2.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
            >
              <ShieldCheck className="h-4 w-4" />
              <span className="hidden lg:inline">Encrypted</span>
            </button>

            <button
              onClick={onToggleDark}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile tab navigation */}
        <div className="flex md:hidden items-center justify-between gap-2 pb-2.5">
          <nav className="grid w-full grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => onTabChange(tab.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </div>
    </header>
  );
}
