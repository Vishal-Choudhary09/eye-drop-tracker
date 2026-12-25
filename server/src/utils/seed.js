const DropMedication = require('../models/DropMedication');

const DEFAULT_MEDICATIONS = [
  {
    name: 'Lubricating Eye Drops',
    dailyTarget: 8,
    eyeSide: 'both',
    dosageNote: '1 drop each eye',
    intervalHours: 2,
    color: 'teal',
    notes: 'Starter preset (8x/day). Rename or edit to match your prescription.',
    sortOrder: 0
  },
  {
    name: 'Antibiotic Eye Drops',
    dailyTarget: 4,
    eyeSide: 'both',
    dosageNote: '1 drop each eye',
    intervalHours: 4,
    color: 'sky',
    notes: 'Starter preset (4x/day). Rename or edit to match your prescription.',
    sortOrder: 1
  },
  {
    name: 'Anti-Inflammatory Drops',
    dailyTarget: 3,
    eyeSide: 'both',
    dosageNote: '1 drop each eye',
    intervalHours: 5,
    color: 'indigo',
    notes: 'Starter preset (3x/day). Rename or edit to match your prescription.',
    sortOrder: 2
  }
];

async function seedStarterDropsForUser(userId) {
  const existingCount = await DropMedication.countDocuments({ userId });
  if (existingCount > 0) return { seeded: false, count: existingCount };

  const docs = DEFAULT_MEDICATIONS.map((m) => ({
    ...m,
    userId
  }));
  await DropMedication.insertMany(docs);
  return { seeded: true, count: docs.length };
}

module.exports = { seedStarterDropsForUser, DEFAULT_MEDICATIONS };
