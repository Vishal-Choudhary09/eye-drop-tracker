const mongoose = require('mongoose');
const { encryptText, decryptText } = require('../utils/crypto');

const CHANNELS = ['ntfy', 'telegram', 'whatsapp', 'textbelt', 'browser'];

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
    // Encrypted at rest with AES-256-GCM (Telegram bot token / CallMeBot API key / TextBelt key)
    apiKey: {
      type: String,
      default: ''
    },
    // Encrypted at rest with AES-256-GCM (ntfy secret topic / Telegram chat ID)
    target: {
      type: String,
      default: ''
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
    target: decryptText(obj.target || '')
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
