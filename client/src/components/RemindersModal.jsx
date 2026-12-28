import React, { useEffect, useState } from 'react';
import {
  X,
  Bell,
  Send,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Smartphone,
  MessageSquare,
  Globe,
  RefreshCw,
  Trash2,
  Bot,
  Lock,
  Unlink,
  Mail
} from 'lucide-react';
import { api } from '../api';

const CHANNEL_OPTIONS = [
  {
    id: 'email',
    name: 'Email (Free HTTPS)',
    badge: '100% Free • Works on Render',
    icon: Mail,
    desc: 'Render Free Tier blocks SMTP ports 465/587, so use HTTPS email below (Resend, Brevo, or free Google Apps Script Gmail).',
    steps: [
      'Pick Resend (100 free/day), Brevo (300 free/day), or Google Apps Script (free Gmail).',
      'Paste your recipient email + API key (or Web App URL).',
      'Click Save Reminders, then Send Test Alert.'
    ]
  },
  {
    id: 'telegram',
    name: 'Telegram Secured Bot',
    badge: '2-Way Bot • Free Unlimited',
    icon: Bot,
    desc: 'Free encrypted 2-way data bot! Get alerts AND tap buttons or send /status, /drop 1, /undo 1, /encrypt right from Telegram.',
    steps: [
      'Message @BotFather on Telegram → send /newbot → copy Bot Token.',
      'Message your new bot once, then get your numeric Chat ID from @userinfobot.',
      'Paste both below, click Save, then click Connect 2-Way Secured Bot.'
    ]
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp (CallMeBot)',
    badge: 'Free Personal',
    icon: MessageSquare,
    desc: 'Delivers free reminder messages straight to your own WhatsApp number (1-way alerts).',
    steps: [
      'Open callmebot.com to get the current active WhatsApp bot number and save it.',
      'Send that contact: "I allow callmebot to send me messages"',
      'Enter your phone (e.g. 919876543210) and the API key it replies with.'
    ]
  },
  {
    id: 'ntfy',
    name: 'ntfy Phone Push',
    badge: '100% Free • No Signup',
    icon: Bell,
    desc: 'Zero account needed. Install the free ntfy app on Android/iPhone and subscribe to your private topic.',
    steps: [
      'Install the free ntfy app (Play Store / App Store).',
      'Choose a secret topic name below (e.g. mydrops-9482x).',
      'Tap "+" in ntfy app and subscribe to that exact topic.'
    ]
  },
  {
    id: 'textbelt',
    name: 'Carrier SMS (TextBelt)',
    badge: '1 Free SMS / day',
    icon: Smartphone,
    desc: 'Real carrier SMS. Uses TextBelt free tier (1 SMS/day with key "textbelt") or your own paid key.',
    steps: [
      'Enter your phone with country code (e.g. +919876543210).',
      'Leave API key blank to use the free 1 SMS/day "textbelt" tier.',
      'For unlimited free 2-way bot access, pick Telegram Secured Bot above.'
    ]
  },
  {
    id: 'browser',
    name: 'Browser Notification',
    badge: '100% Free • Instant',
    icon: Globe,
    desc: 'Shows alert popups on this device whenever DropTrack is open in a browser tab.',
    steps: [
      'Click "Allow Browser Alerts" below if prompted.',
      'Keep DropTrack open in a pinned tab on your phone or laptop.'
    ]
  }
];

function formatHour(h) {
  const hr = h % 24;
  if (hr === 0) return '12:00 AM';
  if (hr === 12) return '12:00 PM';
  return hr < 12 ? `${hr}:00 AM` : `${hr - 12}:00 PM`;
}

