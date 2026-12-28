const crypto = require('crypto');
const mongoose = require('mongoose');
const express = require('express');
const {
  CHANNELS,
  ReminderSettings,
  decryptReminderSettings,
  toSafeReminderResponse
} = require('../models/ReminderSettings');
const {
  sendNotification,
  runReminderCheckForSettings,
  runAllReminders
} = require('../utils/reminderSender');
const {
  handleTelegramUpdate,
  connectTelegramWebhook,
  disconnectTelegramWebhook
} = require('../utils/telegramBot');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

function isValidCronSecret(provided) {
  const configured = process.env.REMINDER_CRON_SECRET;
  if (!configured || !provided) return false;
  const a = Buffer.from(String(configured), 'utf8');
  const b = Buffer.from(String(provided), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// External cron endpoint (e.g., free cron-job.org every 5 min to wake Render & send due alerts)
router.post('/tick', async (req, res, next) => {
  try {
    if (!process.env.REMINDER_CRON_SECRET) {
      return res.status(503).json({
        error: 'REMINDER_CRON_SECRET is not configured on this server.'
      });
    }
    const provided = req.headers['x-cron-secret'] || req.query.secret;
    if (!isValidCronSecret(provided)) {
      return res.status(401).json({ error: 'Invalid cron secret.' });
    }
    const summary = await runAllReminders();
    res.json({ ok: true, ...summary, timestamp: new Date().toISOString() });
  } catch (err) {
    next(err);
  }
});

// Telegram Secured Data Bot webhook (verified by secret token header + strict Chat ID allowlist)
router.post('/telegram/webhook/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ ok: false });
    }
    const doc = await ReminderSettings.findOne({ userId });
    if (!doc) {
      return res.status(404).json({ ok: false });
    }
    const secretHeader = req.headers['x-telegram-bot-api-secret-token'];
    const result = await handleTelegramUpdate(doc, req.body, secretHeader);
    if (result.unauthorized) {
      return res.status(403).json({ ok: false, error: 'Unauthorized' });
    }
    return res.json({ ok: true });
  } catch (err) {
    console.error('[telegram-bot] Webhook error:', err.message);
    return res.status(200).json({ ok: true });
  }
});

// All remaining reminder & bot management routes require authenticated login
router.use(requireAuth);

async function getOrCreateSettings(userId) {
  let doc = await ReminderSettings.findOne({ userId });
  if (!doc) {
    doc = await ReminderSettings.create({ userId });
  }
  return doc;
}

