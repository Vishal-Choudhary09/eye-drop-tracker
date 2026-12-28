const nodemailer = require('nodemailer');
const DropMedication = require('../models/DropMedication');
const DropEntry = require('../models/DropEntry');
const { ReminderSettings, decryptReminderSettings } = require('../models/ReminderSettings');
const { decryptMedication } = require('./crypto');

const FETCH_TIMEOUT_MS = 10000;
const TOPIC_REGEX = /^[A-Za-z0-9_-]{4,64}$/;
const TELEGRAM_TOKEN_REGEX = /^[0-9]+:[A-Za-z0-9_-]{20,}$/;
const CHAT_ID_REGEX = /^-?[0-9]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildEmailHtml(title, message) {
  const lines = String(message || '')
    .split('\n')
    .filter(Boolean)
    .map((line) => `<p style="margin:6px 0;color:#1e293b;font-size:15px;">${escapeHtml(line)}</p>`)
    .join('');

  return `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;">
    <div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:24px;">
      <div style="font-size:13px;font-weight:700;color:#0d9488;text-transform:uppercase;letter-spacing:0.05em;">
        DropTrack Reminder
      </div>
      <h2 style="margin:8px 0 16px;font-size:20px;color:#0f172a;">${escapeHtml(title)}</h2>
      <div style="background:#f0fdfa;border:1px solid #99f6e4;border-radius:12px;padding:14px 16px;">
        ${lines}
      </div>
      <p style="margin:18px 0 0;font-size:12px;color:#64748b;">
        Sent automatically by DropTrack • Data encrypted at rest with AES-256-GCM.
      </p>
    </div>
  </body>
</html>`;
}

