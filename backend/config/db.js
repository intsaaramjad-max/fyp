const mongoose = require('mongoose');

const DATABASE_NAME = 'roadrescue_db';

const connectDB = async () => {
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    throw new Error('MONGODB_URI must be configured before starting the backend.');
  }

  try {
    await mongoose.connect(mongoUri, { dbName: DATABASE_NAME });
    console.log('MongoDB connection established.');
  } catch (error) {
    console.error('MongoDB connection failed:', error.name || 'UnknownError', error.code || 'unknown');
    throw new Error('Unable to connect to the configured MongoDB database.');
  }
};

module.exports = connectDB;
