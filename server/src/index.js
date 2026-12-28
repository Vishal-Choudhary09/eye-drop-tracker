const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');

require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });

const { connectDB, getDbState } = require('./config/db');
const { resolveEncryptionKey, resolveSessionSecret } = require('./utils/crypto');
const { ensureSingleAdminUser } = require('./utils/adminSetup');
const { startReminderScheduler } = require('./utils/reminderSender');
const { mongoSanitizeMiddleware, apiLimiter, authLimiter } = require('./middleware/security');
const { requireAuth } = require('./middleware/auth');

const authRouter = require('./routes/auth');
const securityRouter = require('./routes/security');
const medicationsRouter = require('./routes/medications');
const entriesRouter = require('./routes/entries');
const statsRouter = require('./routes/stats');
const remindersRouter = require('./routes/reminders');

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const isProd = process.env.NODE_ENV === 'production';

// Trust reverse proxy (Render / Railway / Fly.io) for accurate IP & HTTPS secure cookies
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"]
      }
    },
    crossOriginEmbedderPolicy: false,
    hsts: isProd ? { maxAge: 31536000, includeSubDomains: true } : false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
  })
);

const allowedOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true
  })
);

app.use(cookieParser());
app.use(express.json({ limit: '256kb' }));
app.use(mongoSanitizeMiddleware);
app.use(morgan(isProd ? 'combined' : 'dev'));

// Public health check (does not expose secrets or health records)
app.get('/api/health', (req, res) => {
  const dbState = getDbState();
  const ok = dbState === 'connected';
  res.status(ok ? 200 : 503).json({
    status: ok ? 'ok' : 'degraded',
    database: dbState,
    encryption: 'AES-256-GCM',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString()
  });
});

// Rate-limited authentication routes
app.use('/api/auth', authLimiter, authRouter);

// Prevent caching of sensitive decrypted health data
app.use('/api', apiLimiter, (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

// All data routes require a valid signed session (reminders route handles its own auth + cron tick secret)
app.use('/api/security', requireAuth, securityRouter);
app.use('/api/medications', requireAuth, medicationsRouter);
app.use('/api/entries', requireAuth, entriesRouter);
app.use('/api/stats', requireAuth, statsRouter);
app.use('/api/reminders', remindersRouter);

// Serve built React app in production (or whenever client/dist exists)
const clientDistPath = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res.json({
      message: 'DropTrack Encrypted Eye Drop API is running.',
      health: '/api/health'
    });
  });
}

app.use('/api/*', (req, res) => {
  res.status(404).json({ error: `API endpoint not found: ${req.method} ${req.originalUrl}` });
});

app.use((err, _req, res, _next) => {
  console.error('[error]', err.message);
  if (err.name === 'ValidationError') {
    return res.status(400).json({ error: err.message });
  }
  if (err.name === 'CastError') {
    return res.status(400).json({ error: 'Invalid identifier format.' });
  }
  if (err.message && err.message.startsWith('Origin ')) {
    return res.status(403).json({ error: 'Cross-origin request blocked.' });
  }
  res.status(err.status || 500).json({
    error: isProd ? 'Internal server error' : err.message || 'Internal server error'
  });
});

async function start() {
  try {
    // Fail fast if encryption or session secrets are missing or too weak
    resolveEncryptionKey();
    resolveSessionSecret();

    await connectDB();
    await ensureSingleAdminUser();
    startReminderScheduler();
    const server = app.listen(PORT, () => {
      console.log(
        `[server] Encrypted server listening on http://localhost:${PORT} (${isProd ? 'production' : 'development'})`
      );
    });

    const shutdown = (signal) => {
      console.log(`[server] Received ${signal}, shutting down...`);
      server.close(() => {
        process.exit(0);
      });
    };
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    console.error('[server] Startup failed:', err.message);
    process.exit(1);
  }
}

start();