function sanitizePhone(raw, { withPlus = false } = {}) {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (digits.length < 8 || digits.length > 15) return '';
  return withPlus ? `+${digits}` : digits;
}

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function sendNotification(config, title, message, options = {}) {
  const { channel, phone, apiKey, target, emailFrom, emailHost, emailPort } = config;

  if (channel === 'browser') {
    return { ok: true, channel: 'browser', skippedServerSend: true };
  }

  if (channel === 'email') {
    const to = String(target || '').trim();
    if (!EMAIL_REGEX.test(to)) {
      throw new Error('Enter a valid recipient email address (e.g. you@gmail.com).');
    }

    const host = String(emailHost || process.env.SMTP_HOST || 'smtp.gmail.com').trim();
    const port = Number(emailPort || process.env.SMTP_PORT || 465);
    const user = String(emailFrom || process.env.SMTP_USER || to).trim();
    const pass = String(apiKey || process.env.SMTP_PASS || '').replace(/\s+/g, '');
    const fromAddr = String(process.env.EMAIL_FROM || user).trim();

    if (!EMAIL_REGEX.test(user)) {
      throw new Error('Enter a valid sender email address (e.g. your Gmail).');
    }
    if (!pass) {
      throw new Error(
        'SMTP / Gmail App Password is required. Generate a 16-character App Password in Google Account → Security.'
      );
    }

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
      connectionTimeout: FETCH_TIMEOUT_MS,
      greetingTimeout: FETCH_TIMEOUT_MS,
      socketTimeout: FETCH_TIMEOUT_MS
    });

    try {
      await transporter.sendMail({
        from: `"DropTrack" <${fromAddr}>`,
        to,
        subject: title,
        text: `${title}\n\n${message}`,
        html: buildEmailHtml(title, message)
      });
    } catch (err) {
      const msg = String(err.message || 'SMTP send failed');
      if (/535|invalid login|username and password/i.test(msg)) {
        throw new Error(
          'Email login failed. For Gmail, enable 2-Step Verification and use a 16-character App Password (not your regular password).'
        );
      }
      throw new Error(`Email error: ${msg.slice(0, 160)}`);
    }
    return { ok: true, channel: 'email' };
  }

  if (channel === 'ntfy') {
    const topic = String(target || '').trim();
    if (!TOPIC_REGEX.test(topic)) {
      throw new Error('Invalid ntfy topic. Use 4–64 letters, numbers, hyphens, or underscores.');
    }
    const res = await fetchWithTimeout(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
      method: 'POST',
      headers: {
        Title: title,
        Priority: 'high',
        Tags: 'droplet,alarm_clock',
        'Content-Type': 'text/plain; charset=utf-8'
      },
      body: message
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`ntfy error (${res.status}): ${txt.slice(0, 120) || 'failed to send'}`);
    }
    return { ok: true, channel: 'ntfy' };
  }

  if (channel === 'telegram') {
    const token = String(apiKey || '').trim();
    const chatId = String(target || '').trim();
    if (!TELEGRAM_TOKEN_REGEX.test(token)) {
      throw new Error('Invalid Telegram Bot Token format.');
    }
    if (!CHAT_ID_REGEX.test(chatId)) {
      throw new Error('Invalid Telegram Chat ID (numbers only).');
    }
    const body = {
      chat_id: chatId,
      text: `${title}\n\n${message}`
    };
    if (options.replyMarkup) {
      body.reply_markup = options.replyMarkup;
    }
    const res = await fetchWithTimeout(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.description || `Telegram error (${res.status})`);
    }
    return { ok: true, channel: 'telegram' };
  }

  if (channel === 'whatsapp') {
    const cleanedPhone = sanitizePhone(phone, { withPlus: false });
    const key = String(apiKey || '').trim();
    if (!cleanedPhone) {
      throw new Error('Enter a valid phone number with country code (e.g. 919876543210).');
    }
    if (!key) {
      throw new Error('CallMeBot API key is required for WhatsApp reminders.');
    }
    const text = `${title}\n${message}`;
    const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(
      cleanedPhone
    )}&text=${encodeURIComponent(text)}&apikey=${encodeURIComponent(key)}`;
    const res = await fetchWithTimeout(url, { method: 'GET' });
    const body = await res.text().catch(() => '');
    if (!res.ok || /error|invalid|not activated/i.test(body)) {
      throw new Error(`CallMeBot error: ${body.replace(/<[^>]+>/g, '').trim().slice(0, 140) || res.status}`);
    }
    return { ok: true, channel: 'whatsapp' };
  }

  if (channel === 'textbelt') {
    const cleanedPhone = sanitizePhone(phone, { withPlus: true });
    if (!cleanedPhone) {
      throw new Error('Enter a valid phone number with country code (e.g. +919876543210).');
    }
    const key = String(apiKey || '').trim() || 'textbelt';
    const res = await fetchWithTimeout('https://textbelt.com/text', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: cleanedPhone,
        message: `${title}: ${message}`,
        key
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      throw new Error(data.error || `TextBelt SMS error (${res.status})`);
    }
    return { ok: true, channel: 'textbelt', quotaRemaining: data.quotaRemaining };
  }

  throw new Error(`Unsupported reminder channel: ${channel}`);
}

function computeLocalTimeInfo(nowDate, tzOffsetMinutes = 330) {
  const shiftedMs = nowDate.getTime() + tzOffsetMinutes * 60 * 1000;
  const shifted = new Date(shiftedMs);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return {
    dateKey: `${y}-${m}-${d}`,
    localHour: shifted.getUTCHours(),
    localMinute: shifted.getUTCMinutes()
  };
}

function buildDueMessage(dueMeds, { maskNames = false } = {}) {
  const lines = dueMeds.map((m, idx) => {
    const label = maskNames ? `Drop #${m.index || idx + 1}` : m.name;
    return `• ${label}: ${m.count}/${m.dailyTarget} done (${m.remaining} left)`;
  });
  return `${lines.join('\n')}\nOpen DropTrack to tap +1 Drop Done.`;
}

