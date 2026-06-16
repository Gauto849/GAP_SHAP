// src/db.js Example Standard Skeleton
const mongoose = require('mongoose');

const connectDb = async () => {
  try {
    console.log(process.env.MONGO_DB_URL)
    const conn = await mongoose.connect(`${process.env.MONGO_DB_URL}`);
    console.log(`🟢 MongoDB Core Attached: ${conn.connection.host}`);
  } catch (error) {
    console.error(`🔴 MongoDB Connection Error: ${error.message}`);
    process.exit(1); // Force server to kill itself if the DB link fails
  }
};

module.exports = connectDb;
