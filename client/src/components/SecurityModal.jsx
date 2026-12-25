import React, { useEffect, useState } from 'react';
import {
  X,
  ShieldCheck,
  Download,
  Lock,
  LogOut,
  KeyRound,
  CheckCircle2
} from 'lucide-react';
import { api } from '../api';

export default function SecurityModal({ open, user, onClose, onLogout, onNotify }) {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setPwError('');
    setPwSuccess('');
    setCurrentPassword('');
    setNewPassword('');
    api
      .getSecurityStatus()
      .then((res) => setStatus(res))
      .catch(() => setStatus(null))
      .finally(() => setLoading(false));
  }, [open]);

  if (!open) return null;

  async function handleChangePassword(e) {
    e.preventDefault();
    setPwError('');
    setPwSuccess('');
    if (newPassword.length < 4) {
      setPwError('New password must be at least 4 characters.');
      return;
    }
    setPwSaving(true);
    try {
      const res = await api.changePassword({ currentPassword, newPassword });
      setPwSuccess(res.message || 'Password updated.');
      setCurrentPassword('');
      setNewPassword('');
      onNotify?.('Password updated securely.');
    } catch (err) {
      setPwError(err.message || 'Could not update password.');
    } finally {
      setPwSaving(false);
    }
  }

  async function handleExport(encrypted) {
    try {
      await api.downloadExport(encrypted);
      onNotify?.(
        encrypted ? 'Downloaded encrypted backup.' : 'Downloaded decrypted backup.'
      );
    } catch (err) {
      onNotify?.(err.message || 'Export failed.', { type: 'error' });
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="security-modal-title"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900 animate-slideUp">
        <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-300">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 id="security-modal-title" className="text-lg font-bold leading-tight">
                Security &amp; Encryption
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Signed in as <strong>{user?.displayName || user?.username}</strong>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close security settings"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* Encryption verification card */}
          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-4 dark:border-emerald-800/70 dark:bg-emerald-950/40">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              AES-256-GCM Encryption Enabled
            </div>
            {loading ? (
              <p className="mt-2 text-xs text-emerald-700/80 dark:text-emerald-300/80">
                Verifying encrypted database records...
              </p>
            ) : status ? (
              <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-lg bg-white/80 p-2.5 dark:bg-slate-900/60">
                  <div className="text-slate-500 dark:text-slate-400">Eye Drops Encrypted</div>
                  <div className="mt-0.5 text-base font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">
                    {status.records.medicationsEncrypted} / {status.records.medicationsTotal}
                  </div>
                </div>
                <div className="rounded-lg bg-white/80 p-2.5 dark:bg-slate-900/60">
                  <div className="text-slate-500 dark:text-slate-400">Log Entries Encrypted</div>
                  <div className="mt-0.5 text-base font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">
                    {status.records.entriesEncrypted} / {status.records.entriesTotal}
                  </div>
                </div>
                <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-800/90 dark:text-emerald-300/90">
                  <span>
                    Encrypted fields: <code>name</code>, <code>eyeSide</code>,{' '}
                    <code>dosageNote</code>, <code>notes</code>
                  </span>
                  <code className="rounded bg-white/70 px-1.5 py-0.5 dark:bg-slate-900/70">
                    Key #{status.encryption.keyFingerprint}
                  </code>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-xs text-emerald-700/80 dark:text-emerald-300/80">
                All sensitive fields are encrypted at rest before saving to MongoDB.
              </p>
            )}
          </div>

          {/* Backups */}
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
              Data Backups
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Export your eye drop records as ciphertext (safest) or readable JSON.
            </p>
            <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                onClick={() => handleExport(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-800/80 dark:bg-emerald-950/60 dark:text-emerald-200"
              >
                <Lock className="h-3.5 w-3.5" />
                Encrypted Backup
              </button>
              <button
                onClick={() => handleExport(false)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                Readable Backup
              </button>
            </div>
          </div>

          {/* Change Password */}
          <form
            onSubmit={handleChangePassword}
            className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800"
          >
            <div className="flex items-center gap-1.5 text-sm font-bold text-slate-800 dark:text-slate-200">
              <KeyRound className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              Change Password
            </div>
            {pwError && (
              <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                {pwError}
              </div>
            )}
            {pwSuccess && (
              <div className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                {pwSuccess}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current password"
                required
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (4+ chars)"
                minLength={4}
                required
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <button
              type="submit"
              disabled={pwSaving}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              {pwSaving ? 'Updating...' : 'Update Password & Revoke Other Sessions'}
            </button>
          </form>

          {/* Session Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
            <button
              onClick={() => onLogout(true)}
              className="text-xs font-semibold text-rose-600 hover:underline dark:text-rose-400"
            >
              Sign out all devices
            </button>
            <button
              onClick={() => onLogout(false)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 dark:border-rose-800/80 dark:bg-rose-950/60 dark:text-rose-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
