const mongoose = require('mongoose');
const { encryptText, decryptText } = require('../utils/crypto');

const CHANNELS = ['email', 'ntfy', 'telegram', 'whatsapp', 'textbelt', 'browser'];

const reminderSettingsSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true
    },
    enabled: {
      type: Boolean,
      default: false
    },
    channel: {
      type: String,
      enum: CHANNELS,
      default: 'ntfy'
    },
    // Encrypted at rest with AES-256-GCM
    phone: {
      type: String,
      default: ''
    },
    // Encrypted at rest with AES-256-GCM (Telegram bot token / CallMeBot API key / TextBelt key / SMTP App Password)
    apiKey: {
      type: String,
      default: ''
    },
    // Encrypted at rest with AES-256-GCM (ntfy secret topic / authorized Telegram chat ID / recipient email)
    target: {
      type: String,
      default: ''
    },
    // Encrypted at rest with AES-256-GCM (SMTP sender email; defaults to recipient email for Gmail)
    emailFrom: {
      type: String,
      default: ''
    },
    emailHost: {
      type: String,
      default: 'smtp.gmail.com'
    },
    emailPort: {
      type: Number,
      min: 1,
      max: 65535,
      default: 465
    },
    // Encrypted at rest with AES-256-GCM (Telegram webhook X-Telegram-Bot-Api-Secret-Token)
    botWebhookSecret: {
      type: String,
      default: ''
    },
    botConnected: {
      type: Boolean,
      default: false
    },
    botUsername: {
      type: String,
      default: ''
    },
    botLastCommandAt: {
      type: Date,
      default: null
    },
    botBlockedAttempts: {
      type: Number,
      default: 0
    },
    // Hide medicine names in outgoing alerts (shows "Drop #1", "Drop #2" for lock-screen privacy)
    maskNamesInAlerts: {
      type: Boolean,
      default: false
    },
    // Offset east of UTC in minutes (India IST = +330)
    timezoneOffsetMinutes: {
      type: Number,
      min: -720,
      max: 840,
      default: 330
    },
    dayStartHour: {
      type: Number,
      min: 0,
      max: 23,
      default: 7
    },
    dayEndHour: {
      type: Number,
      min: 1,
      max: 24,
      default: 22
    },
    cooldownMinutes: {
      type: Number,
      min: 15,
      max: 360,
      default: 60
    },
    // Maps medicationId -> ISO string of last sent reminder
    lastNotifiedByMed: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    lastSentAt: {
      type: Date,
      default: null
    },
    lastStatus: {
      type: String,
      enum: ['idle', 'sent', 'error'],
      default: 'idle'
    },
    lastError: {
      type: String,
      default: ''
    }
  },
  {
    timestamps: true
  }
);

reminderSettingsSchema.pre('save', function encryptReminderSecrets(next) {
  try {
    this.phone = encryptText(this.phone || '');
    this.apiKey = encryptText(this.apiKey || '');
    this.target = encryptText(this.target || '');
    this.emailFrom = encryptText(this.emailFrom || '');
    this.botWebhookSecret = encryptText(this.botWebhookSecret || '');
    next();
  } catch (err) {
    next(err);
  }
});

function decryptReminderSettings(doc) {
  if (!doc) return doc;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  return {
    ...obj,
    phone: decryptText(obj.phone || ''),
    apiKey: decryptText(obj.apiKey || ''),
    target: decryptText(obj.target || ''),
    emailFrom: decryptText(obj.emailFrom || ''),
    botWebhookSecret: decryptText(obj.botWebhookSecret || '')
  };
}

function maskSecret(val) {
  if (!val) return '';
  if (val.length <= 4) return '••••';
  return `••••${val.slice(-4)}`;
}

function toSafeReminderResponse(doc) {
  const dec = decryptReminderSettings(doc);
  return {
    enabled: Boolean(dec.enabled),
    channel: dec.channel,
    hasPhone: Boolean(dec.phone),
    phoneMasked: maskSecret(dec.phone),
    hasApiKey: Boolean(dec.apiKey),
    apiKeyMasked: maskSecret(dec.apiKey),
    target: dec.target || '',
    emailFrom: dec.emailFrom || '',
    emailHost: dec.emailHost || 'smtp.gmail.com',
    emailPort: dec.emailPort || 465,
    botConnected: Boolean(dec.botConnected),
    botUsername: dec.botUsername || '',
    botLastCommandAt: dec.botLastCommandAt || null,
    botBlockedAttempts: dec.botBlockedAttempts || 0,
    maskNamesInAlerts: Boolean(dec.maskNamesInAlerts),
    timezoneOffsetMinutes: dec.timezoneOffsetMinutes,
    dayStartHour: dec.dayStartHour,
    dayEndHour: dec.dayEndHour,
    cooldownMinutes: dec.cooldownMinutes,
    lastSentAt: dec.lastSentAt,
    lastStatus: dec.lastStatus,
    lastError: dec.lastError || ''
  };
}

module.exports = {
  CHANNELS,
  ReminderSettings: mongoose.model('ReminderSettings', reminderSettingsSchema),
  decryptReminderSettings,
  toSafeReminderResponse
};
