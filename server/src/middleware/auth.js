const User = require('../models/User');
const { verifySessionToken } = require('../utils/crypto');

const SESSION_COOKIE_NAME = 'droptrack_session';

function extractToken(req) {
  const cookieToken = req.cookies && req.cookies[SESSION_COOKIE_NAME];
  if (cookieToken) return cookieToken;

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

function getCookieOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  const crossOrigin = Boolean(
    process.env.CORS_ORIGIN &&
      process.env.CORS_ORIGIN.split(',').some((o) => o.trim().startsWith('https://'))
  );

  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd && crossOrigin ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/'
  };
}

async function requireAuth(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }

    const payload = verifySessionToken(token);
    if (!payload || !payload.sub) {
      return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    }

    const user = await User.findById(payload.sub);
    if (!user || user.tokenVersion !== payload.ver) {
      return res.status(401).json({ error: 'Session revoked. Please sign in again.' });
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = {
  SESSION_COOKIE_NAME,
  extractToken,
  getCookieOptions,
  requireAuth
};
