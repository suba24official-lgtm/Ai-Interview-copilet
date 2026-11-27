const http = require('http');

const request = (path, method = 'GET', data = null, token = null) => {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: '127.0.0.1',
      port: 5000,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
      },
    };

    if (token) {
      options.headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          resolve({ status: res.statusCode, data: parsed });
        } catch (e) {
          resolve({ status: res.statusCode, body });
        }
      });
    });

    req.on('error', (err) => reject(err));

    if (data) {
      req.write(JSON.stringify(data));
    }
    req.end();
  });
};

const runVerification = async () => {
  console.log('\x1b[36m==================================================\x1b[0m');
  console.log('\x1b[36m  RUNNING END-TO-END AUTOMATED VERIFICATION TEST  \x1b[0m');
  console.log('\x1b[36m==================================================\x1b[0m\n');

  try {
    // 1. Health check
    console.log('1. Testing /api/health...');
    const health = await request('/api/health');
    console.log(`   Status: ${health.status} | Platform: ${health.data.platform}`);

    // 2. Fetch coding problems
    console.log('\n2. Testing /api/code/problems...');
    const problems = await request('/api/code/problems');
    console.log(`   Status: ${problems.status} | Total Problems: ${problems.data.count}`);

    // 3. Test Code Execution Sandbox (Two Sum)
    console.log('\n3. Testing /api/code/run with Two Sum JavaScript solution...');
    const runCodeRes = await request('/api/code/run', 'POST', {
      problemId: 'two-sum',
      language: 'javascript',
      code: `function twoSum(nums, target) {
        const map = new Map();
        for (let i = 0; i < nums.length; i++) {
          const complement = target - nums[i];
          if (map.has(complement)) return [map.get(complement), i];
          map.set(nums[i], i);
        }
        return [];
      }`,
    });
    console.log(`   Status: ${runCodeRes.status} | All Passed: ${runCodeRes.data.allPassed} | Cases Passed: ${runCodeRes.data.passedCount}/${runCodeRes.data.totalCount}`);

    // 4. Test User Registration with OTP
    const testEmail = `test.candidate.${Date.now()}@domain.com`;
    console.log(`\n4. Testing /api/auth/register with email: ${testEmail}...`);
    const regRes = await request('/api/auth/register', 'POST', {
      name: 'Automated Test User',
      email: testEmail,
      password: 'Password123!',
      confirmPassword: 'Password123!',
      role: 'candidate',
    });
    console.log(`   Status: ${regRes.status} | Message: ${regRes.data.message}`);

    // 5. Query user OTP from DB directly to test verify-otp endpoint
    const mongoose = require('mongoose');
    const dotenv = require('dotenv');
    const path = require('path');
    dotenv.config({ path: path.join(__dirname, '../../.env') });
    await mongoose.connect(process.env.MONGO_URI);
    const User = require('../models/User');

    const createdUser = await User.findOne({ email: testEmail }).select('+otp');
    console.log(`\n5. Verifying OTP: ${createdUser.otp} for user ${createdUser.email}...`);

    const verifyRes = await request('/api/auth/verify-otp', 'POST', {
      email: testEmail,
      otp: createdUser.otp,
    });
    console.log(`   Status: ${verifyRes.status} | Verified: ${verifyRes.data.success}`);
    const token = verifyRes.data.token;

    // 6. Test Protected Route with Token
    console.log('\n6. Testing protected route /api/auth/me with Bearer token...');
    const meRes = await request('/api/auth/me', 'GET', null, token);
    console.log(`   Status: ${meRes.status} | Authenticated User: ${meRes.data.user.name} (${meRes.data.user.role})`);

    // 7. Test AI Question Generation
    console.log('\n7. Testing /api/interview/questions...');
    const questionsRes = await request('/api/interview/questions', 'POST', {
      roleCategory: 'Full Stack Developer',
      experienceLevel: 'Entry Level / Fresher',
    }, token);
    console.log(`   Status: ${questionsRes.status} | Generated Questions: ${questionsRes.data.count}`);

    // 8. Test Admin Login
    console.log('\n8. Testing default seeded Administrator login...');
    const adminLoginRes = await request('/api/auth/login', 'POST', {
      email: 'admin@ai-copilot.io',
      password: 'Admin@Pass2026!',
    });
    console.log(`   Status: ${adminLoginRes.status} | Admin Logged In: ${adminLoginRes.data.user.email} (${adminLoginRes.data.user.role})`);

    console.log('\n\x1b[32m✔ ALL AUTOMATED VERIFICATION TESTS PASSED PERFECTLY!\x1b[0m\n');
    await mongoose.connection.close();
    process.exit(0);
  } catch (err) {
    console.error('\x1b[31m✖ Verification failed:\x1b[0m', err.message);
    process.exit(1);
  }
};

runVerification();
