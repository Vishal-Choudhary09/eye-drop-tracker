const express = require('express');
const mongoose = require('mongoose');
const DropMedication = require('../models/DropMedication');
const DropEntry = require('../models/DropEntry');

const router = express.Router();

const ALLOWED_COLORS = ['teal', 'sky', 'indigo', 'emerald', 'amber', 'rose'];
const ALLOWED_SIDES = ['both', 'left', 'right'];

function normalizeInterval(dailyTarget, intervalHours) {
  if (intervalHours !== undefined && intervalHours !== null && intervalHours !== '') {
    const parsed = Number(intervalHours);
    if (!Number.isNaN(parsed) && parsed >= 0.5 && parsed <= 24) {
      return Math.round(parsed * 2) / 2;
    }
  }
  const wakingHours = 16;
  const raw = wakingHours / Math.max(1, dailyTarget);
  return Math.max(0.5, Math.round(raw * 2) / 2);
}

router.get('/', async (req, res, next) => {
  try {
    const includeInactive = req.query.includeInactive === 'true';
    const filter = { userId: req.user._id };
    if (!includeInactive) filter.active = true;

    const medications = await DropMedication.find(filter).sort({
      sortOrder: 1,
      createdAt: 1
    });
    res.json(medications);
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { name, dailyTarget, eyeSide, dosageNote, intervalHours, color, notes } = req.body;
    const parsedTarget = Number(dailyTarget);

    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Eye drop name is required.' });
    }
    if (String(name).trim().length > 80) {
      return res.status(400).json({ error: 'Name must be 80 characters or less.' });
    }
    if (!Number.isInteger(parsedTarget) || parsedTarget < 1 || parsedTarget > 24) {
      return res.status(400).json({ error: 'Daily target must be a whole number between 1 and 24.' });
    }

    const lastMed = await DropMedication.findOne({ userId: req.user._id }).sort({ sortOrder: -1 });
    const nextOrder = lastMed ? lastMed.sortOrder + 1 : 0;

    const medication = await DropMedication.create({
      userId: req.user._id,
      name: String(name).trim(),
      dailyTarget: parsedTarget,
      eyeSide: ALLOWED_SIDES.includes(eyeSide) ? eyeSide : 'both',
      dosageNote: (dosageNote ? String(dosageNote).trim() : '1 drop').slice(0, 60),
      intervalHours: normalizeInterval(parsedTarget, intervalHours),
      color: ALLOWED_COLORS.includes(color) ? color : 'teal',
      notes: (notes ? String(notes).trim() : '').slice(0, 300),
      sortOrder: nextOrder,
      active: true
    });

    res.status(201).json(medication);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid medication id.' });
    }

    const med = await DropMedication.findOne({ _id: id, userId: req.user._id });
    if (!med) {
      return res.status(404).json({ error: 'Eye drop not found.' });
    }

    const { name, dailyTarget, eyeSide, dosageNote, intervalHours, color, notes, active, sortOrder } =
      req.body;

    if (name !== undefined) {
      const cleaned = String(name).trim();
      if (!cleaned) {
        return res.status(400).json({ error: 'Eye drop name cannot be empty.' });
      }
      if (cleaned.length > 80) {
        return res.status(400).json({ error: 'Name must be 80 characters or less.' });
      }
      med.name = cleaned;
    }

    if (dailyTarget !== undefined) {
      const parsedTarget = Number(dailyTarget);
      if (!Number.isInteger(parsedTarget) || parsedTarget < 1 || parsedTarget > 24) {
        return res.status(400).json({ error: 'Daily target must be a whole number between 1 and 24.' });
      }
      med.dailyTarget = parsedTarget;
    }

    if (eyeSide !== undefined && ALLOWED_SIDES.includes(eyeSide)) {
      med.eyeSide = eyeSide;
    }
    if (dosageNote !== undefined) {
      med.dosageNote = (String(dosageNote).trim() || '1 drop').slice(0, 60);
    }
    if (intervalHours !== undefined) {
      med.intervalHours = normalizeInterval(med.dailyTarget, intervalHours);
    } else if (dailyTarget !== undefined) {
      med.intervalHours = normalizeInterval(med.dailyTarget, null);
    }
    if (color !== undefined && ALLOWED_COLORS.includes(color)) {
      med.color = color;
    }
    if (notes !== undefined) {
      med.notes = String(notes).trim().slice(0, 300);
    }
    if (typeof active === 'boolean') {
      med.active = active;
    }
    if (typeof sortOrder === 'number' && Number.isFinite(sortOrder)) {
      med.sortOrder = sortOrder;
    }

    await med.save();
    res.json(med);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid medication id.' });
    }

    const hardDelete = req.query.permanent === 'true';
    const med = await DropMedication.findOne({ _id: id, userId: req.user._id });
    if (!med) {
      return res.status(404).json({ error: 'Eye drop not found.' });
    }

    if (hardDelete) {
      await DropEntry.deleteMany({ medicationId: id, userId: req.user._id });
      await DropMedication.deleteOne({ _id: id, userId: req.user._id });
      return res.json({ deleted: true, permanent: true, id });
    }

    med.active = false;
    await med.save();
    res.json({ deleted: true, permanent: false, id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
