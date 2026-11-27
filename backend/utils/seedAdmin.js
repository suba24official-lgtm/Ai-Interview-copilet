const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');
const User = require('../models/User');

dotenv.config({ path: path.join(__dirname, '../../.env') });

const seedInitialAdmin = async () => {
  try {
    // Only connect if not already connected (when called from server.js after connectDB())
    if (mongoose.connection.readyState === 0) {
      const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/ai_interview_copilot';
      await mongoose.connect(mongoUri);
    }

    const adminEmail = process.env.ADMIN_EMAIL || 'admin@ai-copilot.io';
    const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@Pass2026!';
    const adminName = process.env.ADMIN_NAME || 'Platform Administrator';

    const existingAdmin = await User.findOne({ email: adminEmail });

    if (existingAdmin) {
      console.log(`\x1b[33m\u2139 Admin account already exists for ${adminEmail}\x1b[0m`);
      return existingAdmin;
    }

    const admin = await User.create({
      name: adminName,
      email: adminEmail,
      password: adminPassword,
      role: 'admin',
      isVerified: true,
      isApproved: true,
    });

    console.log('\n\x1b[32m\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\x1b[0m');
    console.log('\x1b[32m \u2714 FIRST ADMIN ACCOUNT INITIALIZED SECURELY\x1b[0m');
    console.log(`\x1b[37m Email    :\x1b[0m ${adminEmail}`);
    console.log(`\x1b[37m Password :\x1b[0m ${adminPassword}`);
    console.log(`\x1b[37m Role     :\x1b[0m admin`);
    console.log('\x1b[32m\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\u2550\n\x1b[0m');

    return admin;
  } catch (err) {
    console.error('Error seeding admin user:', err.message);
  }
};

if (require.main === module) {
  seedInitialAdmin().then(() => {
    mongoose.connection.close();
    process.exit(0);
  });
}

module.exports = seedInitialAdmin;
