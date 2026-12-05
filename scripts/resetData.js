require('dotenv').config();
const mongoose = require('mongoose');
const { User } = require('../models');
const { ensureRules } = require('../services/fraudDetection');

async function reset() {
  const confirmedDatabase = process.argv[2];
  if (!confirmedDatabase) {
    throw new Error('Refusing to reset without confirmation. Run: npm run reset:data -- <exact-database-name>');
  }

  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required.');
  const uri = new URL(process.env.MONGODB_URI);
  const connectionOptions = { dbName: confirmedDatabase, serverSelectionTimeoutMS: 10000 };
  if (uri.hostname.endsWith('.mongodb.net')) {
    connectionOptions.authSource = process.env.MONGODB_AUTH_SOURCE || 'admin';
  }
  await mongoose.connect(process.env.MONGODB_URI, connectionOptions);
  const db = mongoose.connection.db;
  if (db.databaseName !== confirmedDatabase) {
    throw new Error(`Database mismatch: connected to "${db.databaseName}", but confirmation was "${confirmedDatabase}". No data was deleted.`);
  }
  if (['admin', 'local', 'config'].includes(db.databaseName)) {
    throw new Error(`Refusing to reset protected database "${db.databaseName}".`);
  }

  const staff = await User.find({ role: { $in: ['admin', 'investigator'] } }).select('_id email role').lean();
  if (staff.length === 0) {
    throw new Error(`No admin or investigator accounts exist in "${db.databaseName}". No data was deleted.`);
  }
  const collections = await db.listCollections({}, { nameOnly: true }).toArray();
  const users = db.collection('users');
  const indexes = await users.indexes().catch(() => []);
  const legacyUsernameIndex = indexes.find(index => index.name === 'username_1');
  if (legacyUsernameIndex && (legacyUsernameIndex.key?.username !== 1 || Object.keys(legacyUsernameIndex.key).length !== 1)) {
    throw new Error('username_1 exists with an unexpected definition. No data was deleted.');
  }

  for (const { name } of collections) {
    if (name === 'users') {
      await db.collection(name).deleteMany({ role: { $nin: ['admin', 'investigator'] } });
    } else {
      await db.collection(name).deleteMany({});
    }
  }

  if (legacyUsernameIndex) {
    await users.dropIndex('username_1');
  }

  await ensureRules();
  console.log(`Reset complete for database: ${db.databaseName}`);
  console.log(`Preserved ${staff.length} staff account(s); removed customer users and all other collection data.`);
  console.log('Default fraud detection rules were restored.');
}

reset().catch(error => {
  if (error.code === 18 || /bad auth|authentication failed/i.test(error.message)) {
    console.error('Atlas rejected the database credentials. Verify the Atlas database user and password, and URL-encode any reserved password characters in MONGODB_URI. No data was deleted.');
  } else {
    console.error(error.message);
  }
  process.exitCode = 1;
}).finally(async () => {
  await mongoose.disconnect();
});
