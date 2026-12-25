const mongoose = require('mongoose');

const appMetaSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'default'
    },
    seeded: {
      type: Boolean,
      default: false
    },
    dayStartHour: {
      type: Number,
      min: 0,
      max: 23,
      default: 7
    },
    dayEndHour: {
      type: Number,
      min: 0,
      max: 23,
      default: 23
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model('AppMeta', appMetaSchema);
