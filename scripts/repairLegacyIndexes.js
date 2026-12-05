require('dotenv').config();
const mongoose = require('mongoose');
const connect = require('../config/db');

const legacyUniqueIndexes = {
  username_1: { username: 1 },
  referralCode_1: { referralCode: 1 }
};

(async () => {
  try {
    const targetDatabase = process.argv[2];
    if (targetDatabase) {
      if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required.');
      const uri = new URL(process.env.MONGODB_URI);
      const options = { dbName: targetDatabase, serverSelectionTimeoutMS: 10000 };
      if (uri.hostname.endsWith('.mongodb.net')) options.authSource = process.env.MONGODB_AUTH_SOURCE || 'admin';
      await mongoose.connect(process.env.MONGODB_URI, options);
    } else {
      await connect();
    }

    const db = mongoose.connection.db;
    const databaseName = db.databaseName;
    const exists = await db.listCollections({ name: 'users' }, { nameOnly: true }).hasNext();
    if (!exists) {
      console.log(`No users collection in ${databaseName}; nothing to repair.`);
      return;
    }

    const collection = db.collection('users');
    const indexes = await collection.indexes();
    let repaired = 0;
    for (const [name, expectedKey] of Object.entries(legacyUniqueIndexes)) {
      const index = indexes.find(item => item.name === name);
      if (!index) continue;
      const exactKey = Object.keys(index.key).length === 1 && index.key[Object.keys(expectedKey)[0]] === 1;
      if (!index.unique || !exactKey) {
        throw new Error(`${name} has an unexpected definition; refusing to drop it.`);
      }
      await collection.dropIndex(name);
      console.log(`Removed obsolete ${name} index from ${databaseName}.users; user documents were preserved.`);
      repaired++;
    }
    if (!repaired) console.log(`No known obsolete unique indexes found in ${databaseName}.users.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
