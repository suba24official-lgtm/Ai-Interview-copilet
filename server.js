const express = require('express');
const http = require('http');
const path = require('path');
const dotenv = require('dotenv');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');

// Load environment variables
dotenv.config();

const connectDB = require('./backend/config/db');
const { initSocket } = require('./backend/services/socketService');
const errorHandler = require('./backend/middleware/errorHandler');
const seedInitialAdmin = require('./backend/utils/seedAdmin');

// Routes
const authRoutes = require('./backend/routes/authRoutes');
const resumeRoutes = require('./backend/routes/resumeRoutes');
const interviewRoutes = require('./backend/routes/interviewRoutes');
const codeRoutes = require('./backend/routes/codeRoutes');
const adminRoutes = require('./backend/routes/adminRoutes');
const recruiterRoutes = require('./backend/routes/recruiterRoutes');
const hrRoutes = require('./backend/routes/hrRoutes');
const notificationRoutes = require('./backend/routes/notificationRoutes');

const app = express();
const server = http.createServer(app);

// Connect to Database
connectDB().then(async () => {
  // Bootstrap initial admin if none exists
  await seedInitialAdmin();
});

// Initialize Socket.io
initSocket(server);

// Security & Utility Middlewares
app.use(
  helmet({
    contentSecurityPolicy: false, // Allows CDN scripts (Bootstrap, Chart.js, FontAwesome)
    crossOriginEmbedderPolicy: false,
  })
);

app.use(
  cors({
    origin: true,
    credentials: true,
  })
);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// Static File Serving
// 1. Serve frontend static assets (CSS, JS, Pages, Assets)
app.use(express.static(path.join(__dirname, 'frontend')));
// 2. Serve uploaded files (PDF resumes, profile avatars)
app.use('/uploads', express.static(path.join(__dirname, 'backend/uploads')));

// Mount API Routes
app.use('/api/auth', authRoutes);
app.use('/api/resume', resumeRoutes);
app.use('/api/interview', interviewRoutes);
app.use('/api/code', codeRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/recruiter', recruiterRoutes);
app.use('/api/hr', hrRoutes);
app.use('/api/notifications', notificationRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    platform: 'AI Interview Copilot',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Fallback route for single-page and 404 page routing
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api')) {
    return res.sendFile(path.join(__dirname, 'frontend/pages/404.html'));
  }
  next();
});

// Centralized error handler
app.use(errorHandler);

const { verifySMTPConnection } = require('./backend/config/mailer');

const PORT = process.env.PORT || 5000;
server.listen(PORT, async () => {
  console.log(`\n\x1b[36m╔══════════════════════════════════════════════════════════════════╗\x1b[0m`);
  console.log(`\x1b[36m║\x1b[0m   🚀 \x1b[1mAI Interview Copilot Server Running\x1b[0m                        \x1b[36m║\x1b[0m`);
  console.log(`\x1b[36m║\x1b[0m   🌐 Local URL : \x1b[32mhttp://localhost:${PORT}\x1b[0m                            \x1b[36m║\x1b[0m`);
  console.log(`\x1b[36m║\x1b[0m   📡 Real-Time : Socket.io & WebRTC Signaling Active             \x1b[36m║\x1b[0m`);
  console.log(`\x1b[36m║\x1b[0m   🤖 AI Engine : Smart Fallback & Gemini Engine Ready            \x1b[36m║\x1b[0m`);
  console.log(`\x1b[36m╚══════════════════════════════════════════════════════════════════╝\x1b[0m\n`);
  
  await verifySMTPConnection();
});
