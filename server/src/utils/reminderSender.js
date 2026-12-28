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

function buildEmailHtml(title, message, options = {}) {
  const { report, appUrl } = options;

  if (report) {
    const renderRow = (m, badgeText, badgeBg, badgeColor) => `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid #e2e8f0;">
        <div style="font-size:14px;color:#0f172a;font-weight:600;">${escapeHtml(m.label)}</div>
        <div style="font-size:12px;font-weight:700;background:${badgeBg};color:${badgeColor};padding:3px 8px;border-radius:999px;white-space:nowrap;">
          ${escapeHtml(badgeText)}
        </div>
      </div>`;

    const dueHtml = report.dueMeds.length > 0
      ? `<div style="margin-bottom:14px;background:#fffbeb;border:1px solid #fde68a;border-radius:12px;padding:12px 14px;">
           <div style="font-size:12px;font-weight:800;color:#b45309;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:6px;">
             ⏰ Give Now (${report.dueMeds.length} ${report.dueMeds.length === 1 ? 'drop' : 'drops'})
           </div>
           ${report.dueMeds
             .map((m) => renderRow(m, `${m.count}/${m.dailyTarget} • ${m.remaining} left`, '#fef3c7', '#92400e'))
             .join('')}
         </div>`
      : '';

    const upcomingHtml = report.upcomingMeds.length > 0
      ? `<div style="margin-bottom:14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px 14px;">
           <div style="font-size:12px;font-weight:800;color:#334155;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:6px;">
             🕒 Still Pending Later (${report.upcomingMeds.length} ${report.upcomingMeds.length === 1 ? 'drop' : 'drops'})
           </div>
           ${report.upcomingMeds
             .map((m) => renderRow(m, `${m.count}/${m.dailyTarget} • next ${m.nextDueText}`, '#e2e8f0', '#334155'))
             .join('')}
         </div>`
      : '';

    const doneHtml = report.completedMeds.length > 0
      ? `<div style="margin-bottom:14px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:12px 14px;">
           <div style="font-size:12px;font-weight:800;color:#15803d;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:6px;">
             ✅ Completed Today (${report.completedMeds.length})
           </div>
           ${report.completedMeds
             .map((m) => renderRow(m, `${m.count}/${m.dailyTarget} done`, '#dcfce7', '#166534'))
             .join('')}
         </div>`
      : '';

    const openLinkHtml = appUrl
      ? `<div style="margin-top:16px;text-align:center;">
           <a href="${escapeHtml(appUrl)}" style="display:inline-block;background:#0d9488;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:10px 20px;border-radius:10px;">
             Open DropTrack to Log +1 Drop
           </a>
         </div>`
      : '';

    return `<!doctype html>
<html>
  <body style="margin:0;padding:20px;background:#f1f5f9;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;">
    <div style="max-width:500px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:22px;">
      <div style="font-size:12px;font-weight:800;color:#0d9488;text-transform:uppercase;letter-spacing:0.05em;">
        DropTrack Daily Track • ${escapeHtml(report.dateKey)}
      </div>
      <h2 style="margin:6px 0 12px;font-size:19px;color:#0f172a;">${escapeHtml(title)}</h2>
      <div style="margin-bottom:14px;background:#f0fdfa;border:1px solid #99f6e4;border-radius:12px;padding:12px 14px;font-size:13px;color:#115e59;">
        <strong>Different drops still left:</strong> ${report.pendingDifferentDrops} of ${report.totalDifferentDrops}<br/>
        <strong>Total doses remaining:</strong> ${report.totalRemaining} (${report.totalTaken}/${report.totalTarget} done today • ${report.percent}%)
      </div>
      ${dueHtml}
      ${upcomingHtml}
      ${doneHtml}
      ${openLinkHtml}
      <p style="margin:18px 0 0;font-size:11px;color:#64748b;text-align:center;">
        Sent automatically by DropTrack • Data encrypted at rest with AES-256-GCM.
      </p>
    </div>
  </body>
</html>`;
  }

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
    const rawHost = String(emailHost || process.env.SMTP_HOST || 'resend').trim();
    const hostLower = rawHost.toLowerCase();
    const rawKey = String(apiKey || process.env.RESEND_API_KEY || process.env.BREVO_API_KEY || process.env.SMTP_PASS || '').trim();
    const fromEmail = String(emailFrom || process.env.EMAIL_FROM || process.env.SMTP_USER || '').trim();
    const html = buildEmailHtml(title, message, {
      report: options.report,
      appUrl: options.appUrl
    });
    const plainText = `${title}\n\n${message}`;

    if (!EMAIL_REGEX.test(to)) {
      throw new Error('Enter a valid recipient email address (e.g. you@gmail.com).');
    }

    // 1. Google Apps Script HTTPS Webhook (100% free Gmail over port 443 — never blocked on Render!)
    if (hostLower === 'apps-script' || /^https:\/\/script\.google\.com\/macros\//i.test(rawHost)) {
      if (!/^https:\/\/script\.google\.com\/macros\//i.test(rawHost)) {
        throw new Error('Paste your deployed Google Apps Script Web App URL (starts with https://script.google.com/macros/).');
      }
      const res = await fetchWithTimeout(rawHost, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to,
          subject: title,
          text: plainText,
          html,
          secret: rawKey || undefined
        })
      });
      const txt = await res.text().catch(() => '');
      if (!res.ok) {
        throw new Error(`Apps Script error (${res.status}): ${txt.slice(0, 140) || 'failed to send'}`);
      }
      if (/error/i.test(txt) && !/"ok"\s*:\s*true/i.test(txt)) {
        throw new Error(`Apps Script error: ${txt.slice(0, 140)}`);
      }
      return { ok: true, channel: 'email', provider: 'apps-script' };
    }

    // 2. Resend HTTPS API (100 free/day over port 443 — works on Render Free Tier!)
    if (hostLower === 'resend' || rawKey.startsWith('re_')) {
      const resendKey = String(apiKey || process.env.RESEND_API_KEY || '').trim();
      if (!resendKey) {
        throw new Error('Enter your Resend API key (starts with re_...). Get a free key at resend.com.');
      }
      const fromAddr = fromEmail && EMAIL_REGEX.test(fromEmail)
        ? `DropTrack <${fromEmail}>`
        : 'DropTrack <onboarding@resend.dev>';
      const res = await fetchWithTimeout('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: fromAddr,
          to: [to],
          subject: title,
          text: plainText,
          html
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || `Resend error (${res.status})`);
      }
      return { ok: true, channel: 'email', provider: 'resend' };
    }

    // 3. Brevo HTTPS API (300 free/day over port 443 — sends to any verified email on Render Free!)
    if (hostLower === 'brevo' || rawKey.startsWith('xkeysib-')) {
      const brevoKey = String(apiKey || process.env.BREVO_API_KEY || '').trim();
      if (!brevoKey) {
        throw new Error('Enter your Brevo API key (starts with xkeysib-...). Get a free key at brevo.com.');
      }
      const senderEmail = fromEmail && EMAIL_REGEX.test(fromEmail) ? fromEmail : to;
      const res = await fetchWithTimeout('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': brevoKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          sender: { name: 'DropTrack', email: senderEmail },
          to: [{ email: to }],
          subject: title,
          textContent: plainText,
          htmlContent: html
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || `Brevo error (${res.status})`);
      }
      return { ok: true, channel: 'email', provider: 'brevo' };
    }

    // 4. Standard SMTP fallback (works locally or on paid Render plans; blocked on Render Free Tier)
    const port = Number(emailPort || process.env.SMTP_PORT || 465);
    const user = String(fromEmail || process.env.SMTP_USER || to).trim();
    const pass = String(apiKey || process.env.SMTP_PASS || '').replace(/\s+/g, '');
    const fromAddr = String(process.env.EMAIL_FROM || user).trim();

    if (!EMAIL_REGEX.test(user)) {
      throw new Error('Enter a valid sender email address (e.g. your Gmail).');
    }
    if (!pass) {
      throw new Error(
        'SMTP / Gmail App Password is required. Note: Render Free Tier blocks SMTP ports 465/587 — switch provider to Resend, Brevo, or Google Apps Script.'
      );
    }

    const transporter = nodemailer.createTransport({
      host: rawHost,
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
        text: plainText,
        html
      });
    } catch (err) {
      const msg = String(err.message || 'SMTP send failed');
      if (/timeout|etimedout|econnrefused/i.test(msg)) {
        throw new Error(
          'SMTP connection timed out — Render Free Tier blocks ports 465 & 587. Switch Email Provider to "Resend (HTTPS)", "Brevo (HTTPS)", or "Google Apps Script" which work free on Render!'
        );
      }
      if (/535|invalid login|username and password/i.test(msg)) {
        throw new Error(
          'Email login failed. For Gmail SMTP, use a 16-character App Password (not your regular password).'
        );
      }
      throw new Error(`Email error: ${msg.slice(0, 160)}`);
    }
    return { ok: true, channel: 'email', provider: 'smtp' };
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

