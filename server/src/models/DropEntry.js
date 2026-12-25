const mongoose = require('mongoose');
const { encryptText, decryptText } = require('../utils/crypto');

const dropEntrySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    medicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DropMedication',
      required: [true, 'medicationId is required'],
      index: true
    },
    dateKey: {
      type: String,
      required: [true, 'dateKey (YYYY-MM-DD) is required'],
      match: [/^\d{4}-\d{2}-\d{2}$/, 'dateKey must be YYYY-MM-DD'],
      index: true
    },
    takenAt: {
      type: Date,
      required: true,
      default: Date.now,
      index: true
    },
    // Encrypted at rest with AES-256-GCM (validated in routes)
    eyeSide: {
      type: String,
      default: 'both'
    },
    // Encrypted at rest with AES-256-GCM
    note: {
      type: String,
      default: ''
    }
  },
  {
    timestamps: true
  }
);

dropEntrySchema.index({ userId: 1, dateKey: 1, medicationId: 1, takenAt: -1 });
dropEntrySchema.index({ userId: 1, dateKey: -1, takenAt: -1 });

dropEntrySchema.pre('save', function encryptBeforeSave(next) {
  try {
    this.eyeSide = encryptText(this.eyeSide || 'both');
    this.note = encryptText(this.note || '');
    next();
  } catch (err) {
    next(err);
  }
});

dropEntrySchema.set('toJSON', {
  transform(_doc, ret) {
    ret.eyeSide = decryptText(ret.eyeSide);
    ret.note = decryptText(ret.note);
    return ret;
  }
});

module.exports = mongoose.model('DropEntry', dropEntrySchema);
