const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const { resolveEncryptionKey, isEncrypted, encryptText } = require('./crypto');
const DropMedication = require('../models/DropMedication');
const DropEntry = require('../models/DropEntry');

(async () => {
  try {
    resolveEncryptionKey();
    await connectDB();

    let medsUpdated = 0;
    const meds = await DropMedication.find({}).lean();
    for (const med of meds) {
      const update = {};
      for (const field of ['name', 'dosageNote', 'notes', 'eyeSide']) {
        if (typeof med[field] === 'string' && med[field] !== '' && !isEncrypted(med[field])) {
          update[field] = encryptText(med[field]);
        }
      }
      if (Object.keys(update).length > 0) {
        await DropMedication.collection.updateOne({ _id: med._id }, { $set: update });
        medsUpdated += 1;
      }
    }

    let entriesUpdated = 0;
    const entries = await DropEntry.find({}).lean();
    for (const entry of entries) {
      const update = {};
      for (const field of ['eyeSide', 'note']) {
        if (typeof entry[field] === 'string' && entry[field] !== '' && !isEncrypted(entry[field])) {
          update[field] = encryptText(entry[field]);
        }
      }
      if (Object.keys(update).length > 0) {
        await DropEntry.collection.updateOne({ _id: entry._id }, { $set: update });
        entriesUpdated += 1;
      }
    }

    console.log(
      `[encrypt-existing] Done. Encrypted ${medsUpdated} medication(s) and ${entriesUpdated} entry record(s).`
    );
  } catch (err) {
    console.error('[encrypt-existing] Failed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