export default function RemindersModal({ open, onClose, onSaved, onNotify }) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [botBusy, setBotBusy] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [enabled, setEnabled] = useState(false);
  const [channel, setChannel] = useState('telegram');
  const [phone, setPhone] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [target, setTarget] = useState('');
  const [emailFrom, setEmailFrom] = useState('');
  const [emailHost, setEmailHost] = useState('resend');
  const [emailPort, setEmailPort] = useState(465);
  const [smtpEnvConfigured, setSmtpEnvConfigured] = useState(false);
  const [hasPhone, setHasPhone] = useState(false);
  const [phoneMasked, setPhoneMasked] = useState('');
  const [hasApiKey, setHasApiKey] = useState(false);
  const [apiKeyMasked, setApiKeyMasked] = useState('');
  const [botConnected, setBotConnected] = useState(false);
  const [botUsername, setBotUsername] = useState('');
  const [botLastCommandAt, setBotLastCommandAt] = useState(null);
  const [botBlockedAttempts, setBotBlockedAttempts] = useState(0);
  const [maskNamesInAlerts, setMaskNamesInAlerts] = useState(false);
  const [dayStartHour, setDayStartHour] = useState(7);
  const [dayEndHour, setDayEndHour] = useState(22);
  const [cooldownMinutes, setCooldownMinutes] = useState(60);
  const [timezoneOffsetMinutes, setTimezoneOffsetMinutes] = useState(
    () => -new Date().getTimezoneOffset()
  );
  const [lastSentAt, setLastSentAt] = useState(null);
  const [lastStatus, setLastStatus] = useState('idle');
  const [lastError, setLastError] = useState('');
  const [cronConfigured, setCronConfigured] = useState(false);
  const [browserPerm, setBrowserPerm] = useState(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  function applySettings(res) {
    setEnabled(Boolean(res.enabled));
    setChannel(res.channel || 'telegram');
    setTarget(res.target || '');
    setEmailFrom(res.emailFrom || '');
    setEmailHost(res.emailHost || 'smtp.gmail.com');
    setEmailPort(res.emailPort || 465);
    setSmtpEnvConfigured(Boolean(res.smtpEnvConfigured));
    setHasPhone(Boolean(res.hasPhone));
    setPhoneMasked(res.phoneMasked || '');
    setHasApiKey(Boolean(res.hasApiKey));
    setApiKeyMasked(res.apiKeyMasked || '');
    setBotConnected(Boolean(res.botConnected));
    setBotUsername(res.botUsername || '');
    setBotLastCommandAt(res.botLastCommandAt || null);
    setBotBlockedAttempts(res.botBlockedAttempts || 0);
    setMaskNamesInAlerts(Boolean(res.maskNamesInAlerts));
    setDayStartHour(res.dayStartHour ?? 7);
    setDayEndHour(res.dayEndHour ?? 22);
    setCooldownMinutes(res.cooldownMinutes ?? 60);
    setTimezoneOffsetMinutes(res.timezoneOffsetMinutes ?? -new Date().getTimezoneOffset());
    setLastSentAt(res.lastSentAt);
    setLastStatus(res.lastStatus || 'idle');
    setLastError(res.lastError || '');
    setCronConfigured(Boolean(res.cronConfigured));
  }

  useEffect(() => {
    if (!open) return;
    setError('');
    setFeedback('');
    setPhone('');
    setApiKey('');
    setLoading(true);
    if (typeof Notification !== 'undefined') {
      setBrowserPerm(Notification.permission);
    }
    api
      .getReminders()
      .then(applySettings)
      .catch((err) => {
        setError(err.message || 'Could not load reminder settings.');
      })
      .finally(() => setLoading(false));
  }, [open]);

  if (!open) return null;

  const activeChannel = CHANNEL_OPTIONS.find((c) => c.id === channel) || CHANNEL_OPTIONS[0];

  function buildPayload(extra = {}) {
    return {
      enabled,
      channel,
      phone: phone.trim(),
      apiKey: apiKey.trim(),
      target: target.trim(),
      emailFrom: emailFrom.trim(),
      emailHost: emailHost.trim() || 'smtp.gmail.com',
      emailPort: Number(emailPort) || 465,
      maskNamesInAlerts,
      dayStartHour: Number(dayStartHour),
      dayEndHour: Number(dayEndHour),
      cooldownMinutes: Number(cooldownMinutes),
      timezoneOffsetMinutes: Number(timezoneOffsetMinutes),
      ...extra
    };
  }

  async function requestBrowserPermission() {
    if (typeof Notification === 'undefined') {
      setError('This browser does not support notifications.');
      return;
    }
    const perm = await Notification.requestPermission();
    setBrowserPerm(perm);
    if (perm === 'granted') {
      new Notification('DropTrack Alerts Enabled', {
        body: 'You will get a popup here whenever an eye drop is due.'
      });
      setFeedback('Browser notifications allowed!');
    } else {
      setError('Browser notification permission was blocked.');
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    setError('');
    setFeedback('');
    if (dayEndHour <= dayStartHour) {
      setError('End hour must be after start hour.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.updateReminders(buildPayload());
      applySettings(res);
      setPhone('');
      setApiKey('');
      setFeedback('Reminder settings saved (encrypted in MongoDB).');
      onSaved?.(res);
      onNotify?.('Reminder settings saved!');
    } catch (err) {
      setError(err.message || 'Could not save reminder settings.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConnectBot() {
    setError('');
    setFeedback('');
    setBotBusy(true);
    try {
      const res = await api.connectTelegramBot({
        apiKey: apiKey.trim(),
        target: target.trim(),
        maskNamesInAlerts
      });
      if (res.settings) {
        applySettings(res.settings);
        onSaved?.(res.settings);
      }
      setApiKey('');
      setFeedback(
        `Secured Data Bot connected${res.botUsername ? ` (@${res.botUsername})` : ''}! Send /status on Telegram.`
      );
      onNotify?.('Secured Data Bot connected!');
    } catch (err) {
      setError(err.message || 'Could not connect Telegram bot.');
    } finally {
      setBotBusy(false);
    }
  }

  async function handleDisconnectBot() {
    if (!window.confirm('Disconnect the 2-way Telegram Secured Data Bot webhook?')) return;
    setError('');
    setFeedback('');
    setBotBusy(true);
    try {
      const res = await api.disconnectTelegramBot();
      if (res.settings) {
        applySettings(res.settings);
        onSaved?.(res.settings);
      }
      setFeedback('Telegram Secured Data Bot disconnected.');
    } catch (err) {
      setError(err.message || 'Could not disconnect bot.');
    } finally {
      setBotBusy(false);
    }
  }

  async function handleTest() {
    setError('');
    setFeedback('');
    if (channel === 'browser') {
      if (typeof Notification === 'undefined') {
        setError('This browser does not support notifications.');
        return;
      }
      if (Notification.permission !== 'granted') {
        await requestBrowserPermission();
        return;
      }
      new Notification('DropTrack Test Reminder', {
        body: 'Eye drop browser reminders are working!'
      });
      setFeedback('Test browser notification shown!');
      return;
    }
    setTesting(true);
    try {
      const res = await api.testReminder(buildPayload());
      setLastSentAt(res.lastSentAt);
      setLastStatus('sent');
      setLastError('');
      setFeedback(`Test reminder sent via ${activeChannel.name}! Check your phone.`);
      onNotify?.(`Test alert sent via ${activeChannel.name}!`);
    } catch (err) {
      setLastStatus('error');
      setLastError(err.message || 'Test failed');
      setError(err.message || 'Could not send test reminder.');
    } finally {
      setTesting(false);
    }
  }

  async function handleCheckNow() {
    setError('');
    setFeedback('');
    setChecking(true);
    try {
      const res = await api.sendDailyTrackNow();
      if (res.sent) {
        setFeedback(
          `Sent full daily track! (${res.pendingDifferentDrops} different drop(s) still left, ${res.totalRemaining} doses remaining)`
        );
        setLastStatus('sent');
        setLastSentAt(new Date().toISOString());
        setLastError('');
      } else if (res.reason === 'no_medications') {
        setFeedback('No active eye drops added yet.');
      } else if (res.reason === 'browser_only') {
        setFeedback('Browser mode shows alerts automatically while this tab is open.');
      } else {
        setError(res.error || `Could not send (${res.reason}).`);
      }
    } catch (err) {
      setError(err.message || 'Could not send daily track.');
    } finally {
      setChecking(false);
    }
  }

  async function handleClearSecrets() {
    if (!window.confirm('Clear saved phone number / API key / bot secret and disable alerts?')) return;
    setSaving(true);
    setError('');
    setFeedback('');
    try {
      const res = await api.updateReminders({ clearSecrets: true });
      applySettings(res);
      setPhone('');
      setApiKey('');
      setFeedback('Saved credentials cleared and bot disconnected.');
      onSaved?.(res);
    } catch (err) {
      setError(err.message || 'Could not clear settings.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reminders-modal-title"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900 animate-slideUp">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-950/70 dark:text-teal-300">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <h2 id="reminders-modal-title" className="text-lg font-bold leading-tight">
                Alerts &amp; Secured Data Bot
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Free reminders + encrypted 2-way Telegram data bot
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close reminders modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-slate-500">
            Loading reminder &amp; bot settings...
          </div>
        ) : (
          <form onSubmit={handleSave} className="mt-5 space-y-5">
            {/* Enable + Privacy toggles */}
            <div className="space-y-2">
              <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 cursor-pointer dark:border-slate-700 dark:bg-slate-800/70">
                <div>
                  <div className="text-sm font-bold">Enable Automatic Reminders</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Reminds you automatically when any drop (8×, 4×, 3×) is due
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="h-5 w-5 accent-teal-600 rounded"
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/50 px-4 py-2.5 cursor-pointer dark:border-emerald-800/60 dark:bg-emerald-950/30">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                      Privacy Mode (hide medicine names in alerts)
                    </div>
                    <div className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
                      Sends &ldquo;Drop #1: 3/8 done&rdquo; instead of real prescription names
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={maskNamesInAlerts}
                  onChange={(e) => setMaskNamesInAlerts(e.target.checked)}
                  className="h-4 w-4 accent-emerald-600 rounded"
                />
              </label>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {feedback && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{feedback}</span>
              </div>
            )}

            {/* Channel picker */}
            <div>
              <span className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Choose Channel
              </span>
              <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {CHANNEL_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = channel === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setChannel(opt.id);
                        setError('');
                        setFeedback('');
                      }}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition ${
                        active
                          ? 'border-teal-500 bg-teal-50/70 ring-2 ring-teal-500/20 dark:bg-teal-950/50'
                          : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 mt-0.5 shrink-0 ${
                          active ? 'text-teal-600 dark:text-teal-400' : 'text-slate-400'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold leading-snug">{opt.name}</div>
                        <div
                          className={`mt-0.5 inline-block text-[10px] font-semibold ${
                            opt.id === 'textbelt'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {opt.badge}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Channel Setup Box */}
            <div className="rounded-xl border border-slate-200/90 bg-slate-50/80 p-4 space-y-3 dark:border-slate-700 dark:bg-slate-800/40">
              <p className="text-xs text-slate-600 dark:text-slate-300">{activeChannel.desc}</p>
              <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                {activeChannel.steps.map((s, idx) => (
                  <li key={idx}>{s}</li>
                ))}
              </ol>

              {channel === 'email' && (() => {
                const emailMode = emailHost === 'resend'
                  ? 'resend'
                  : emailHost === 'brevo'
                  ? 'brevo'
                  : emailHost.startsWith('https://script.google.com/') || emailHost === 'apps-script'
                  ? 'apps-script'
                  : 'smtp';

                const appsScriptCode = `function doPost(e) {\n  var d = JSON.parse(e.postData.contents);\n  MailApp.sendEmail({ to: d.to, subject: d.subject, body: d.text, htmlBody: d.html });\n  return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);\n}`;

                return (
                  <div className="space-y-3">
                    <div className="rounded-lg border border-amber-200 bg-amber-50/90 px-3 py-2 text-[11px] text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200">
                      <strong>Why Gmail SMTP fails on Render Free:</strong> Render blocks outbound SMTP ports <code>25/465/587</code>. Use <strong>Resend</strong>, <strong>Brevo</strong>, or <strong>Google Apps Script</strong> below (all send over HTTPS port <code>443</code>!).
                    </div>

                    {smtpEnvConfigured && (
                      <div className="rounded-lg bg-emerald-50 px-3 py-2 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        Server email credentials detected in environment variables!
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Email Provider
                      </label>
                      <select
                        value={emailMode}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (v === 'resend') setEmailHost('resend');
                          else if (v === 'brevo') setEmailHost('brevo');
                          else if (v === 'apps-script') setEmailHost('apps-script');
                          else setEmailHost('smtp.gmail.com');
                        }}
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                      >
                        <option value="apps-script">Google Apps Script — Free Gmail over HTTPS (Recommended!)</option>
                        <option value="resend">Resend API (HTTPS — 100 free emails/day)</option>
                        <option value="brevo">Brevo API (HTTPS — 300 free emails/day)</option>
                        <option value="smtp">Gmail SMTP (Works locally / paid Render only)</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                          Send Reminder To (Email)
                        </label>
                        <input
                          type="email"
                          value={target}
                          onChange={(e) => setTarget(e.target.value)}
                          placeholder="you@gmail.com"
                          className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                        />
                      </div>

                      {emailMode !== 'apps-script' && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                            {emailMode === 'resend'
                              ? 'Resend API Key'
                              : emailMode === 'brevo'
                              ? 'Brevo API Key'
                              : 'Gmail App Password'}{' '}
                            {hasApiKey && (
                              <span className="font-normal text-emerald-600">(Saved {apiKeyMasked})</span>
                            )}
                          </label>
                          <input
                            type="password"
                            value={apiKey}
                            onChange={(e) => setApiKey(e.target.value)}
                            placeholder={
                              hasApiKey
                                ? 'Leave blank to keep saved'
                                : emailMode === 'resend'
                                ? 're_xxxxxxxxx'
                                : emailMode === 'brevo'
                                ? 'xkeysib-xxxxxx'
                                : '16-char App Password'
                            }
                            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                          />
                        </div>
                      )}

                      {emailMode === 'apps-script' && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Apps Script Web App URL
                          </label>
                          <input
                            type="url"
                            value={emailHost === 'apps-script' ? '' : emailHost}
                            onChange={(e) => setEmailHost(e.target.value)}
                            placeholder="https://script.google.com/macros/s/.../exec"
                            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                          />
                        </div>
                      )}
                    </div>

                    {emailMode === 'apps-script' && (
                      <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-[11px] space-y-1.5 dark:border-slate-700 dark:bg-slate-900">
                        <div className="flex items-center justify-between gap-2 font-semibold text-slate-700 dark:text-slate-200">
                          <span>1-minute free Gmail setup (script.google.com)</span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(appsScriptCode);
                              onNotify?.('Copied Apps Script code!');
                            }}
                            className="rounded bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-700 hover:bg-teal-100 dark:bg-teal-950 dark:text-teal-300"
                          >
                            Copy Code
                          </button>
                        </div>
                        <pre className="overflow-x-auto rounded bg-slate-900 p-2 text-[10px] text-emerald-300 leading-snug">
                          {appsScriptCode}
                        </pre>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          Open <strong>script.google.com</strong> → New Project → paste code →{' '}
                          <strong>Deploy → New deployment → Web app</strong> (Execute as: <em>Me</em>, Access: <em>Anyone</em>) → copy URL above.
                        </p>
                      </div>
                    )}

                    {(emailMode === 'brevo' || emailMode === 'resend') && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                          Verified Sender Email (optional for Resend, recommended for Brevo)
                        </label>
                        <input
                          type="email"
                          value={emailFrom}
                          onChange={(e) => setEmailFrom(e.target.value)}
                          placeholder={emailMode === 'resend' ? 'Blank uses onboarding@resend.dev' : 'you@gmail.com'}
                          className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                        />
                      </div>
                    )}

                    {emailMode === 'smtp' && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-1">
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Sender Email
                          </label>
                          <input
                            type="email"
                            value={emailFrom}
                            onChange={(e) => setEmailFrom(e.target.value)}
                            placeholder="Same as above"
                            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                            SMTP Host
                          </label>
                          <input
                            type="text"
                            value={emailHost}
                            onChange={(e) => setEmailHost(e.target.value)}
                            placeholder="smtp.gmail.com"
                            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Port
                          </label>
                          <input
                            type="number"
                            value={emailPort}
                            onChange={(e) => setEmailPort(e.target.value)}
                            placeholder="587"
                            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {channel === 'ntfy' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Secret ntfy Topic Name
                  </label>
                  <input
                    type="text"
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                    placeholder="e.g. droptrack-vishal-9482"
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
              )}

              {channel === 'telegram' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Bot Token{' '}
                        {hasApiKey && (
                          <span className="font-normal text-emerald-600">(Saved {apiKeyMasked})</span>
                        )}
                      </label>
                      <input
                        type="password"
                        value={apiKey}
                        onChange={(e) => setApiKey(e.target.value)}
                        placeholder={hasApiKey ? 'Leave blank to keep saved' : '123456:ABC-DEF...'}
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Authorized Chat ID
                      </label>
                      <input
                        type="text"
                        value={target}
                        onChange={(e) => setTarget(e.target.value)}
                        placeholder="e.g. 123456789"
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                  </div>

                  {/* Secured 2-Way Data Bot Panel */}
                  <div className="rounded-xl border border-teal-200/80 bg-white p-3.5 space-y-2.5 dark:border-teal-800/70 dark:bg-slate-900/80">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        <Bot className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                        <span>2-Way Secured Data Bot</span>
                        {botConnected ? (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                            Connected {botUsername ? `@${botUsername}` : ''}
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                            Not connected
                          </span>
                        )}
                      </div>

                      {botConnected ? (
                        <button
                          type="button"
                          onClick={handleDisconnectBot}
                          disabled={botBusy}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
                        >
                          <Unlink className="h-3 w-3" />
                          {botBusy ? 'Stopping...' : 'Disconnect'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleConnectBot}
                          disabled={botBusy}
                          className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-teal-700 disabled:opacity-60"
                        >
                          <Bot className="h-3.5 w-3.5" />
                          {botBusy ? 'Connecting...' : 'Connect 2-Way Secured Bot'}
                        </button>
                      )}
                    </div>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Locked with an encrypted webhook secret token + strict Chat ID allowlist.
                      Stranger messages are blocked silently.
                    </p>

                    <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
                      {['/status', '/drop 1', '/undo 1', '/due', '/encrypt'].map((cmd) => (
                        <span
                          key={cmd}
                          className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        >
                          {cmd}
                        </span>
                      ))}
                    </div>

                    {botConnected && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                        <span>
                          Last command:{' '}
                          <strong>
                            {botLastCommandAt
                              ? new Date(botLastCommandAt).toLocaleString()
                              : 'Waiting for first message'}
                          </strong>
                        </span>
                        <span>
                          Blocked unauthorized: <strong>{botBlockedAttempts}</strong>
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {(channel === 'whatsapp' || channel === 'textbelt') && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Phone Number{' '}
                      {hasPhone && (
                        <span className="font-normal text-emerald-600">(Saved {phoneMasked})</span>
                      )}
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder={
                        hasPhone
                          ? 'Leave blank to keep saved'
                          : channel === 'textbelt'
                          ? '+919876543210'
                          : '919876543210'
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {channel === 'whatsapp' ? 'CallMeBot API Key' : 'TextBelt Key (Optional)'}{' '}
                      {hasApiKey && <span className="font-normal text-emerald-600">(Saved)</span>}
                    </label>
                    <input
                      type="password"
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      placeholder={
                        channel === 'textbelt'
                          ? 'Blank = free 1 SMS/day'
                          : hasApiKey
                          ? 'Leave blank to keep saved'
                          : 'Enter CallMeBot key'
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                </div>
              )}

              {channel === 'browser' && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Permission: <strong className="capitalize">{browserPerm}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={requestBrowserPermission}
                    className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-700"
                  >
                    Allow Browser Alerts
                  </button>
                </div>
              )}

              <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                Phone numbers, tokens, webhook secrets &amp; topics are encrypted with AES-256-GCM.
              </div>
            </div>

            {/* Active hours & cooldown */}
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Start Time
                </label>
                <select
                  value={dayStartHour}
                  onChange={(e) => setDayStartHour(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
                >
                  {Array.from({ length: 18 }, (_, i) => i + 4).map((h) => (
                    <option key={h} value={h}>
                      {formatHour(h)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Stop Time
                </label>
                <select
                  value={dayEndHour}
                  onChange={(e) => setDayEndHour(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
                >
                  {Array.from({ length: 13 }, (_, i) => i + 12).map((h) => (
                    <option key={h} value={h}>
                      {formatHour(h)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Repeat Every
                </label>
                <select
                  value={cooldownMinutes}
                  onChange={(e) => setCooldownMinutes(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value={30}>30 min</option>
                  <option value={60}>1 hour</option>
                  <option value={90}>1.5 hours</option>
                  <option value={120}>2 hours</option>
                </select>
              </div>
            </div>

            {/* Last status */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
              <span>
                Last alert:{' '}
                <strong>
                  {lastSentAt ? new Date(lastSentAt).toLocaleString() : 'Never sent yet'}
                </strong>
                {lastStatus === 'error' && lastError ? (
                  <span className="ml-1 text-rose-600 dark:text-rose-400">({lastError})</span>
                ) : null}
              </span>
              {(hasPhone || hasApiKey || target || botConnected) && (
                <button
                  type="button"
                  onClick={handleClearSecrets}
                  className="inline-flex items-center gap-1 text-rose-600 hover:underline dark:text-rose-400"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear saved
                </button>
              )}
            </div>

            {/* Render sleep note */}
            {channel !== 'browser' && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                <strong>Free Render tip:</strong> Render free tier sleeps after 15 min idle.
                To keep scheduled reminders firing on time, add a free 5-minute POST ping on{' '}
                <strong>cron-job.org</strong> to{' '}
                <code className="break-all">
                  /api/reminders/tick?secret=YOUR_REMINDER_CRON_SECRET
                </code>
                {cronConfigured ? ' (secret already configured!).' : '.'}
              </p>
            )}

            {/* Action buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleTest}
                  disabled={testing}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-bold text-teal-800 hover:bg-teal-100 disabled:opacity-60 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-200"
                >
                  <Send className="h-3.5 w-3.5" />
                  {testing ? 'Sending...' : 'Send Test Alert'}
                </button>
                {channel !== 'browser' && (
                  <button
                    type="button"
                    onClick={handleCheckNow}
                    disabled={checking}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
                    {checking ? 'Sending...' : 'Send Full Track Now'}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-teal-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-teal-700 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Reminders'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
