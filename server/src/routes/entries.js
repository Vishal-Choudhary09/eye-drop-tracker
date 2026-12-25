const express = require('express');
const mongoose = require('mongoose');
const DropEntry = require('../models/DropEntry');
const DropMedication = require('../models/DropMedication');
const { isValidDateKey, getTodayDateKeyUTC } = require('../utils/date');
const { decryptText } = require('../utils/crypto');

const router = express.Router();
const ALLOWED_SIDES = ['both', 'left', 'right'];

router.get('/', async (req, res, next) => {
  try {
    const dateKey = req.query.dateKey || getTodayDateKeyUTC();
    if (!isValidDateKey(dateKey)) {
      return res.status(400).json({ error: 'Invalid dateKey. Use YYYY-MM-DD.' });
    }

    const filter = { userId: req.user._id, dateKey };
    if (req.query.medicationId && mongoose.Types.ObjectId.isValid(req.query.medicationId)) {
      filter.medicationId = req.query.medicationId;
    }

    const entries = await DropEntry.find(filter)
      .populate('medicationId', 'name color dailyTarget eyeSide dosageNote')
      .sort({ takenAt: -1 });

    res.json(entries);
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { medicationId, dateKey, takenAt, eyeSide, note } = req.body;

    if (!medicationId || !mongoose.Types.ObjectId.isValid(medicationId)) {
      return res.status(400).json({ error: 'Valid medicationId is required.' });
    }

    const medication = await DropMedication.findOne({
      _id: medicationId,
      userId: req.user._id
    });
    if (!medication) {
      return res.status(404).json({ error: 'Eye drop not found.' });
    }

    const resolvedDateKey = dateKey || getTodayDateKeyUTC();
    if (!isValidDateKey(resolvedDateKey)) {
      return res.status(400).json({ error: 'Invalid dateKey. Use YYYY-MM-DD.' });
    }

    let resolvedTakenAt = new Date();
    if (takenAt) {
      const parsed = new Date(takenAt);
      if (Number.isNaN(parsed.getTime())) {
        return res.status(400).json({ error: 'Invalid takenAt timestamp.' });
      }
      resolvedTakenAt = parsed;
    }

    const defaultSide = decryptText(medication.eyeSide) || 'both';
    const entry = await DropEntry.create({
      userId: req.user._id,
      medicationId,
      dateKey: resolvedDateKey,
      takenAt: resolvedTakenAt,
      eyeSide: ALLOWED_SIDES.includes(eyeSide) ? eyeSide : defaultSide,
      note: (note ? String(note).trim() : '').slice(0, 200)
    });

    const dailyCount = await DropEntry.countDocuments({
      userId: req.user._id,
      medicationId,
      dateKey: resolvedDateKey
    });

    res.status(201).json({
      entry,
      dailyCount,
      dailyTarget: medication.dailyTarget,
      completed: dailyCount >= medication.dailyTarget
    });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid entry id.' });
    }

    const entry = await DropEntry.findOne({ _id: id, userId: req.user._id });
    if (!entry) {
      return res.status(404).json({ error: 'Drop entry not found.' });
    }

    const { takenAt, dateKey, eyeSide, note } = req.body;
    if (dateKey !== undefined) {
      if (!isValidDateKey(dateKey)) {
        return res.status(400).json({ error: 'Invalid dateKey. Use YYYY-MM-DD.' });
      }
      entry.dateKey = dateKey;
    }
    if (takenAt !== undefined) {
      const parsed = new Date(takenAt);
      if (Number.isNaN(parsed.getTime())) {
        return res.status(400).json({ error: 'Invalid takenAt timestamp.' });
      }
      entry.takenAt = parsed;
    }
    if (eyeSide !== undefined && ALLOWED_SIDES.includes(eyeSide)) {
      entry.eyeSide = eyeSide;
    }
    if (note !== undefined) {
      entry.note = String(note).trim().slice(0, 200);
    }

    await entry.save();
    res.json(entry);
  } catch (err) {
    next(err);
  }
});

router.delete('/medication/:medicationId/last', async (req, res, next) => {
  try {
    const { medicationId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(medicationId)) {
      return res.status(400).json({ error: 'Invalid medicationId.' });
    }

    const dateKey = req.query.dateKey || getTodayDateKeyUTC();
    if (!isValidDateKey(dateKey)) {
      return res.status(400).json({ error: 'Invalid dateKey. Use YYYY-MM-DD.' });
    }

    const lastEntry = await DropEntry.findOneAndDelete({
      userId: req.user._id,
      medicationId,
      dateKey
    }).sort({ takenAt: -1, createdAt: -1 });

    if (!lastEntry) {
      return res.status(404).json({ error: 'No drop entries to undo for this date.' });
    }

    const dailyCount = await DropEntry.countDocuments({
      userId: req.user._id,
      medicationId,
      dateKey
    });
    res.json({ deleted: lastEntry, dailyCount });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid entry id.' });
    }

    const deleted = await DropEntry.findOneAndDelete({ _id: id, userId: req.user._id });
    if (!deleted) {
      return res.status(404).json({ error: 'Drop entry not found.' });
    }

    res.json({ deleted: true, id, medicationId: deleted.medicationId, dateKey: deleted.dateKey });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