async function runReminderCheckForSettings(settingsDoc, nowDate = new Date(), { force = false } = {}) {
  const config = decryptReminderSettings(settingsDoc);
  if (!force && !config.enabled) {
    return { sent: false, reason: 'disabled', dueCount: 0 };
  }
  if (config.channel === 'browser') {
    return { sent: false, reason: 'browser_only', dueCount: 0 };
  }

  const { dateKey, localHour } = computeLocalTimeInfo(nowDate, config.timezoneOffsetMinutes);
  if (!force && (localHour < config.dayStartHour || localHour >= config.dayEndHour)) {
    return { sent: false, reason: 'quiet_hours', dueCount: 0 };
  }

  const [rawMeds, rawEntries] = await Promise.all([
    DropMedication.find({ userId: config.userId, active: true })
      .sort({ sortOrder: 1, createdAt: 1 })
      .lean(),
    DropEntry.find({ userId: config.userId, dateKey }).sort({ takenAt: -1 }).lean()
  ]);

  if (rawMeds.length === 0) {
    return { sent: false, reason: 'no_medications', dueCount: 0 };
  }

  const medications = rawMeds.map(decryptMedication);
  const entriesByMed = new Map();
  for (const e of rawEntries) {
    const id = String(e.medicationId);
    if (!entriesByMed.has(id)) entriesByMed.set(id, []);
    entriesByMed.get(id).push(e);
  }

  const nowMs = nowDate.getTime();
  const cooldownMs = Math.max(15, config.cooldownMinutes || 60) * 60 * 1000;
  const lastNotifiedMap = { ...(settingsDoc.lastNotifiedByMed || {}) };
  const dueMeds = [];

  for (let i = 0; i < medications.length; i += 1) {
    const med = medications[i];
    const medId = String(med._id);
    const medEntries = entriesByMed.get(medId) || [];
    const count = medEntries.length;
    if (count >= med.dailyTarget) continue;

    const intervalHrs =
      med.intervalHours && med.intervalHours > 0
        ? med.intervalHours
        : Math.max(0.5, Math.round((16 / med.dailyTarget) * 2) / 2);

    const lastTakenMs = medEntries.length > 0 ? new Date(medEntries[0].takenAt).getTime() : null;
    const isDue = lastTakenMs === null || nowMs >= lastTakenMs + intervalHrs * 60 * 60 * 1000;
    if (!isDue) continue;

    const lastNotifiedIso = lastNotifiedMap[medId];
    const lastNotifiedMs = lastNotifiedIso ? new Date(lastNotifiedIso).getTime() : 0;
    if (!force && nowMs - lastNotifiedMs < cooldownMs) {
      continue;
    }

    dueMeds.push({
      id: medId,
      index: i + 1,
      name: med.name,
      count,
      dailyTarget: med.dailyTarget,
      remaining: med.dailyTarget - count
    });
  }

  if (dueMeds.length === 0) {
    return { sent: false, reason: 'none_due', dueCount: 0 };
  }

  const maskNames = Boolean(config.maskNamesInAlerts);
  const title =
    dueMeds.length === 1
      ? `DropTrack: ${maskNames ? `Drop #${dueMeds[0].index}` : dueMeds[0].name} due`
      : `DropTrack: ${dueMeds.length} eye drops due`;
  const message = buildDueMessage(dueMeds, { maskNames });

  const replyMarkup =
    config.channel === 'telegram' && config.botConnected
      ? {
          inline_keyboard: [
            dueMeds.slice(0, 3).map((m) => ({
              text: `+1 #${m.index}`,
              callback_data: `drop:${m.id}`
            })),
            [{ text: '📊 Full Status', callback_data: 'status' }]
          ]
        }
      : undefined;

  try {
    await sendNotification(config, title, message, { replyMarkup });
    const isoNow = nowDate.toISOString();
    for (const m of dueMeds) {
      lastNotifiedMap[m.id] = isoNow;
    }
    settingsDoc.lastNotifiedByMed = lastNotifiedMap;
    settingsDoc.markModified('lastNotifiedByMed');
    settingsDoc.lastSentAt = nowDate;
    settingsDoc.lastStatus = 'sent';
    settingsDoc.lastError = '';
    await settingsDoc.save();
    return { sent: true, dueCount: dueMeds.length, channel: config.channel };
  } catch (err) {
    settingsDoc.lastStatus = 'error';
    settingsDoc.lastError = String(err.message || 'Send failed').slice(0, 240);
    await settingsDoc.save();
    return { sent: false, reason: 'send_error', error: err.message, dueCount: dueMeds.length };
  }
}

let isTickRunning = false;

async function runAllReminders() {
  if (isTickRunning) return { skipped: true, reason: 'already_running' };
  isTickRunning = true;
  try {
    const enabledDocs = await ReminderSettings.find({
      enabled: true,
      channel: { $ne: 'browser' }
    });
    const results = [];
    for (const doc of enabledDocs) {
      const result = await runReminderCheckForSettings(doc, new Date());
      results.push({ userId: String(doc.userId), ...result });
    }
    return { checked: enabledDocs.length, results };
  } finally {
    isTickRunning = false;
  }
}

let schedulerTimer = null;

function startReminderScheduler(intervalMs = 60 * 1000) {
  if (schedulerTimer) return schedulerTimer;
  schedulerTimer = setInterval(() => {
    runAllReminders().catch((err) => {
      console.error('[reminders] Scheduler error:', err.message);
    });
  }, intervalMs);
  if (typeof schedulerTimer.unref === 'function') {
    schedulerTimer.unref();
  }
  console.log('[reminders] Background reminder scheduler active (every 60s)');
  return schedulerTimer;
}

module.exports = {
  sendNotification,
  buildEmailHtml,
  computeLocalTimeInfo,
  buildDueMessage,
  runReminderCheckForSettings,
  runAllReminders,
  startReminderScheduler
};
