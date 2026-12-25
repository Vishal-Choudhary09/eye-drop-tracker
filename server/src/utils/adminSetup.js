const User = require('../models/User');
const { hashPassword } = require('./crypto');
const { seedStarterDropsForUser } = require('./seed');

async function ensureSingleAdminUser() {
  const username = String(process.env.ADMIN_USERNAME || 'abcd').trim().toLowerCase();
  const password = String(process.env.ADMIN_PASSWORD || '1234');
  const displayName = String(process.env.ADMIN_DISPLAY_NAME || username).trim().slice(0, 60);
  const resetFromEnv = process.env.RESET_ADMIN_FROM_ENV === 'true';

  if (!username || !password) {
    throw new Error('ADMIN_USERNAME and ADMIN_PASSWORD must not be empty.');
  }

  let user = await User.findOne({ username });

  if (!user) {
    const existingCount = await User.countDocuments();
    if (existingCount === 0) {
      user = await User.create({
        username,
        displayName,
        passwordHash: hashPassword(password)
      });
      console.log(`[auth] Created single admin account "${username}" (password hashed with scrypt)`);
    } else if (resetFromEnv) {
      // Remove any old user only when explicitly resetting from env
      user = await User.findOne({});
      user.username = username;
      user.displayName = displayName;
      user.passwordHash = hashPassword(password);
      user.tokenVersion += 1;
      user.failedLoginAttempts = 0;
      user.lockUntil = null;
      await user.save();
      console.log(`[auth] Reset single admin account to "${username}" from environment variables`);
    } else {
      user = await User.findOne({});
    }
  } else if (resetFromEnv) {
    user.passwordHash = hashPassword(password);
    user.tokenVersion += 1;
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();
    console.log(`[auth] Reset password for "${username}" from environment variables`);
  }

  if (process.env.AUTO_SEED !== 'false' && user) {
    await seedStarterDropsForUser(user._id);
  }

  return user;
}

module.exports = { ensureSingleAdminUser };
