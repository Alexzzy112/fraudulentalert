require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { User } = require('../models');

(async () => {
  try {
    const databaseName = process.argv[2];
    if (!databaseName) throw new Error('Specify the exact database name. Example: npm run reset:admin -- test');
    const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.SEED_ADMIN_PASSWORD;
    if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required.');
    if (!email || !password || password.length < 12 || password.includes('change-this-before-seeding')) {
      throw new Error('Set SEED_ADMIN_EMAIL and a private SEED_ADMIN_PASSWORD of at least 12 characters in .env.');
    }

    const uri = new URL(process.env.MONGODB_URI);
    const options = { dbName: databaseName, serverSelectionTimeoutMS: 10000 };
    if (uri.hostname.endsWith('.mongodb.net')) options.authSource = process.env.MONGODB_AUTH_SOURCE || 'admin';
    await mongoose.connect(process.env.MONGODB_URI, options);

    let admin = await User.findOne({ email }).select('+passwordHash');
    if (admin && admin.role !== 'admin') throw new Error(`${email} already exists with role ${admin.role}; no changes were made.`);
    const passwordHash = await bcrypt.hash(password, 12);
    if (!admin) {
      admin = await User.create({
        fullName: process.env.SEED_ADMIN_NAME || 'System Administrator',
        email,
        passwordHash,
        role: 'admin'
      });
      console.log(`Created admin ${email} in ${mongoose.connection.db.databaseName}. Use SEED_ADMIN_PASSWORD from .env to log in.`);
    } else {
      admin.passwordHash = passwordHash;
      await admin.save();
      console.log(`Admin password reset for ${email} in ${mongoose.connection.db.databaseName}. Use SEED_ADMIN_PASSWORD from .env to log in.`);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
