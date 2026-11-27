const User = require('../models/User');
const { generateOTP, getOTPExpiry } = require('../utils/otp');
const { generateTokens, setTokenCookies, clearTokenCookies } = require('../utils/token');
const { sendOTPEmail } = require('../config/mailer');
const { logActivity } = require('../utils/logger');

// DEMO OTP MODE
// true  = OTP is shown on the frontend and no email is sent
// false = OTP is sent through the existing email system
const isDemoOTPMode = () => process.env.DEMO_OTP_MODE === 'true';

// POST /api/auth/register
const register = async (req, res, next) => {
  try {
    const { name, email, password, confirmPassword, role } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide all required fields (name, email, password).',
      });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'Passwords do not match.',
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long.',
      });
    }

    // Disallow public registration as admin
    if (role === 'admin') {
      return res.status(403).json({
        success: false,
        message:
          'Admin registration is restricted. Please use the secure setup endpoint.',
      });
    }

    const cleanEmail = email.toLowerCase().trim();
    const existingUser = await User.findOne({ email: cleanEmail });

    // =========================================================
    // EXISTING USER
    // =========================================================
    if (existingUser) {
      if (existingUser.isVerified) {
        return res.status(400).json({
          success: false,
          message:
            'An account with this email address already exists. Please sign in.',
        });
      } else {
        // User registered but hasn't verified yet - refresh OTP
        const otp = generateOTP();
        const otpExpiry = getOTPExpiry(10);

        existingUser.name = name;
        existingUser.password = password; // will be hashed by pre-save
        existingUser.role = role || 'candidate';
        existingUser.otp = otp;
        existingUser.otpExpiry = otpExpiry;
        existingUser.otpResendAvailableAt = new Date(
          Date.now() + 60 * 1000
        );

        await existingUser.save();

        const demoMode = isDemoOTPMode();

        // Send email only when DEMO OTP MODE is disabled
        if (!demoMode) {
          await sendOTPEmail(cleanEmail, otp, 'verification');
        }

        return res.status(200).json({
          success: true,
          requiresOTP: true,
          demoMode,
          ...(demoMode ? { demoOTP: otp } : {}),
          message: demoMode
            ? 'Account updated. Your demo OTP has been generated.'
            : 'Account updated. A new 6-digit verification OTP has been sent to your email.',
          email: cleanEmail,
          role: existingUser.role,
        });
      }
    }

    // =========================================================
    // GENERATE 6-DIGIT OTP
    // =========================================================
    const otp = generateOTP();
    const otpExpiry = getOTPExpiry(10);
    const otpResendAvailableAt = new Date(Date.now() + 60 * 1000);

    // =========================================================
    // CREATE USER
    // =========================================================
    const user = await User.create({
      name,
      email: cleanEmail,
      password,
      role: role || 'candidate',
      isVerified: false,
      isApproved: role !== 'recruiter', // recruiters require admin approval
      otp,
      otpExpiry,
      otpResendAvailableAt,
    });

    const demoMode = isDemoOTPMode();

    // =========================================================
    // SEND OTP EMAIL ONLY IN REAL MODE
    // =========================================================
    if (!demoMode) {
      await sendOTPEmail(cleanEmail, otp, 'verification');
    }

    // =========================================================
    // AUDIT LOG
    // =========================================================
    await logActivity({
      userId: user._id,
      role: user.role,
      action: 'USER_REGISTER',
      details: `User registered with role ${user.role}. Awaiting OTP verification.`,
      ip: req.ip,
    });

    // =========================================================
    // REGISTRATION RESPONSE
    // =========================================================
    res.status(201).json({
      success: true,
      requiresOTP: true,
      demoMode,
      ...(demoMode ? { demoOTP: otp } : {}),
      message: demoMode
        ? 'Registration successful! Your demo OTP is ready for verification.'
        : 'Registration successful! Please check your email for the 6-digit OTP verification code.',
      email: user.email,
      role: user.role,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/auth/verify-otp
const verifyOTP = async (req, res, next) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({
        success: false,
        message: 'Email and 6-digit OTP are required.',
      });
    }

    const cleanEmail = email.toLowerCase().trim();

    const user = await User.findOne({ email: cleanEmail }).select(
      '+otp +otpExpiry'
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User account not found.',
      });
    }

    if (user.isVerified) {
      return res.status(400).json({
        success: false,
        message:
          'This account has already been verified. You can log in directly.',
      });
    }

    // Check OTP
    if (!user.otp || user.otp !== otp.toString().trim()) {
      return res.status(400).json({
        success: false,
        message: 'Invalid OTP code. Please enter the correct 6-digit code.',
      });
    }

    // Check OTP expiry
    if (new Date() > new Date(user.otpExpiry)) {
      return res.status(400).json({
        success: false,
        message:
          'OTP code has expired. Please click Resend OTP to get a new code.',
      });
    }

    // =========================================================
    // MARK ACCOUNT AS VERIFIED
    // =========================================================
    user.isVerified = true;
    user.otp = undefined;
    user.otpExpiry = undefined;
    user.otpResendAvailableAt = undefined;
    user.lastLogin = new Date();

    const { accessToken, refreshToken } = generateTokens(user);

    user.refreshToken = refreshToken;

    await user.save();

    setTokenCookies(res, accessToken, refreshToken);

    // =========================================================
    // AUDIT LOG
    // =========================================================
    await logActivity({
      userId: user._id,
      role: user.role,
      action: 'OTP_VERIFIED',
      details: 'Email address verified successfully.',
      ip: req.ip,
    });

    res.status(200).json({
      success: true,
      message:
        'Account verified successfully! Welcome to AI Interview Copilot.',
      token: accessToken,
      refreshToken,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isApproved: user.isApproved,
      },
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/auth/resend-otp
const resendOTP = async (req, res, next) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Please provide your email address.',
      });
    }

    const cleanEmail = email.toLowerCase().trim();

    const user = await User.findOne({ email: cleanEmail }).select(
      '+otp +otpExpiry'
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'No account found with this email address.',
      });
    }

    if (user.isVerified) {
      return res.status(400).json({
        success: false,
        message: 'Your account is already verified. Please sign in.',
      });
    }

    // =========================================================
    // CHECK 60-SECOND RESEND COOLDOWN
    // =========================================================
    const now = new Date();

    if (
      user.otpResendAvailableAt &&
      now < new Date(user.otpResendAvailableAt)
    ) {
      const waitSeconds = Math.ceil(
        (new Date(user.otpResendAvailableAt) - now) / 1000
      );

      return res.status(429).json({
        success: false,
        message: `Please wait ${waitSeconds} second(s) before requesting a new OTP.`,
        retryAfter: waitSeconds,
      });
    }

    // =========================================================
    // GENERATE NEW OTP
    // =========================================================
    const otp = generateOTP();

    user.otp = otp;
    user.otpExpiry = getOTPExpiry(10);
    user.otpResendAvailableAt = new Date(Date.now() + 60 * 1000);

    await user.save();

    const demoMode = isDemoOTPMode();

    // =========================================================
    // SEND EMAIL ONLY IN REAL MODE
    // =========================================================
    if (!demoMode) {
      await sendOTPEmail(cleanEmail, otp, 'verification');
    }

    res.status(200).json({
      success: true,
      demoMode,
      ...(demoMode ? { demoOTP: otp } : {}),
      message: demoMode
        ? 'A new demo OTP has been generated.'
        : 'A fresh 6-digit OTP has been sent to your email.',
      resendAvailableIn: 60,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/auth/login
const login = async (req, res, next) => {
  try {
    const { email, password, rememberMe } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide both email and password.',
      });
    }

    const cleanEmail = email.toLowerCase().trim();

    const user = await User.findOne({ email: cleanEmail }).select('+password');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    const isMatch = await user.matchPassword(password);

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    // =========================================================
    // CHECK VERIFICATION STATUS
    // =========================================================
    if (!user.isVerified) {
      // Generate a new OTP
      const otp = generateOTP();

      user.otp = otp;
      user.otpExpiry = getOTPExpiry(10);
      user.otpResendAvailableAt = new Date(Date.now() + 60 * 1000);

      await user.save();

      const demoMode = isDemoOTPMode();

      // Send email only when demo mode is disabled
      if (!demoMode) {
        await sendOTPEmail(cleanEmail, otp, 'verification');
      }

      return res.status(403).json({
        success: false,
        needsVerification: true,
        demoMode,
        ...(demoMode ? { demoOTP: otp } : {}),
        email: user.email,
        message: demoMode
          ? 'Account not verified. A demo OTP has been generated.'
          : 'Account not verified. A new verification code has been dispatched to your email.',
      });
    }

    // =========================================================
    // CHECK ACTIVE STATUS
    // =========================================================
    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: 'Your account has been deactivated. Please contact support.',
      });
    }

    // =========================================================
    // CHECK RECRUITER APPROVAL
    // =========================================================
    if (user.role === 'recruiter' && !user.isApproved) {
      return res.status(403).json({
        success: false,
        pendingApproval: true,
        message:
          'Your recruiter account has been registered and is pending administrator review and approval.',
      });
    }

    // =========================================================
    // LOGIN
    // =========================================================
    user.lastLogin = new Date();

    const { accessToken, refreshToken } = generateTokens(user);

    user.refreshToken = refreshToken;

    await user.save();

    setTokenCookies(res, accessToken, refreshToken);

    // =========================================================
    // AUDIT LOG
    // =========================================================
    await logActivity({
      userId: user._id,
      role: user.role,
      action: 'USER_LOGIN',
      details: 'User authenticated successfully.',
      ip: req.ip,
    });

    res.status(200).json({
      success: true,
      message: 'Login successful.',
      token: accessToken,
      refreshToken,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isApproved: user.isApproved,
        profilePicture: user.profilePicture,
      },
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/auth/logout
const logout = async (req, res) => {
  clearTokenCookies(res);

  res.status(200).json({
    success: true,
    message: 'Logged out successfully.',
  });
};

// POST /api/auth/forgot-password
const forgotPassword = async (req, res, next) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Please provide your email address.',
      });
    }

    const cleanEmail = email.toLowerCase().trim();

    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      // Don't disclose account existence for security
      return res.status(200).json({
        success: true,
        message:
          'If an account exists with this email, a 6-digit password reset OTP has been sent.',
      });
    }

    const otp = generateOTP();

    user.resetPasswordToken = otp;
    user.resetPasswordExpiry = new Date(
      Date.now() + 15 * 60 * 1000
    ); // 15 mins

    await user.save();

    // Keep password-reset OTP email functionality unchanged
    await sendOTPEmail(cleanEmail, otp, 'password_reset');

    res.status(200).json({
      success: true,
      message: 'A 6-digit password reset code has been sent to your email.',
      email: cleanEmail,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/auth/reset-password
const resetPassword = async (req, res, next) => {
  try {
    const { email, otp, newPassword, confirmPassword } = req.body;

    if (!email || !otp || !newPassword) {
      return res.status(400).json({
        success: false,
        message:
          'Email, OTP code, and new password are required.',
      });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'Passwords do not match.',
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message:
          'New password must be at least 6 characters.',
      });
    }

    const cleanEmail = email.toLowerCase().trim();

    const user = await User.findOne({ email: cleanEmail }).select(
      '+resetPasswordToken +resetPasswordExpiry'
    );

    if (!user || user.resetPasswordToken !== otp.toString().trim()) {
      return res.status(400).json({
        success: false,
        message: 'Invalid reset code.',
      });
    }

    if (new Date() > new Date(user.resetPasswordExpiry)) {
      return res.status(400).json({
        success: false,
        message:
          'Password reset code has expired. Please request a new one.',
      });
    }

    user.password = newPassword;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpiry = undefined;

    await user.save();

    await logActivity({
      userId: user._id,
      role: user.role,
      action: 'PASSWORD_RESET',
      details: 'Password was successfully reset using OTP code.',
      ip: req.ip,
    });

    res.status(200).json({
      success: true,
      message:
        'Password reset successful! You may now sign in with your new password.',
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/auth/me
const getMe = async (req, res) => {
  res.status(200).json({
    success: true,
    user: req.user,
  });
};

// PUT /api/auth/profile
const updateProfile = async (req, res, next) => {
  try {
    const { name, title, phone, profilePicture } = req.body;

    const updateFields = {};

    if (name && name.trim()) {
      updateFields.name = name.trim();
    }

    if (title !== undefined) {
      updateFields.title = title.trim();
    }

    if (phone !== undefined) {
      updateFields.phone = phone.trim();
    }

    if (profilePicture !== undefined) {
      updateFields.profilePicture = profilePicture;
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updateFields },
      { new: true, runValidators: true }
    );

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully.',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        title: user.title,
        phone: user.phone,
        profilePicture: user.profilePicture,
        skills: user.skills,
      },
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/auth/setup-admin
// Secure one-time or authenticated Admin initializer
const setupAdmin = async (req, res, next) => {
  try {
    const { name, email, password, setupSecret } = req.body;

    const masterSecret =
      process.env.ADMIN_SETUP_SECRET ||
      'ai_copilot_master_admin_2026';

    if (!setupSecret || setupSecret !== masterSecret) {
      return res.status(403).json({
        success: false,
        message: 'Invalid Admin setup secret key.',
      });
    }

    const cleanEmail = email.toLowerCase().trim();

    let admin = await User.findOne({ email: cleanEmail });

    if (admin) {
      admin.role = 'admin';
      admin.isVerified = true;
      admin.isApproved = true;

      if (password) {
        admin.password = password;
      }

      await admin.save();

      return res.status(200).json({
        success: true,
        message: 'Existing user promoted to Admin.',
        adminId: admin._id,
      });
    }

    admin = await User.create({
      name: name || 'System Administrator',
      email: cleanEmail,
      password: password || 'Admin@Pass2026!',
      role: 'admin',
      isVerified: true,
      isApproved: true,
    });

    res.status(201).json({
      success: true,
      message: 'Administrator account configured successfully.',
      admin: {
        id: admin._id,
        email: admin.email,
        role: admin.role,
      },
    });
  } catch (error) {
    next(error);
  }
};

// =========================================================
// EXPORTS
// =========================================================

module.exports = {
  register,
  verifyOTP,
  resendOTP,
  login,
  logout,
  forgotPassword,
  resetPassword,
  getMe,
  updateProfile,
  setupAdmin,
};