function formatLocalClock(ms, tzOffsetMinutes = 330) {
  const shifted = new Date(ms + tzOffsetMinutes * 60 * 1000);
  const hh24 = shifted.getUTCHours();
  const mm = String(shifted.getUTCMinutes()).padStart(2, '0');
  const suffix = hh24 >= 12 ? 'PM' : 'AM';
  const hh12 = hh24 % 12 === 0 ? 12 : hh24 % 12;
  return `${hh12}:${mm} ${suffix}`;
}

function buildDueMessage(dueMeds, { maskNames = false } = {}) {
  const lines = dueMeds.map((m, idx) => {
    const label = maskNames ? `Drop #${m.index || idx + 1}` : m.name;
    return `• ${label}: ${m.count}/${m.dailyTarget} done (${m.remaining} left)`;
  });
  return `${lines.join('\n')}\nOpen DropTrack to tap +1 Drop Done.`;
}

function buildDailyTrackReport({
  medications,
  entriesByMed,
  dateKey,
  nowDate,
  tzOffsetMinutes = 330,
  maskNames = false,
  appUrl = ''
}) {
  const nowMs = nowDate.getTime();
  const dueMeds = [];
  const upcomingMeds = [];
  const completedMeds = [];

  let totalTaken = 0;
  let totalTarget = 0;

  for (let i = 0; i < medications.length; i += 1) {
    const med = medications[i];
    const medId = String(med._id);
    const medEntries = entriesByMed.get(medId) || [];
    const count = medEntries.length;
    const remaining = Math.max(0, med.dailyTarget - count);
    const label = maskNames ? `Drop #${i + 1} (${med.dailyTarget}x)` : med.name;

    totalTaken += count;
    totalTarget += med.dailyTarget;

    if (count >= med.dailyTarget) {
      completedMeds.push({
        id: medId,
        index: i + 1,
        name: med.name,
        label,
        count,
        dailyTarget: med.dailyTarget,
        remaining: 0
      });
      continue;
    }

    const intervalHrs =
      med.intervalHours && med.intervalHours > 0
        ? med.intervalHours
        : Math.max(0.5, Math.round((16 / med.dailyTarget) * 2) / 2);

    const lastTakenMs = medEntries.length > 0 ? new Date(medEntries[0].takenAt).getTime() : null;
    const nextDueMs = lastTakenMs !== null ? lastTakenMs + intervalHrs * 60 * 60 * 1000 : nowMs;
    const isDue = lastTakenMs === null || nowMs >= nextDueMs;

    const item = {
      id: medId,
      index: i + 1,
      name: med.name,
      label,
      count,
      dailyTarget: med.dailyTarget,
      remaining,
      nextDueMs,
      nextDueText: lastTakenMs === null ? 'now' : formatLocalClock(nextDueMs, tzOffsetMinutes)
    };

    if (isDue) {
      dueMeds.push(item);
    } else {
      upcomingMeds.push(item);
    }
  }

  upcomingMeds.sort((a, b) => a.nextDueMs - b.nextDueMs);

  const pendingDifferentDrops = dueMeds.length + upcomingMeds.length;
  const totalRemaining = Math.max(0, totalTarget - totalTaken);
  const percent = totalTarget > 0 ? Math.min(100, Math.round((totalTaken / totalTarget) * 100)) : 0;

  let title;
  if (dueMeds.length === 1) {
    title = `Give ${dueMeds[0].label} now • ${pendingDifferentDrops} different ${
      pendingDifferentDrops === 1 ? 'drop' : 'drops'
    } left`;
  } else if (dueMeds.length > 1) {
    title = `Give ${dueMeds.length} drops now • ${pendingDifferentDrops} different drops left`;
  } else if (pendingDifferentDrops > 0) {
    title = `Daily Track: ${pendingDifferentDrops} different ${
      pendingDifferentDrops === 1 ? 'drop' : 'drops'
    } left (${totalRemaining} doses)`;
  } else {
    title = `All ${medications.length} eye drops completed today!`;
  }

  const lines = [
    `Date: ${dateKey}`,
    `Different drops left: ${pendingDifferentDrops} of ${medications.length}`,
    `Total doses left: ${totalRemaining} (${totalTaken}/${totalTarget} done • ${percent}%)`
  ];

  if (dueMeds.length > 0) {
    lines.push('', `GIVE NOW (${dueMeds.length}):`);
    for (const m of dueMeds) {
      lines.push(`• ${m.label}: ${m.count}/${m.dailyTarget} (${m.remaining} left)`);
    }
  }

  if (upcomingMeds.length > 0) {
    lines.push('', `STILL PENDING LATER (${upcomingMeds.length}):`);
    for (const m of upcomingMeds) {
      lines.push(`• ${m.label}: ${m.count}/${m.dailyTarget} — next at ${m.nextDueText}`);
    }
  }

  if (completedMeds.length > 0) {
    lines.push('', `COMPLETED TODAY (${completedMeds.length}):`);
    for (const m of completedMeds) {
      lines.push(`• ${m.label}: ${m.count}/${m.dailyTarget} ✓`);
    }
  }

  if (appUrl) {
    lines.push('', `Open DropTrack: ${appUrl}`);
  }

  return {
    dateKey,
    totalDifferentDrops: medications.length,
    pendingDifferentDrops,
    totalTaken,
    totalTarget,
    totalRemaining,
    percent,
    dueMeds,
    upcomingMeds,
    completedMeds,
    title,
    message: lines.join('\n')
  };
}

