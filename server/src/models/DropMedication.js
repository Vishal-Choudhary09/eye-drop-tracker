const mongoose = require('mongoose');
const { encryptText, decryptText } = require('../utils/crypto');

const COLORS = ['teal', 'sky', 'indigo', 'emerald', 'amber', 'rose'];

const dropMedicationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    // Encrypted at rest with AES-256-GCM
    name: {
      type: String,
      required: [true, 'Eye drop name is required'],
      trim: true
    },
    dailyTarget: {
      type: Number,
      required: [true, 'Daily target count is required'],
      min: [1, 'Daily target must be at least 1'],
      max: [24, 'Daily target cannot exceed 24'],
      validate: {
        validator: Number.isInteger,
        message: 'Daily target must be a whole number'
      }
    },
    // Encrypted at rest with AES-256-GCM (validated in routes)
    eyeSide: {
      type: String,
      default: 'both'
    },
    // Encrypted at rest with AES-256-GCM
    dosageNote: {
      type: String,
      default: '1 drop'
    },
    intervalHours: {
      type: Number,
      min: 0.5,
      max: 24,
      default: null
    },
    color: {
      type: String,
      enum: COLORS,
      default: 'teal'
    },
    // Encrypted at rest with AES-256-GCM
    notes: {
      type: String,
      default: ''
    },
    active: {
      type: Boolean,
      default: true,
      index: true
    },
    sortOrder: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: true
  }
);

dropMedicationSchema.index({ userId: 1, active: 1, sortOrder: 1, createdAt: 1 });

function encryptMedFields(doc) {
  doc.name = encryptText(doc.name);
  doc.eyeSide = encryptText(doc.eyeSide || 'both');
  doc.dosageNote = encryptText(doc.dosageNote || '1 drop');
  doc.notes = encryptText(doc.notes || '');
}

dropMedicationSchema.pre('save', function encryptBeforeSave(next) {
  try {
    encryptMedFields(this);
    next();
  } catch (err) {
    next(err);
  }
});

dropMedicationSchema.pre('insertMany', function encryptBeforeInsertMany(next, docs) {
  try {
    if (Array.isArray(docs)) {
      for (const doc of docs) {
        encryptMedFields(doc);
      }
    }
    next();
  } catch (err) {
    next(err);
  }
});

dropMedicationSchema.set('toJSON', {
  transform(_doc, ret) {
    ret.name = decryptText(ret.name);
    ret.eyeSide = decryptText(ret.eyeSide);
    ret.dosageNote = decryptText(ret.dosageNote);
    ret.notes = decryptText(ret.notes);
    return ret;
  }
});

module.exports = mongoose.model('DropMedication', dropMedicationSchema);
