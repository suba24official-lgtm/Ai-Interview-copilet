const nodemailer = require('nodemailer');

const createTransporter = () => {
  return nodemailer.createTransport({
    host: process.env.EMAIL_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.EMAIL_PORT, 10) || 587,
    secure: process.env.EMAIL_SECURE === 'true',
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
    tls: {
      rejectUnauthorized: false,
    },
  });
};

const verifySMTPConnection = async () => {
  try {
    if (process.env.EMAIL_PASS === 'mock_dev_app_pass_placeholder') {
      console.error(`\x1b[31m✖ EMAIL_PASS is still a placeholder and must be replaced with a valid Gmail App Password.\x1b[0m`);
      return false;
    }
    const transporter = createTransporter();
    await transporter.verify();
    console.log(`\x1b[32m✔ SMTP Connection Verified: ${process.env.EMAIL_HOST}:${process.env.EMAIL_PORT}\x1b[0m`);
    return true;
  } catch (error) {
    console.error(`\x1b[31m✖ SMTP connection/authentication failed. Please configure a valid Gmail App Password in EMAIL_PASS.\x1b[0m`);
    return false;
  }
};

const sendEmail = async ({ to, subject, html, text }) => {
  try {
    const transporter = createTransporter();
    // Use the authenticated user as the sender to prevent Gmail domain spoofing issues
    const fromAddress = process.env.EMAIL_FROM || `"AI Interview Copilot" <${process.env.EMAIL_USER}>`;
    
    const info = await transporter.sendMail({
      from: fromAddress,
      to,
      subject,
      text: text || '',
      html: html || '',
    });
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error(`\x1b[31m✖ Failed to send email to ${to}: SMTP Error\x1b[0m`);
    throw new Error('Unable to send verification email. Please try again later.');
  }
};

const sendOTPEmail = async (email, otp, type = 'verification') => {
  const isVerify = type === 'verification';
  const title = isVerify ? 'Verify Your Account' : 'Password Reset OTP';
  const subtitle = isVerify
    ? 'Thank you for registering on AI Interview Copilot. Please verify your email address to activate your account.'
    : 'We received a request to reset your password. Use the code below to complete your reset.';

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #0b0f19; color: #f3f4f6; }
        .wrapper { max-width: 580px; margin: 30px auto; background: #111827; border: 1px solid #1f2937; border-radius: 16px; overflow: hidden; box-shadow: 0 20px 40px rgba(0,0,0,0.6); }
        .header { background: linear-gradient(135deg, #1e1b4b 0%, #31104b 100%); padding: 36px 30px; text-align: center; border-bottom: 1px solid rgba(255,255,255,0.08); }
        .logo-text { font-size: 24px; font-weight: 800; letter-spacing: -0.5px; background: linear-gradient(90deg, #38bdf8, #818cf8, #c084fc); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
        .body-card { padding: 32px 30px; text-align: center; }
        .badge { display: inline-block; padding: 6px 14px; background: rgba(56, 189, 248, 0.12); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.25); border-radius: 20px; font-size: 13px; font-weight: 600; margin-bottom: 16px; }
        .title { font-size: 22px; font-weight: 700; color: #ffffff; margin-bottom: 12px; }
        .subtitle { font-size: 14px; line-height: 1.6; color: #9ca3af; margin-bottom: 28px; }
        .otp-box { background: #0b0f19; border: 2px dashed #6366f1; border-radius: 12px; padding: 20px; margin: 0 auto 28px auto; max-width: 280px; }
        .otp-code { font-size: 38px; font-weight: 800; letter-spacing: 8px; color: #38bdf8; font-family: 'Courier New', monospace; }
        .expiry-note { font-size: 12px; color: #f59e0b; margin-top: 8px; }
        .footer { padding: 24px; text-align: center; font-size: 12px; color: #6b7280; background: #0b0f19; border-top: 1px solid #1f2937; }
      </style>
    </head>
    <body>
      <div class="wrapper">
        <div class="header">
          <div class="logo-text">AI Interview Copilot</div>
          <p style="color: #94a3b8; font-size: 13px; margin: 6px 0 0 0;">Smart Mock Interview & Hiring Platform</p>
        </div>
        <div class="body-card">
          <div class="badge">${isVerify ? 'Email Verification' : 'Security Alert'}</div>
          <div class="title">${title}</div>
          <div class="subtitle">${subtitle}</div>
          <div class="otp-box">
            <div class="otp-code">${otp}</div>
            <div class="expiry-note">⏱ Expires in 10 minutes</div>
          </div>
          <p style="font-size: 13px; color: #6b7280; margin: 0;">If you didn't initiate this request, you can safely ignore this email.</p>
        </div>
        <div class="footer">
          &copy; ${new Date().getFullYear()} AI Interview Copilot Inc. All rights reserved.
        </div>
      </div>
    </body>
    </html>
  `;

  const text = `AI Interview Copilot - ${title}\n\nYour 6-Digit OTP: ${otp}\n\nThis OTP is valid for 10 minutes.\nDo not share this code with anyone.`;

  return sendEmail({
    to: email,
    subject: `[AI Interview Copilot] ${title} - Code: ${otp}`,
    html,
    text,
  });
};

module.exports = {
  verifySMTPConnection,
  sendEmail,
  sendOTPEmail,
};
