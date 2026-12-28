const crypto = require('crypto');
const DropMedication = require('../models/DropMedication');
const DropEntry = require('../models/DropEntry');
const { decryptReminderSettings } = require('../models/ReminderSettings');
const { decryptMedication, decryptText, isEncrypted, getKeyFingerprint } = require('./crypto');
const { computeLocalTimeInfo } = require('./reminderSender');

const FETCH_TIMEOUT_MS = 10000;
const TELEGRAM_TOKEN_REGEX = /^[0-9]+:[A-Za-z0-9_-]{20,}$/;
const CHAT_ID_REGEX = /^-?[0-9]+$/;

async function telegramApiCall(botToken, method, body = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      throw new Error(data.description || `Telegram API error (${res.status})`);
    }
    return data.result;
  } finally {
    clearTimeout(timer);
  }
}

function formatMedLabel(med, idx, maskNames) {
  return maskNames ? `Drop #${idx + 1} (${med.dailyTarget}x)` : med.name;
}

async function getDailySnapshotForUser(userId, tzOffsetMinutes, nowDate = new Date()) {
  const { dateKey } = computeLocalTimeInfo(nowDate, tzOffsetMinutes);
  const [rawMeds, rawEntries] = await Promise.all([
    DropMedication.find({ userId, active: true }).sort({ sortOrder: 1, createdAt: 1 }).lean(),
    DropEntry.find({ userId, dateKey }).sort({ takenAt: -1 }).lean()
  ]);

  const medications = rawMeds.map(decryptMedication);
  const counts = new Map();
  const lastTaken = new Map();
  for (const e of rawEntries) {
    const id = String(e.medicationId);
    counts.set(id, (counts.get(id) || 0) + 1);
    if (!lastTaken.has(id)) lastTaken.set(id, e.takenAt);
  }

  let totalTaken = 0;
  let totalTarget = 0;
  const items = medications.map((med, idx) => {
    const count = counts.get(String(med._id)) || 0;
    totalTaken += count;
    totalTarget += med.dailyTarget;
    const intervalHrs =
      med.intervalHours && med.intervalHours > 0
        ? med.intervalHours
        : Math.max(0.5, Math.round((16 / med.dailyTarget) * 2) / 2);
    const lastMs = lastTaken.has(String(med._id))
      ? new Date(lastTaken.get(String(med._id))).getTime()
      : null;
    const isDue =
      count < med.dailyTarget &&
      (lastMs === null || nowDate.getTime() >= lastMs + intervalHrs * 60 * 60 * 1000);

    return {
      ...med,
      index: idx + 1,
      count,
      remaining: Math.max(0, med.dailyTarget - count),
      completed: count >= med.dailyTarget,
      isDue
    };
  });

  return { dateKey, totalTaken, totalTarget, items };
}

function buildStatusReply(snapshot, maskNames) {
  if (snapshot.items.length === 0) {
    return {
      text: `DropTrack (${snapshot.dateKey})\nNo active eye drops configured yet.`,
      replyMarkup: undefined
    };
  }

  const pct =
    snapshot.totalTarget > 0
      ? Math.min(100, Math.round((snapshot.totalTaken / snapshot.totalTarget) * 100))
      : 0;

  const lines = snapshot.items.map((m, idx) => {
    const icon = m.completed ? '✅' : m.isDue ? '⏰' : '💧';
    const label = formatMedLabel(m, idx, maskNames);
    return `${icon} ${m.index}. ${label}: ${m.count}/${m.dailyTarget}`;
  });

  const text = [
    `DropTrack Status (${snapshot.dateKey})`,
    `Progress: ${snapshot.totalTaken}/${snapshot.totalTarget} (${pct}%)`,
    '',
    ...lines,
    '',
    'Tap a button below or send /drop 1 to log +1.'
  ].join('\n');

  const buttons = snapshot.items.slice(0, 6).map((m, idx) => ({
    text: `+1 #${m.index}${maskNames ? '' : ` (${m.count}/${m.dailyTarget})`}`,
    callback_data: `drop:${m._id}`
  }));

  const rows = [];
  for (let i = 0; i < buttons.length; i += 2) {
    rows.push(buttons.slice(i, i + 2));
  }
  rows.push([{ text: '🔄 Refresh Status', callback_data: 'status' }]);

  return {
    text,
    replyMarkup: { inline_keyboard: rows }
  };
}

