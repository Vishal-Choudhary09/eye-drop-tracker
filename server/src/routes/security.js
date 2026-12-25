const express = require('express');
const DropMedication = require('../models/DropMedication');
const DropEntry = require('../models/DropEntry');
const {
  isEncrypted,
  decryptMedication,
  decryptEntry,
  getKeyFingerprint
} = require('../utils/crypto');

const router = express.Router();

router.get('/status', async (req, res, next) => {
  try {
    const userId = req.user._id;
    const [rawMeds, rawEntries] = await Promise.all([
      DropMedication.find({ userId }).lean(),
      DropEntry.find({ userId }).lean()
    ]);

    const encryptedMeds = rawMeds.filter(
      (m) => isEncrypted(m.name) && isEncrypted(m.eyeSide)
    ).length;

    const encryptedEntries = rawEntries.filter(
      (e) => isEncrypted(e.eyeSide) && (e.note === '' || isEncrypted(e.note))
    ).length;

    res.json({
      encryption: {
        enabled: true,
        algorithm: 'AES-256-GCM',
        keyFingerprint: getKeyFingerprint(),
        encryptedFields: {
          medications: ['name', 'eyeSide', 'dosageNote', 'notes'],
          entries: ['eyeSide', 'note']
        }
      },
      records: {
        medicationsTotal: rawMeds.length,
        medicationsEncrypted: encryptedMeds,
        entriesTotal: rawEntries.length,
        entriesEncrypted: encryptedEntries
      },
      passwordProtection: 'scrypt salted hash',
      sessionProtection: 'HMAC-SHA256 HttpOnly signed cookie',
      bruteForceProtection: 'Rate limiting + 5-attempt lockout',
      user: req.user.toSafeJSON()
    });
  } catch (err) {
    next(err);
  }
});

router.get('/export', async (req, res, next) => {
  try {
    const userId = req.user._id;
    const keepEncrypted = req.query.encrypted === 'true';

    const [rawMeds, rawEntries] = await Promise.all([
      DropMedication.find({ userId }).sort({ sortOrder: 1, createdAt: 1 }).lean(),
      DropEntry.find({ userId }).sort({ takenAt: -1 }).lean()
    ]);

    const medications = keepEncrypted ? rawMeds : rawMeds.map(decryptMedication);
    const entries = keepEncrypted ? rawEntries : rawEntries.map(decryptEntry);

    const payload = {
      exportedAt: new Date().toISOString(),
      format: keepEncrypted ? 'droptrack-encrypted-v1' : 'droptrack-decrypted-v1',
      algorithm: keepEncrypted ? 'AES-256-GCM' : 'plaintext-export',
      keyFingerprint: getKeyFingerprint(),
      medications,
      entries
    };

    const filename = keepEncrypted
      ? 'droptrack-encrypted-backup.json'
      : 'droptrack-backup.json';

    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.json(payload);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
