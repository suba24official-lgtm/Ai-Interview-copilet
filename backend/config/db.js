const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log(`\x1b[32m✔ MongoDB Connected Successfully: ${conn.connection.host}/${conn.connection.name}\x1b[0m`);
    return conn;
  } catch (error) {
    console.error(`\x1b[31m✖ MongoDB Connection Error: ${error.message}\x1b[0m`);
    console.log('\x1b[33m💡 Ensure MongoDB is running locally on port 27017 or check MONGO_URI in .env\x1b[0m');
    process.exit(1);
  }
};

module.exports = connectDB;