function buildHelpText() {
  return [
    '🔒 DropTrack Secured Data Bot',
    '',
    'Commands (owner Chat ID only):',
    '/status — Today’s encrypted counts + quick buttons',
    '/drop 1 — Log +1 drop for item #1 (or name)',
    '/undo 1 — Undo latest entry for item #1',
    '/due — Show drops due right now',
    '/encrypt — Verify AES-256-GCM encryption status',
    '/help — Show this command menu'
  ].join('\n');
}

function verifyWebhookSecretHeader(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(String(provided), 'utf8');
  const b = Buffer.from(String(expected), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function resolveMedFromArg(items, arg) {
  const cleaned = String(arg || '').trim().toLowerCase();
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (Number.isInteger(num) && num >= 1 && num <= items.length) {
    return items[num - 1];
  }
  return items.find((m) => m.name.toLowerCase().includes(cleaned)) || null;
}

async function processBotCommand({ settingsDoc, config, commandText }) {
  const userId = config.userId;
  const maskNames = Boolean(config.maskNamesInAlerts);
  const snapshot = await getDailySnapshotForUser(userId, config.timezoneOffsetMinutes);

  const trimmed = String(commandText || '').trim();
  const [rawCmd, ...restParts] = trimmed.split(/\s+/);
  const cmd = rawCmd.toLowerCase().split('@')[0];
  const arg = restParts.join(' ').trim();

  if (cmd === '/start' || cmd === '/help') {
    return { text: buildHelpText() };
  }

  if (cmd === '/status') {
    return buildStatusReply(snapshot, maskNames);
  }

  if (cmd === '/due') {
    const due = snapshot.items.filter((m) => m.isDue);
    if (due.length === 0) {
      return { text: `✅ No drops due right now (${snapshot.totalTaken}/${snapshot.totalTarget} done today).` };
    }
    const lines = due.map(
      (m) => `⏰ ${m.index}. ${maskNames ? `Drop #${m.index}` : m.name}: ${m.count}/${m.dailyTarget} (${m.remaining} left)`
    );
    return {
      text: `Drops Due Now (${snapshot.dateKey}):\n\n${lines.join('\n')}`,
      replyMarkup: {
        inline_keyboard: [
          due.slice(0, 3).map((m) => ({
            text: `+1 #${m.index}`,
            callback_data: `drop:${m._id}`
          }))
        ]
      }
    };
  }

  if (cmd === '/drop') {
    const med = resolveMedFromArg(snapshot.items, arg || '1');
    if (!med) {
      return { text: 'Drop not found. Send /status to see numbered drops (e.g. /drop 1).' };
    }
    await DropEntry.create({
      userId,
      medicationId: med._id,
      dateKey: snapshot.dateKey,
      takenAt: new Date(),
      eyeSide: decryptText(med.eyeSide) || 'both',
      note: 'Logged via Secured Data Bot'
    });
    const newCount = med.count + 1;
    const label = maskNames ? `Drop #${med.index}` : med.name;
    const doneTag = newCount >= med.dailyTarget ? ' ✅ Target reached!' : '';
    const updatedSnap = await getDailySnapshotForUser(userId, config.timezoneOffsetMinutes);
    return {
      text: `💧 Logged +1 ${label}: ${newCount}/${med.dailyTarget}${doneTag}\nToday total: ${updatedSnap.totalTaken}/${updatedSnap.totalTarget}`,
      replyMarkup: {
        inline_keyboard: [[
          { text: `↩ Undo #${med.index}`, callback_data: `undo:${med._id}` },
          { text: '🔄 Status', callback_data: 'status' }
        ]]
      }
    };
  }

  if (cmd === '/undo') {
    const med = resolveMedFromArg(snapshot.items, arg || '1');
    if (!med) {
      return { text: 'Drop not found. Send /status to see numbered drops (e.g. /undo 1).' };
    }
    const deleted = await DropEntry.findOneAndDelete({
      userId,
      medicationId: med._id,
      dateKey: snapshot.dateKey
    }).sort({ takenAt: -1, createdAt: -1 });
    if (!deleted) {
      return { text: `Nothing to undo for #${med.index} today.` };
    }
    const newCount = Math.max(0, med.count - 1);
    const label = maskNames ? `Drop #${med.index}` : med.name;
    return { text: `↩ Undid last ${label} entry. Count is now ${newCount}/${med.dailyTarget}.` };
  }

  if (cmd === '/encrypt') {
    const [rawMeds, rawEntries] = await Promise.all([
      DropMedication.find({ userId }).lean(),
      DropEntry.find({ userId }).lean()
    ]);
    const encMeds = rawMeds.filter((m) => isEncrypted(m.name) && isEncrypted(m.eyeSide)).length;
    const encEntries = rawEntries.filter(
      (e) => isEncrypted(e.eyeSide) && (e.note === '' || isEncrypted(e.note))
    ).length;

    return {
      text: [
        '🛡️ Encryption Verification (Live DB)',
        'Algorithm: AES-256-GCM',
        `Key Fingerprint: #${getKeyFingerprint()}`,
        `Medications Encrypted: ${encMeds}/${rawMeds.length}`,
        `Entries Encrypted: ${encEntries}/${rawEntries.length}`,
        `Privacy Mode: ${maskNames ? 'ON (names masked)' : 'OFF'}`,
        `Blocked Unauthorized Chats: ${settingsDoc.botBlockedAttempts || 0}`
      ].join('\n')
    };
  }

  return {
    text: 'Unknown command. Send /status or /help.'
  };
}

async function handleTelegramUpdate(settingsDoc, update, secretHeader) {
  const config = decryptReminderSettings(settingsDoc);
  if (!config.botConnected || !config.apiKey || !config.target || !config.botWebhookSecret) {
    return { ignored: true, reason: 'bot_not_connected' };
  }

  if (!verifyWebhookSecretHeader(secretHeader, config.botWebhookSecret)) {
    settingsDoc.botBlockedAttempts = (settingsDoc.botBlockedAttempts || 0) + 1;
    await settingsDoc.save();
    return { unauthorized: true, reason: 'invalid_webhook_secret' };
  }

  const callbackQuery = update?.callback_query;
  const message = update?.message;
  const incomingChatId = String(
    callbackQuery?.message?.chat?.id ?? message?.chat?.id ?? ''
  ).trim();

  // Strict allowlist: ONLY respond to the verified owner Chat ID
  if (!incomingChatId || incomingChatId !== String(config.target).trim()) {
    settingsDoc.botBlockedAttempts = (settingsDoc.botBlockedAttempts || 0) + 1;
    await settingsDoc.save();
    return { unauthorized: true, reason: 'unauthorized_chat_id' };
  }

  let reply = null;

  if (callbackQuery) {
    const data = String(callbackQuery.data || '');
    if (data === 'status') {
      reply = await processBotCommand({ settingsDoc, config, commandText: '/status' });
    } else if (data.startsWith('drop:')) {
      const medId = data.slice(5);
      const snapshot = await getDailySnapshotForUser(config.userId, config.timezoneOffsetMinutes);
      const med = snapshot.items.find((m) => String(m._id) === medId);
      if (med) {
        reply = await processBotCommand({
          settingsDoc,
          config,
          commandText: `/drop ${med.index}`
        });
      }
    } else if (data.startsWith('undo:')) {
      const medId = data.slice(5);
      const snapshot = await getDailySnapshotForUser(config.userId, config.timezoneOffsetMinutes);
      const med = snapshot.items.find((m) => String(m._id) === medId);
      if (med) {
        reply = await processBotCommand({
          settingsDoc,
          config,
          commandText: `/undo ${med.index}`
        });
      }
    }

    await telegramApiCall(config.apiKey, 'answerCallbackQuery', {
      callback_query_id: callbackQuery.id,
      text: 'Updated!'
    }).catch(() => {});
  } else if (message?.text) {
    reply = await processBotCommand({
      settingsDoc,
      config,
      commandText: message.text
    });
  }

  if (reply) {
    await telegramApiCall(config.apiKey, 'sendMessage', {
      chat_id: config.target,
      text: reply.text,
      reply_markup: reply.replyMarkup
    });
    settingsDoc.botLastCommandAt = new Date();
    await settingsDoc.save();
  }

  return { ok: true, replied: Boolean(reply) };
}

async function connectTelegramWebhook(settingsDoc, publicBaseUrl) {
  const config = decryptReminderSettings(settingsDoc);
  if (!TELEGRAM_TOKEN_REGEX.test(String(config.apiKey || '').trim())) {
    throw new Error('Save a valid Telegram Bot Token first.');
  }
  if (!CHAT_ID_REGEX.test(String(config.target || '').trim())) {
    throw new Error('Save a valid Telegram Chat ID first.');
  }
  if (!publicBaseUrl || !publicBaseUrl.startsWith('https://')) {
    throw new Error(
      'Telegram webhooks require a public HTTPS URL (deploy on Render first, or pass your https:// URL).'
    );
  }

  const secret = crypto.randomBytes(24).toString('hex');
  const webhookUrl = `${publicBaseUrl.replace(/\/$/, '')}/api/reminders/telegram/webhook/${settingsDoc.userId}`;

  const me = await telegramApiCall(config.apiKey, 'getMe');
  await telegramApiCall(config.apiKey, 'setWebhook', {
    url: webhookUrl,
    secret_token: secret,
    allowed_updates: ['message', 'callback_query'],
    drop_pending_updates: true
  });

  await telegramApiCall(config.apiKey, 'setMyCommands', {
    commands: [
      { command: 'status', description: 'Today’s eye drop counts & quick buttons' },
      { command: 'drop', description: 'Log +1 drop (e.g. /drop 1)' },
      { command: 'undo', description: 'Undo latest entry (e.g. /undo 1)' },
      { command: 'due', description: 'Show drops due right now' },
      { command: 'encrypt', description: 'Verify AES-256-GCM encryption' },
      { command: 'help', description: 'Show command menu' }
    ]
  }).catch(() => {});

  settingsDoc.botWebhookSecret = secret;
  settingsDoc.botConnected = true;
  settingsDoc.botUsername = me?.username || '';
  settingsDoc.channel = 'telegram';
  await settingsDoc.save();

  await telegramApiCall(config.apiKey, 'sendMessage', {
    chat_id: config.target,
    text: `🔒 DropTrack Secured Data Bot is now connected!\nOnly your Chat ID can access your encrypted data.\n\nSend /status anytime to check or log drops.`
  }).catch(() => {});

  return {
    botConnected: true,
    botUsername: settingsDoc.botUsername
  };
}

async function disconnectTelegramWebhook(settingsDoc) {
  const config = decryptReminderSettings(settingsDoc);
  if (config.apiKey && TELEGRAM_TOKEN_REGEX.test(config.apiKey)) {
    await telegramApiCall(config.apiKey, 'deleteWebhook', {
      drop_pending_updates: true
    }).catch(() => {});
  }
  settingsDoc.botConnected = false;
  settingsDoc.botWebhookSecret = '';
  settingsDoc.botUsername = '';
  await settingsDoc.save();
  return { botConnected: false };
}

module.exports = {
  handleTelegramUpdate,
  connectTelegramWebhook,
  disconnectTelegramWebhook,
  verifyWebhookSecretHeader,
  processBotCommand
};
