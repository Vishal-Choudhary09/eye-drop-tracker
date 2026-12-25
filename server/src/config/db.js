const dns = require('dns');
const mongoose = require('mongoose');

async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error(
      'MONGODB_URI is not set. Add your MongoDB connection string to .env (or your host environment variables).'
    );
  }

  mongoose.set('strictQuery', true);

  mongoose.connection.on('connected', () => {
    console.log('[db] Connected to MongoDB');
  });

  mongoose.connection.on('error', (err) => {
    console.error('[db] MongoDB error:', err.message);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('[db] MongoDB disconnected');
  });

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10000
    });
  } catch (err) {
    // Some local/ISP DNS servers reject mongodb+srv SRV lookups on Windows; retry with public DNS
    const isSrvLookupError =
      uri.startsWith('mongodb+srv://') &&
      typeof err.message === 'string' &&
      err.message.includes('querySrv');

    if (!isSrvLookupError) throw err;

    console.warn('[db] SRV DNS lookup failed with system DNS, retrying with 8.8.8.8 / 1.1.1.1...');
    dns.setServers(['8.8.8.8', '1.1.1.1']);
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10000
    });
  }
}

function getDbState() {
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting'
  };
  return states[mongoose.connection.readyState] || 'unknown';
}

module.exports = { connectDB, getDbState };