function isSmtpEnvConfigured() {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

router.get('/', async (req, res, next) => {
  try {
    const doc = await getOrCreateSettings(req.user._id);
    res.json({
      ...toSafeReminderResponse(doc),
      cronConfigured: Boolean(process.env.REMINDER_CRON_SECRET),
      smtpEnvConfigured: isSmtpEnvConfigured()
    });
  } catch (err) {
    next(err);
  }
});

router.put('/', async (req, res, next) => {
  try {
    const doc = await getOrCreateSettings(req.user._id);
    const existing = decryptReminderSettings(doc);

    const {
      enabled,
      channel,
      phone,
      apiKey,
      target,
      emailFrom,
      emailHost,
      emailPort,
      maskNamesInAlerts,
      timezoneOffsetMinutes,
      dayStartHour,
      dayEndHour,
      cooldownMinutes
    } = req.body;

    if (channel !== undefined) {
      if (!CHANNELS.includes(channel)) {
        return res.status(400).json({ error: 'Invalid notification channel.' });
      }
      doc.channel = channel;
    }

    if (typeof enabled === 'boolean') {
      doc.enabled = enabled;
    }

    if (typeof maskNamesInAlerts === 'boolean') {
      doc.maskNamesInAlerts = maskNamesInAlerts;
    }

    // Preserve previously stored encrypted secret if client leaves field blank
    doc.phone = phone !== undefined && String(phone).trim() !== '' ? String(phone).trim() : existing.phone;
    doc.apiKey = apiKey !== undefined && String(apiKey).trim() !== '' ? String(apiKey).trim() : existing.apiKey;
    if (target !== undefined) {
      doc.target = String(target).trim();
    } else {
      doc.target = existing.target;
    }
    if (emailFrom !== undefined) {
      doc.emailFrom = String(emailFrom).trim();
    } else {
      doc.emailFrom = existing.emailFrom;
    }
    if (emailHost !== undefined) {
      doc.emailHost = String(emailHost).trim() || 'smtp.gmail.com';
    }
    if (emailPort !== undefined) {
      const p = Number(emailPort);
      if (Number.isInteger(p) && p >= 1 && p <= 65535) doc.emailPort = p;
    }
    doc.botWebhookSecret = existing.botWebhookSecret || '';

    // Allow explicit clearing when requested
    if (req.body.clearSecrets === true) {
      doc.phone = '';
      doc.apiKey = '';
      doc.target = '';
      doc.emailFrom = '';
      doc.botWebhookSecret = '';
      doc.botConnected = false;
      doc.botUsername = '';
      doc.enabled = false;
    }

    if (timezoneOffsetMinutes !== undefined) {
      const tz = Number(timezoneOffsetMinutes);
      if (Number.isFinite(tz) && tz >= -720 && tz <= 840) {
        doc.timezoneOffsetMinutes = Math.round(tz);
      }
    }

    if (dayStartHour !== undefined) {
      const h = Number(dayStartHour);
      if (Number.isInteger(h) && h >= 0 && h <= 23) doc.dayStartHour = h;
    }

    if (dayEndHour !== undefined) {
      const h = Number(dayEndHour);
      if (Number.isInteger(h) && h >= 1 && h <= 24) doc.dayEndHour = h;
    }

    if (cooldownMinutes !== undefined) {
      const c = Number(cooldownMinutes);
      if (Number.isInteger(c) && c >= 15 && c <= 360) doc.cooldownMinutes = c;
    }

    await doc.save();

    res.json({
      ...toSafeReminderResponse(doc),
      cronConfigured: Boolean(process.env.REMINDER_CRON_SECRET),
      smtpEnvConfigured: isSmtpEnvConfigured()
    });
  } catch (err) {
    next(err);
  }
});

router.post('/test', async (req, res, next) => {
  try {
    const doc = await getOrCreateSettings(req.user._id);
    const saved = decryptReminderSettings(doc);

    const config = {
      channel: CHANNELS.includes(req.body.channel) ? req.body.channel : saved.channel,
      phone: req.body.phone && String(req.body.phone).trim() ? String(req.body.phone).trim() : saved.phone,
      apiKey: req.body.apiKey && String(req.body.apiKey).trim() ? String(req.body.apiKey).trim() : saved.apiKey,
      target: req.body.target !== undefined && String(req.body.target).trim() !== ''
        ? String(req.body.target).trim()
        : saved.target,
      emailFrom: req.body.emailFrom !== undefined && String(req.body.emailFrom).trim() !== ''
        ? String(req.body.emailFrom).trim()
        : saved.emailFrom,
      emailHost: req.body.emailHost && String(req.body.emailHost).trim()
        ? String(req.body.emailHost).trim()
        : saved.emailHost,
      emailPort: req.body.emailPort ? Number(req.body.emailPort) : saved.emailPort
    };

    const result = await sendNotification(
      config,
      'DropTrack Test Reminder',
      'Your free eye drop reminders are connected and working! Open DropTrack to log +1 drop.'
    );

    doc.phone = saved.phone;
    doc.apiKey = saved.apiKey;
    doc.target = saved.target;
    doc.emailFrom = saved.emailFrom;
    doc.botWebhookSecret = saved.botWebhookSecret;
    doc.lastSentAt = new Date();
    doc.lastStatus = 'sent';
    doc.lastError = '';
    await doc.save();

    res.json({
      ok: true,
      result,
      lastSentAt: doc.lastSentAt
    });
  } catch (err) {
    try {
      await ReminderSettings.updateOne(
        { userId: req.user._id },
        { $set: { lastStatus: 'error', lastError: String(err.message || 'Test failed').slice(0, 240) } }
      );
    } catch {
      // ignore
    }
    res.status(400).json({ error: err.message || 'Failed to send test reminder.' });
  }
});

function inferAppUrl(req) {
  if (process.env.PUBLIC_APP_URL) return process.env.PUBLIC_APP_URL;
  const forwardedProto = req.headers['x-forwarded-proto'];
  const protocol = forwardedProto ? String(forwardedProto).split(',')[0].trim() : req.protocol;
  const host = req.headers['x-forwarded-host'] || req.get('host');
  return host ? `${protocol}://${host}` : '';
}

router.post('/check-now', async (req, res, next) => {
  try {
    const doc = await getOrCreateSettings(req.user._id);
    const result = await runReminderCheckForSettings(doc, new Date(), {
      force: true,
      sendFullTrack: false,
      appUrl: inferAppUrl(req)
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/send-track', async (req, res, next) => {
  try {
    const doc = await getOrCreateSettings(req.user._id);
    const result = await runReminderCheckForSettings(doc, new Date(), {
      force: true,
      sendFullTrack: true,
      appUrl: inferAppUrl(req)
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/telegram/connect', async (req, res) => {
  try {
    const doc = await getOrCreateSettings(req.user._id);
    const existing = decryptReminderSettings(doc);

    // Save any newly typed token/chatId before registering webhook
    doc.phone = existing.phone;
    doc.apiKey =
      req.body.apiKey && String(req.body.apiKey).trim()
        ? String(req.body.apiKey).trim()
        : existing.apiKey;
    doc.target =
      req.body.target !== undefined && String(req.body.target).trim() !== ''
        ? String(req.body.target).trim()
        : existing.target;
    doc.botWebhookSecret = existing.botWebhookSecret || '';
    if (typeof req.body.maskNamesInAlerts === 'boolean') {
      doc.maskNamesInAlerts = req.body.maskNamesInAlerts;
    }
    await doc.save();

    const forwardedProto = req.headers['x-forwarded-proto'];
    const protocol = forwardedProto ? String(forwardedProto).split(',')[0].trim() : req.protocol;
    const host = req.headers['x-forwarded-host'] || req.get('host');
    const inferredBase = host ? `${protocol}://${host}` : '';
    const publicBaseUrl =
      (req.body.publicBaseUrl && String(req.body.publicBaseUrl).trim()) ||
      process.env.PUBLIC_APP_URL ||
      inferredBase;

    const result = await connectTelegramWebhook(doc, publicBaseUrl);
    res.json({
      ok: true,
      ...result,
      settings: {
        ...toSafeReminderResponse(doc),
        cronConfigured: Boolean(process.env.REMINDER_CRON_SECRET)
      }
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not connect Telegram Secured Data Bot.' });
  }
});

router.post('/telegram/disconnect', async (req, res, next) => {
  try {
    const doc = await getOrCreateSettings(req.user._id);
    await disconnectTelegramWebhook(doc);
    res.json({
      ok: true,
      settings: {
        ...toSafeReminderResponse(doc),
        cronConfigured: Boolean(process.env.REMINDER_CRON_SECRET)
      }
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