async function runReminderCheckForSettings(
  settingsDoc,
  nowDate = new Date(),
  { force = false, sendFullTrack = false, appUrl = '' } = {}
) {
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

  const resolvedAppUrl = appUrl || process.env.PUBLIC_APP_URL || '';
  const report = buildDailyTrackReport({
    medications,
    entriesByMed,
    dateKey,
    nowDate,
    tzOffsetMinutes: config.timezoneOffsetMinutes,
    maskNames: Boolean(config.maskNamesInAlerts),
    appUrl: resolvedAppUrl
  });

  const nowMs = nowDate.getTime();
  const cooldownMs = Math.max(15, config.cooldownMinutes || 60) * 60 * 1000;
  const lastNotifiedMap = { ...(settingsDoc.lastNotifiedByMed || {}) };

  const notifyDueMeds = report.dueMeds.filter((m) => {
    if (force || sendFullTrack) return true;
    const lastNotifiedIso = lastNotifiedMap[m.id];
    const lastNotifiedMs = lastNotifiedIso ? new Date(lastNotifiedIso).getTime() : 0;
    return nowMs - lastNotifiedMs >= cooldownMs;
  });

  if (!sendFullTrack && notifyDueMeds.length === 0) {
    return {
      sent: false,
      reason: 'none_due',
      dueCount: 0,
      pendingDifferentDrops: report.pendingDifferentDrops,
      totalRemaining: report.totalRemaining
    };
  }

  const replyMarkup =
    config.channel === 'telegram' && config.botConnected
      ? {
          inline_keyboard: [
            (report.dueMeds.length > 0 ? report.dueMeds : report.upcomingMeds)
              .slice(0, 3)
              .map((m) => ({
                text: `+1 #${m.index}`,
                callback_data: `drop:${m.id}`
              })),
            [{ text: '📊 Full Status', callback_data: 'status' }]
          ]
        }
      : undefined;

  try {
    await sendNotification(config, report.title, report.message, {
      replyMarkup,
      report,
      appUrl: resolvedAppUrl
    });
    const isoNow = nowDate.toISOString();
    for (const m of notifyDueMeds) {
      lastNotifiedMap[m.id] = isoNow;
    }
    settingsDoc.lastNotifiedByMed = lastNotifiedMap;
    settingsDoc.markModified('lastNotifiedByMed');
    settingsDoc.lastSentAt = nowDate;
    settingsDoc.lastStatus = 'sent';
    settingsDoc.lastError = '';
    await settingsDoc.save();
    return {
      sent: true,
      dueCount: report.dueMeds.length,
      pendingDifferentDrops: report.pendingDifferentDrops,
      totalRemaining: report.totalRemaining,
      channel: config.channel
    };
  } catch (err) {
    settingsDoc.lastStatus = 'error';
    settingsDoc.lastError = String(err.message || 'Send failed').slice(0, 240);
    await settingsDoc.save();
    return { sent: false, reason: 'send_error', error: err.message, dueCount: report.dueMeds.length };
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
  buildDailyTrackReport,
  runReminderCheckForSettings,
  runAllReminders,
  startReminderScheduler
};
