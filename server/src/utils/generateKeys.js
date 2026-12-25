const crypto = require('crypto');

const encryptionKey = crypto.randomBytes(32).toString('hex');
const sessionSecret = crypto.randomBytes(48).toString('base64url');

console.log('\nAdd these two secrets to your .env (or Render / Railway env vars):\n');
console.log(`ENCRYPTION_KEY=${encryptionKey}`);
console.log(`SESSION_SECRET=${sessionSecret}`);
console.log('\nKeep ENCRYPTION_KEY safe and backed up — losing it means encrypted data cannot be decrypted.\n');
