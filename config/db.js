const mongoose = require('mongoose');
async function connectDatabase() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required. Copy .env.example to .env and configure MongoDB Atlas.');
  let uri;
  try {
    uri = new URL(process.env.MONGODB_URI);
  } catch {
    throw new Error('MONGODB_URI is not a valid MongoDB connection URI.');
  }
  if (!['mongodb:', 'mongodb+srv:'].includes(uri.protocol)) {
    throw new Error('MONGODB_URI must use mongodb:// or mongodb+srv://.');
  }
  const databaseName = decodeURIComponent(uri.pathname.replace(/^\/+/, ''));
  if (!databaseName) {
    throw new Error('MONGODB_URI must name a database after the hostname (for example, .mongodb.net/fraud_alert_system). Refusing to fall back to MongoDB default database "test".');
  }
  await mongoose.connect(process.env.MONGODB_URI, { dbName: databaseName, serverSelectionTimeoutMS: 10000 });
  console.log(`MongoDB connected to database: ${mongoose.connection.db.databaseName}`);
}
module.exports = connectDatabase;
