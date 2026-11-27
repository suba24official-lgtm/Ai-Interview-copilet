const crypto = require('crypto');

/**
 * Generate a cryptographically secure 6-digit numeric OTP.
 * Range: 100000 - 999999
 */
const generateOTP = () => {
  return crypto.randomInt(100000, 1000000).toString();
};

/**
 * Calculates OTP expiry timestamp (defaults to 10 minutes from now)
 */
const getOTPExpiry = (minutes = 10) => {
  return new Date(Date.now() + minutes * 60 * 1000);
};

module.exports = {
  generateOTP,
  getOTPExpiry,
};
