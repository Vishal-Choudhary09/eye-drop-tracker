const express = require('express');
const User = require('../models/User');
const {
  hashPassword,
  verifyPassword,
  signSessionToken,
  verifySessionToken,
  getKeyFingerprint
} = require('../utils/crypto');
const {
  SESSION_COOKIE_NAME,
  extractToken,
  getCookieOptions,
  requireAuth
} = require('../middleware/auth');

const router = express.Router();

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;

function resolveCookieOpts(req) {
  const opts = getCookieOptions();
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  opts.secure = isHttps;
  if (!isHttps && opts.sameSite === 'none') {
    opts.sameSite = 'lax';
  }
  return opts;
}

router.get('/status', async (req, res, next) => {
  try {
    let currentUser = null;

    const token = extractToken(req);
    if (token) {
      const payload = verifySessionToken(token);
      if (payload && payload.sub) {
        const user = await User.findById(payload.sub);
        if (user && user.tokenVersion === payload.ver) {
          currentUser = user.toSafeJSON();
        }
      }
    }

    res.json({
      authenticated: Boolean(currentUser),
      user: currentUser,
      registrationOpen: false,
      encryption: {
        enabled: true,
        algorithm: 'AES-256-GCM',
        keyFingerprint: getKeyFingerprint()
      }
    });
  } catch (err) {
    next(err);
  }
});

// Public registration is permanently disabled (single-account login only)
router.post('/register', (_req, res) => {
  return res.status(403).json({
    error: 'Account creation is disabled. Please sign in with the configured ID and password.'
  });
});

router.post('/login', async (req, res, next) => {
  try {
    const rawUsername = String(req.body.username || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!rawUsername || !password) {
      return res.status(400).json({ error: 'ID / Username and password are required.' });
    }

    const user = await User.findOne({ username: rawUsername });
    if (!user) {
      return res.status(401).json({ error: 'Invalid ID or password.' });
    }

    if (user.isLocked()) {
      const waitMin = Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000);
      return res.status(423).json({
        error: `Too many wrong attempts. Locked for ${waitMin} minute(s).`
      });
    }

    const valid = verifyPassword(password, user.passwordHash);
    if (!valid) {
      user.failedLoginAttempts += 1;
      if (user.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
        user.lockUntil = new Date(Date.now() + LOCK_DURATION_MS);
        user.failedLoginAttempts = 0;
      }
      await user.save();
      return res.status(401).json({ error: 'Invalid ID or password.' });
    }

    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    user.lastLoginAt = new Date();
    await user.save();

    const token = signSessionToken({ sub: String(user._id), ver: user.tokenVersion });
    res.cookie(SESSION_COOKIE_NAME, token, resolveCookieOpts(req));

    res.json({
      user: user.toSafeJSON(),
      encryption: {
        enabled: true,
        algorithm: 'AES-256-GCM',
        keyFingerprint: getKeyFingerprint()
      }
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', async (req, res, next) => {
  try {
    const logoutAll = req.query.all === 'true';
    if (logoutAll) {
      const token = extractToken(req);
      const payload = token ? verifySessionToken(token) : null;
      if (payload && payload.sub) {
        await User.findByIdAndUpdate(payload.sub, { $inc: { tokenVersion: 1 } });
      }
    }

    res.clearCookie(SESSION_COOKIE_NAME, {
      ...resolveCookieOpts(req),
      maxAge: undefined
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/change-password', requireAuth, async (req, res, next) => {
  try {
    const currentPassword = String(req.body.currentPassword || '');
    const newPassword = String(req.body.newPassword || '');

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Both current and new passwords are required.' });
    }
    if (newPassword.length < 4 || newPassword.length > 128) {
      return res.status(400).json({ error: 'New password must be between 4 and 128 characters.' });
    }
    if (!verifyPassword(currentPassword, req.user.passwordHash)) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    req.user.passwordHash = hashPassword(newPassword);
    req.user.tokenVersion += 1;
    await req.user.save();

    const token = signSessionToken({
      sub: String(req.user._id),
      ver: req.user.tokenVersion
    });
    res.cookie(SESSION_COOKIE_NAME, token, resolveCookieOpts(req));

    res.json({ ok: true, message: 'Password updated and other sessions signed out.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
