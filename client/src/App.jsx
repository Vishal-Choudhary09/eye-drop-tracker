import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, RefreshCw, AlertTriangle, Droplets, ShieldCheck } from 'lucide-react';
import { api } from './api';
import Header from './components/Header';
import SummaryBar from './components/SummaryBar';
import DropCard from './components/DropCard';
import AddEditDropModal from './components/AddEditDropModal';
import LogPastModal from './components/LogPastModal';
import TimelineView from './components/TimelineView';
import HistoryView from './components/HistoryView';
import Toast from './components/Toast';
import AuthScreen from './components/AuthScreen';
import SecurityModal from './components/SecurityModal';
import RemindersModal from './components/RemindersModal';
import { getLocalDateKey, shiftDateKey, getNextDueInfo } from './utils/time';

const EMPTY_SUMMARY = {
  totalTaken: 0,
  totalTarget: 0,
  remaining: 0,
  percent: 0,
  completedMeds: 0,
  totalMeds: 0,
  allCompleted: false,
  streak: 0
};

export default function App() {
  const [authState, setAuthState] = useState({
    checking: true,
    authenticated: false,
    user: null,
    encryption: null
  });

  const [activeTab, setActiveTab] = useState('today');
  const [dateKey, setDateKey] = useState(() => getLocalDateKey());
  const [daily, setDaily] = useState({
    dateKey: getLocalDateKey(),
    summary: EMPTY_SUMMARY,
    medications: [],
    timeline: []
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [syncStatus, setSyncStatus] = useState('saved');
  const [busyMedId, setBusyMedId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [darkMode, setDarkMode] = useState(() => {
    try {
      return localStorage.getItem('droptrack-theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [dropModal, setDropModal] = useState({ open: false, initial: null });
  const [pastModal, setPastModal] = useState({ open: false, med: null });
  const [securityOpen, setSecurityOpen] = useState(false);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [reminderConfig, setReminderConfig] = useState(null);
  const browserNotifiedRef = useRef({});
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('droptrack-theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const checkAuth = useCallback(async () => {
    try {
      const status = await api.authStatus();
      setAuthState({
        checking: false,
        authenticated: status.authenticated,
        user: status.user,
        encryption: status.encryption
      });
    } catch {
      setAuthState((prev) => ({
        ...prev,
        checking: false,
        authenticated: false
      }));
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  const showToast = useCallback((message, options = {}) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({
      message,
      type: options.type || 'success',
      canUndo: Boolean(options.undoEntryId),
      undoEntryId: options.undoEntryId || null
    });
    toastTimer.current = setTimeout(() => {
      setToast(null);
    }, options.undoEntryId ? 5500 : 3200);
  }, []);

  const handleAuthExpired = useCallback(() => {
    setSecurityOpen(false);
    setAuthState((prev) => ({ ...prev, authenticated: false, user: null, hasUsers: true }));
    showToast('Session expired. Please sign in again.', { type: 'error' });
  }, [showToast]);

  const fetchDaily = useCallback(
    async (targetDateKey, { silent = false } = {}) => {
      if (!silent) setLoading(true);
      setLoadError('');
      try {
        const data = await api.getDaily(targetDateKey);
        setDaily(data);
        setSyncStatus('saved');
      } catch (err) {
        if (err.status === 401) {
          handleAuthExpired();
          return;
        }
        setLoadError(
          err.message ||
            'Unable to reach the backend API. Make sure the server and MongoDB are running.'
        );
        setSyncStatus('error');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [handleAuthExpired]
  );

  useEffect(() => {
    if (authState.authenticated) {
      fetchDaily(dateKey);
      api
        .getReminders()
        .then((res) => setReminderConfig(res))
        .catch(() => {});
    } else {
      setReminderConfig(null);
    }
  }, [authState.authenticated, dateKey, fetchDaily]);

  // Trigger browser popup notifications while tab is open when Browser channel is enabled
  useEffect(() => {
    if (
      !authState.authenticated ||
      !reminderConfig?.enabled ||
      reminderConfig.channel !== 'browser' ||
      typeof Notification === 'undefined' ||
      Notification.permission !== 'granted'
    ) {
      return;
    }

    const todayStr = getLocalDateKey();
    if (daily.dateKey !== todayStr) return;

    const nowDate = new Date(nowMs);
    const localHour = nowDate.getHours();
    if (localHour < (reminderConfig.dayStartHour ?? 7) || localHour >= (reminderConfig.dayEndHour ?? 22)) {
      return;
    }

    const cooldownMs = Math.max(15, reminderConfig.cooldownMinutes ?? 60) * 60 * 1000;
    const dueMeds = daily.medications.filter((med) => {
      if (med.completed) return false;
      const due = getNextDueInfo(med, nowMs, true);
      if (!due || (due.state !== 'due' && due.state !== 'overdue')) return false;
      const lastNotified = browserNotifiedRef.current[med._id] || 0;
      return nowMs - lastNotified >= cooldownMs;
    });

    if (dueMeds.length === 0) return;

    for (const m of dueMeds) {
      browserNotifiedRef.current[m._id] = nowMs;
    }

    new Notification(
      dueMeds.length === 1
        ? `DropTrack: ${dueMeds[0].name} due`
        : `DropTrack: ${dueMeds.length} eye drops due`,
      {
        body: dueMeds
          .map((m) => `${m.name}: ${m.count}/${m.dailyTarget} done`)
          .join(' • ')
      }
    );
  }, [authState.authenticated, reminderConfig, daily, nowMs]);

  async function handleLogin(creds) {
    const res = await api.login(creds);
    setAuthState((prev) => ({
      ...prev,
      authenticated: true,
      user: res.user,
      encryption: res.encryption
    }));
    showToast(`Welcome back, ${res.user.displayName || res.user.username}!`);
  }

  async function handleLogout(allDevices = false) {
    try {
      await api.logout(allDevices);
    } catch {
      // ignore logout network errors
    }
    setSecurityOpen(false);
    setRemindersOpen(false);
    setReminderConfig(null);
    browserNotifiedRef.current = {};
    setDaily({
      dateKey: getLocalDateKey(),
      summary: EMPTY_SUMMARY,
      medications: [],
      timeline: []
    });
    setAuthState((prev) => ({
      ...prev,
      authenticated: false,
      user: null,
      hasUsers: true
    }));
    showToast(allDevices ? 'Signed out of all devices.' : 'Signed out securely.');
  }

  async function handleLogDrop(med) {
    setBusyMedId(med._id);
    setSyncStatus('saving');
    try {
      const res = await api.logDrop({
        medicationId: med._id,
        dateKey,
        takenAt: new Date().toISOString(),
        eyeSide: med.eyeSide
      });
      await fetchDaily(dateKey, { silent: true });
      setRefreshKey((k) => k + 1);
      setSyncStatus('saved');
      const countText = `${res.dailyCount}/${res.dailyTarget}`;
      showToast(
        res.completed && res.dailyCount === res.dailyTarget
          ? `${med.name}: ${countText} — Completed for today!`
          : `Logged ${med.name} (${countText})`,
        { undoEntryId: res.entry._id }
      );
    } catch (err) {
      if (err.status === 401) return handleAuthExpired();
      setSyncStatus('error');
      showToast(err.message || 'Failed to save drop entry.', { type: 'error' });
    } finally {
      setBusyMedId(null);
    }
  }

  async function handleLogPast(payload) {
    setSyncStatus('saving');
    try {
      const res = await api.logDrop(payload);
      await fetchDaily(dateKey, { silent: true });
      setRefreshKey((k) => k + 1);
      setSyncStatus('saved');
      showToast(`Drop entry saved (${res.dailyCount}/${res.dailyTarget})`, {
        undoEntryId: res.entry._id
      });
    } catch (err) {
      if (err.status === 401) return handleAuthExpired();
      setSyncStatus('error');
      showToast(err.message || 'Could not save entry.', { type: 'error' });
      throw err;
    }
  }

  async function handleUndoLast(med) {
    setBusyMedId(med._id);
    setSyncStatus('saving');
    try {
      const res = await api.undoLastDrop(med._id, dateKey);
      await fetchDaily(dateKey, { silent: true });
      setRefreshKey((k) => k + 1);
      setSyncStatus('saved');
      showToast(`Undid last ${med.name} drop (${res.dailyCount}/${med.dailyTarget})`);
    } catch (err) {
      if (err.status === 401) return handleAuthExpired();
      setSyncStatus('error');
      showToast(err.message || 'Could not undo entry.', { type: 'error' });
    } finally {
      setBusyMedId(null);
    }
  }

  async function handleToastUndo() {
    if (!toast?.undoEntryId) return;
    const entryId = toast.undoEntryId;
    setToast(null);
    setSyncStatus('saving');
    try {
      await api.deleteEntry(entryId);
      await fetchDaily(dateKey, { silent: true });
      setRefreshKey((k) => k + 1);
      setSyncStatus('saved');
      showToast('Drop entry undone.');
    } catch (err) {
      if (err.status === 401) return handleAuthExpired();
      setSyncStatus('error');
      showToast(err.message || 'Could not undo entry.', { type: 'error' });
    }
  }

  async function handleSaveMedication(payload) {
    setSyncStatus('saving');
    try {
      if (dropModal.initial) {
        await api.updateMedication(dropModal.initial._id, payload);
        showToast(`Updated ${payload.name}`);
      } else {
        await api.createMedication(payload);
        showToast(`Added ${payload.name} (${payload.dailyTarget}×/day)`);
      }
      await fetchDaily(dateKey, { silent: true });
      setRefreshKey((k) => k + 1);
      setSyncStatus('saved');
    } catch (err) {
      if (err.status === 401) return handleAuthExpired();
      setSyncStatus('error');
      throw err;
    }
  }

  async function handleDeleteMedication(med) {
    const confirmed = window.confirm(
      `Remove "${med.name}" from your daily schedule? Past history counts will be kept.`
    );
    if (!confirmed) return;

    setSyncStatus('saving');
    try {
      await api.deleteMedication(med._id, false);
      await fetchDaily(dateKey, { silent: true });
      setRefreshKey((k) => k + 1);
      setSyncStatus('saved');
      showToast(`Removed ${med.name}`);
    } catch (err) {
      if (err.status === 401) return handleAuthExpired();
      setSyncStatus('error');
      showToast(err.message || 'Could not remove eye drop.', { type: 'error' });
    }
  }

  async function handleUpdateEntry(id, payload) {
    setSyncStatus('saving');
    try {
      await api.updateEntry(id, payload);
      await fetchDaily(dateKey, { silent: true });
      setRefreshKey((k) => k + 1);
      setSyncStatus('saved');
      showToast('Entry updated.');
    } catch (err) {
      if (err.status === 401) return handleAuthExpired();
      setSyncStatus('error');
      showToast(err.message || 'Could not update entry.', { type: 'error' });
    }
  }

  async function handleDeleteEntry(id) {
    setSyncStatus('saving');
    try {
      await api.deleteEntry(id);
      await fetchDaily(dateKey, { silent: true });
      setRefreshKey((k) => k + 1);
      setSyncStatus('saved');
      showToast('Entry deleted.');
    } catch (err) {
      if (err.status === 401) return handleAuthExpired();
      setSyncStatus('error');
      showToast(err.message || 'Could not delete entry.', { type: 'error' });
    }
  }

  if (authState.checking) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-slate-50 dark:bg-slate-950">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 to-sky-600 text-white animate-pulse">
          <Droplets className="h-6 w-6" />
        </div>
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
          Unlocking DropTrack Vault...
        </p>
      </div>
    );
  }

  if (!authState.authenticated) {
    return (
      <>
        <AuthScreen
          encryption={authState.encryption}
          darkMode={darkMode}
          onToggleDark={() => setDarkMode((d) => !d)}
          onLogin={handleLogin}
        />
        <Toast
          toast={toast}
          onUndo={handleToastUndo}
          onDismiss={() => setToast(null)}
        />
      </>
    );
  }

  const todayKey = getLocalDateKey();
  const isToday = dateKey === todayKey;

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        syncStatus={syncStatus}
        onOpenAdd={() => setDropModal({ open: true, initial: null })}
        onOpenSecurity={() => setSecurityOpen(true)}
        onOpenReminders={() => setRemindersOpen(true)}
        remindersEnabled={Boolean(reminderConfig?.enabled)}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 space-y-6">
        {loadError && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-800/80 dark:bg-rose-950/60 dark:text-rose-200">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Database connection issue</p>
                <p className="text-xs opacity-90 mt-0.5">{loadError}</p>
              </div>
            </div>
            <button
              onClick={() => fetchDaily(dateKey)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        )}

        {activeTab !== 'history' && (
          <SummaryBar
            dateKey={dateKey}
            onPrevDate={() => setDateKey((d) => shiftDateKey(d, -1))}
            onNextDate={() =>
              setDateKey((d) => (d < todayKey ? shiftDateKey(d, 1) : d))
            }
            onToday={() => setDateKey(todayKey)}
            onPickDate={(d) => setDateKey(d <= todayKey ? d : todayKey)}
            summary={daily.summary}
          />
        )}

        {activeTab === 'today' && (
          <>
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                  />
                ))}
              </div>
            ) : daily.medications.length === 0 ? (
              <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-600 dark:bg-teal-950/70 dark:text-teal-300">
                  <Droplets className="h-7 w-7" />
                </div>
                <h3 className="mt-4 text-lg font-bold">No eye drops yet</h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Add your prescribed eye drops with daily targets like 8×, 4×, or 3× a day.
                </p>
                <button
                  onClick={() => setDropModal({ open: true, initial: null })}
                  className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-700"
                >
                  <Plus className="h-4 w-4" />
                  Add Your First Eye Drop
                </button>
              </section>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {daily.medications.map((med) => (
                  <DropCard
                    key={med._id}
                    med={med}
                    nowMs={nowMs}
                    isToday={isToday}
                    busy={busyMedId === med._id}
                    onLogDrop={handleLogDrop}
                    onUndoLast={handleUndoLast}
                    onEdit={(m) => setDropModal({ open: true, initial: m })}
                    onDelete={handleDeleteMedication}
                    onLogPast={(m) => setPastModal({ open: true, med: m })}
                  />
                ))}

                <button
                  onClick={() => setDropModal({ open: true, initial: null })}
                  className="flex min-h-[220px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300/90 bg-white/60 p-6 text-slate-500 transition hover:border-teal-400 hover:bg-teal-50/40 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-400 dark:hover:border-teal-600 dark:hover:bg-teal-950/20 dark:hover:text-teal-300"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800">
                    <Plus className="h-6 w-6" />
                  </div>
                  <span className="text-sm font-bold">Add Another Eye Drop</span>
                  <span className="text-xs opacity-75">
                    Set 8×, 4×, 3× or any custom count
                  </span>
                </button>
              </div>
            )}
          </>
        )}

        {activeTab === 'log' && (
          <TimelineView
            dateKey={dateKey}
            timeline={daily.timeline}
            onUpdateEntry={handleUpdateEntry}
            onDeleteEntry={handleDeleteEntry}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
            endDate={todayKey}
            refreshKey={refreshKey}
            onSelectDate={(selectedKey) => {
              setDateKey(selectedKey);
              setActiveTab('today');
            }}
          />
        )}
      </main>

      <footer className="border-t border-slate-200/70 py-4 text-center text-xs text-slate-500 dark:border-slate-800/70 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
          DropTrack • Encrypted with AES-256-GCM &amp; stored automatically in MongoDB
        </span>
      </footer>

      <AddEditDropModal
        open={dropModal.open}
        initial={dropModal.initial}
        onClose={() => setDropModal({ open: false, initial: null })}
        onSave={handleSaveMedication}
      />

      <LogPastModal
        open={pastModal.open}
        med={pastModal.med}
        dateKey={dateKey}
        onClose={() => setPastModal({ open: false, med: null })}
        onSubmit={handleLogPast}
      />

      <SecurityModal
        open={securityOpen}
        user={authState.user}
        onClose={() => setSecurityOpen(false)}
        onLogout={handleLogout}
        onNotify={showToast}
      />

      <RemindersModal
        open={remindersOpen}
        onClose={() => setRemindersOpen(false)}
        onSaved={(cfg) => setReminderConfig(cfg)}
        onNotify={showToast}
      />

      <Toast
        toast={toast}
        onUndo={handleToastUndo}
        onDismiss={() => setToast(null)}
      />
    </div>
  );
}
