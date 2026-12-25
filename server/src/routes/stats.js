const express = require('express');
const DropMedication = require('../models/DropMedication');
const DropEntry = require('../models/DropEntry');
const { isValidDateKey, getTodayDateKeyUTC, addDaysToDateKey, getDateRange } = require('../utils/date');
const { decryptMedication, decryptEntry } = require('../utils/crypto');

const router = express.Router();

async function computeStreak(userId, todayKey, totalTarget) {
  if (totalTarget <= 0) return 0;
  const lookbackDays = 60;
  const startKey = addDaysToDateKey(todayKey, -(lookbackDays - 1));

  const aggregated = await DropEntry.aggregate([
    { $match: { userId, dateKey: { $gte: startKey, $lte: todayKey } } },
    { $group: { _id: '$dateKey', count: { $sum: 1 } } }
  ]);

  const countByDate = new Map(aggregated.map((item) => [item._id, item.count]));
  let streak = 0;

  const todayDone = (countByDate.get(todayKey) || 0) >= totalTarget;
  let cursor = todayDone ? todayKey : addDaysToDateKey(todayKey, -1);

  for (let i = 0; i < lookbackDays; i += 1) {
    const cnt = countByDate.get(cursor) || 0;
    if (cnt >= totalTarget) {
      streak += 1;
      cursor = addDaysToDateKey(cursor, -1);
    } else {
      break;
    }
  }

  return streak;
}

router.get('/daily', async (req, res, next) => {
  try {
    const userId = req.user._id;
    const dateKey = req.query.dateKey || getTodayDateKeyUTC();
    if (!isValidDateKey(dateKey)) {
      return res.status(400).json({ error: 'Invalid dateKey. Use YYYY-MM-DD.' });
    }

    const [rawMeds, rawEntries] = await Promise.all([
      DropMedication.find({ userId, active: true }).sort({ sortOrder: 1, createdAt: 1 }).lean(),
      DropEntry.find({ userId, dateKey }).sort({ takenAt: -1 }).lean()
    ]);

    const medications = rawMeds.map(decryptMedication);
    const entries = rawEntries.map(decryptEntry);

    const entriesByMed = new Map();
    for (const entry of entries) {
      const key = String(entry.medicationId);
      if (!entriesByMed.has(key)) {
        entriesByMed.set(key, []);
      }
      entriesByMed.get(key).push(entry);
    }

    let totalTaken = 0;
    let totalTarget = 0;
    let completedMeds = 0;

    const items = medications.map((med) => {
      const medEntries = entriesByMed.get(String(med._id)) || [];
      const count = medEntries.length;
      const remaining = Math.max(0, med.dailyTarget - count);
      const percent = Math.min(100, Math.round((count / med.dailyTarget) * 100));
      const completed = count >= med.dailyTarget;
      const lastTakenAt = medEntries.length > 0 ? medEntries[0].takenAt : null;

      totalTaken += count;
      totalTarget += med.dailyTarget;
      if (completed) completedMeds += 1;

      return {
        ...med,
        count,
        remaining,
        percent,
        completed,
        overTarget: Math.max(0, count - med.dailyTarget),
        lastTakenAt,
        entries: medEntries
      };
    });

    const streak = await computeStreak(userId, dateKey, totalTarget);
    const overallPercent =
      totalTarget > 0 ? Math.min(100, Math.round((totalTaken / totalTarget) * 100)) : 0;

    const medMap = new Map(medications.map((m) => [String(m._id), m]));
    const timeline = entries.map((entry) => {
      const med = medMap.get(String(entry.medicationId));
      return {
        ...entry,
        medicationName: med ? med.name : 'Removed Drop',
        medicationColor: med ? med.color : 'teal',
        dailyTarget: med ? med.dailyTarget : null
      };
    });

    res.json({
      dateKey,
      summary: {
        totalTaken,
        totalTarget,
        remaining: Math.max(0, totalTarget - totalTaken),
        percent: overallPercent,
        completedMeds,
        totalMeds: medications.length,
        allCompleted: medications.length > 0 && completedMeds === medications.length,
        streak
      },
      medications: items,
      timeline
    });
  } catch (err) {
    next(err);
  }
});

router.get('/history', async (req, res, next) => {
  try {
    const userId = req.user._id;
    const endDate = req.query.endDate || getTodayDateKeyUTC();
    if (!isValidDateKey(endDate)) {
      return res.status(400).json({ error: 'Invalid endDate. Use YYYY-MM-DD.' });
    }

    const daysParam = Number(req.query.days || 14);
    const days = Math.min(90, Math.max(1, Number.isFinite(daysParam) ? Math.floor(daysParam) : 14));
    const dateKeys = getDateRange(endDate, days);
    const startDate = dateKeys[0];

    const [rawMeds, aggregated] = await Promise.all([
      DropMedication.find({ userId, active: true }).sort({ sortOrder: 1, createdAt: 1 }).lean(),
      DropEntry.aggregate([
        { $match: { userId, dateKey: { $gte: startDate, $lte: endDate } } },
        {
          $group: {
            _id: { dateKey: '$dateKey', medicationId: '$medicationId' },
            count: { $sum: 1 }
          }
        }
      ])
    ]);

    const medications = rawMeds.map(decryptMedication);
    const totalTarget = medications.reduce((sum, m) => sum + m.dailyTarget, 0);
    const lookup = new Map();
    for (const row of aggregated) {
      const d = row._id.dateKey;
      const m = String(row._id.medicationId);
      if (!lookup.has(d)) lookup.set(d, new Map());
      lookup.get(d).set(m, row.count);
    }

    const history = dateKeys.map((dateKey) => {
      const dayMap = lookup.get(dateKey) || new Map();
      let totalTaken = 0;
      const breakdown = medications.map((med) => {
        const count = dayMap.get(String(med._id)) || 0;
        totalTaken += count;
        return {
          medicationId: med._id,
          name: med.name,
          color: med.color,
          count,
          dailyTarget: med.dailyTarget,
          completed: count >= med.dailyTarget
        };
      });

      let extraCount = 0;
      for (const [mId, c] of dayMap.entries()) {
        if (!medications.some((m) => String(m._id) === mId)) {
          extraCount += c;
        }
      }
      totalTaken += extraCount;

      const percent =
        totalTarget > 0 ? Math.min(100, Math.round((totalTaken / totalTarget) * 100)) : 0;

      return {
        dateKey,
        totalTaken,
        totalTarget,
        percent,
        completed: totalTarget > 0 && totalTaken >= totalTarget,
        breakdown
      };
    });

    const activeDays = history.filter((d) => d.totalTaken > 0).length;
    const completedDays = history.filter((d) => d.completed).length;
    const totalDropsLogged = history.reduce((sum, d) => sum + d.totalTaken, 0);
    const avgAdherence =
      history.length > 0
        ? Math.round(history.reduce((sum, d) => sum + d.percent, 0) / history.length)
        : 0;

    res.json({
      days,
      startDate,
      endDate,
      medications: medications.map((m) => ({
        _id: m._id,
        name: m.name,
        color: m.color,
        dailyTarget: m.dailyTarget
      })),
      totals: {
        totalDropsLogged,
        activeDays,
        completedDays,
        avgAdherence
      },
      history
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
