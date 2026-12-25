const crypto = require('crypto');

const PREFIX = 'enc:v1:';
const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // 96-bit GCM nonce
const HEX_KEY_REGEX = /^[0-9a-fA-F]{64}$/;

let cachedKey = null;

function resolveEncryptionKey() {
  if (cachedKey) return cachedKey;

  const raw = process.env.ENCRYPTION_KEY;
  if (!raw) {
    throw new Error(
      'ENCRYPTION_KEY is not set. Run "npm run generate-keys" and add ENCRYPTION_KEY to your .env or host environment variables.'
    );
  }

  const trimmed = raw.trim();
  if (HEX_KEY_REGEX.test(trimmed)) {
    cachedKey = Buffer.from(trimmed, 'hex');
    return cachedKey;
  }

  if (trimmed.length < 32) {
    throw new Error(
      'ENCRYPTION_KEY is too short. Provide a 64-character hex key or a secret with at least 32 characters.'
    );
  }

  // Derive a 32-byte AES-256 key deterministically via HKDF-SHA256
  const derived = crypto.hkdfSync(
    'sha256',
    Buffer.from(trimmed, 'utf8'),
    Buffer.from('droptrack-field-enc-salt-v1', 'utf8'),
    Buffer.from('aes-256-gcm-v1', 'utf8'),
    32
  );
  cachedKey = Buffer.from(derived);
  return cachedKey;
}

function resetKeyCache() {
  cachedKey = null;
}

function isEncrypted(value) {
  return typeof value === 'string' && value.startsWith(PREFIX);
}

function encryptText(value) {
  if (value === null || value === undefined) return value;
  const str = String(value);
  if (str === '' || isEncrypted(str)) return str;

  const key = resolveEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(str, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${PREFIX}${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString(
    'base64'
  )}`;
}

function decryptText(value) {
  if (value === null || value === undefined) return value;
  if (typeof value !== 'string') return value;
  if (!isEncrypted(value)) {
    // Backward-compatible read for any legacy unencrypted record
    return value;
  }

  const payload = value.slice(PREFIX.length);
  const parts = payload.split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted field payload.');
  }

  const [ivB64, tagB64, dataB64] = parts;
  const iv = Buffer.from(ivB64, 'base64');
  const authTag = Buffer.from(tagB64, 'base64');
  const ciphertext = Buffer.from(dataB64, 'base64');

  const key = resolveEncryptionKey();
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

function decryptMedication(doc) {
  if (!doc) return doc;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  return {
    ...obj,
    name: decryptText(obj.name),
    dosageNote: decryptText(obj.dosageNote),
    notes: decryptText(obj.notes),
    eyeSide: decryptText(obj.eyeSide)
  };
}

function decryptEntry(doc) {
  if (!doc) return doc;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  return {
    ...obj,
    eyeSide: decryptText(obj.eyeSide),
    note: decryptText(obj.note)
  };
}

function getKeyFingerprint() {
  const key = resolveEncryptionKey();
  return crypto.createHash('sha256').update(key).digest('hex').slice(0, 12);
}

// Password hashing via scrypt (built-in, memory-hard, timing-safe)
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, originalHex] = storedHash.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

// Signed stateless session token (HMAC-SHA256)
function resolveSessionSecret() {
  const raw = process.env.SESSION_SECRET;
  if (!raw || raw.trim().length < 24) {
    throw new Error(
      'SESSION_SECRET is not set or too short (min 24 chars). Run "npm run generate-keys" to generate one.'
    );
  }
  return raw.trim();
}

function signSessionToken(payload, ttlMs = 7 * 24 * 60 * 60 * 1000) {
  const secret = resolveSessionSecret();
  const body = {
    ...payload,
    iat: Date.now(),
    exp: Date.now() + ttlMs
  };
  const encoded = Buffer.from(JSON.stringify(body), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encoded, sig] = parts;
  const secret = resolveSessionSecret();
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload.exp || payload.exp < Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

module.exports = {
  PREFIX,
  resolveEncryptionKey,
  resetKeyCache,
  isEncrypted,
  encryptText,
  decryptText,
  decryptMedication,
  decryptEntry,
  getKeyFingerprint,
  hashPassword,
  verifyPassword,
  resolveSessionSecret,
  signSessionToken,
  verifySessionToken
};
