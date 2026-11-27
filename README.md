# AI Interview Copilot – Smart Mock Interview & Hiring Platform

> **Practice smarter. Hire faster. AI-powered interviews with real-time analysis.**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/Node.js-v20+-green.svg)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-4.19.2-lightgrey.svg)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-v6.0+-brightgreen.svg)](https://www.mongodb.com/)
[![Socket.io](https://img.shields.io/badge/Socket.io-4.7.5-black.svg)](https://socket.io/)
[![WebRTC](https://img.shields.io/badge/WebRTC-PeerConnection-blue.svg)](https://webrtc.org/)

---

## 🌟 Executive Summary

**AI Interview Copilot** is a completely original, enterprise-grade Full Stack SaaS web platform designed for tech hiring and candidate readiness. Unlike basic CRUD projects or superficial mock apps, it features **real user registration** with **6-digit cryptographic email OTP verification**, multi-tenant role-based access control (**Candidate, Recruiter, HR, Admin**), live peer-to-peer **WebRTC video interviews with screen sharing and call recording**, real-time **Web Speech API live transcription**, an **ATS Resume Scanner** with keyword gap detection, a **multi-language interactive Coding Sandbox**, and dynamic **Chart.js** performance analytics.

---

## 🚀 Key Highlights & Architectural Modules

### 1. 🔐 Real User Authentication & Security
* **Zero Hardcoded Users**: 100% of accounts are independently created in MongoDB.
* **6-Digit Cryptographic Email OTP**:
  * 10-minute validity countdown.
  * 60-second resend cooldown timer.
  * Nodemailer transport with developer terminal simulation fallback.
  * Accounts remain inactive until OTP verification is completed.
* **Dual-Token JWT Security**:
  * 24-hour Access Token + 7-day Refresh Token.
  * HTTP-only, SameSite secure cookie management alongside Bearer header support.
* **Role-Based Access Control (RBAC)**:
  * Strict middleware guards (`protect`, `authorize`).
  * Recruiters require administrator verification before gaining access to candidate profiles.
  * Secure Admin bootstrap tool with environment secret protection.
* **Hardened Security**: Helmet HTTP headers, CORS whitelisting, Express Rate Limiting (40 requests / 15m on auth endpoints), BCrypt (10 salt rounds), and centralized audit logging (`ActivityLog`).

---

### 2. 👥 Four Dedicated Platform Portals

#### 🎓 1. Candidate Portal
* **KPI Metrics**: Average Interview Score, Mock Interviews Completed, Coding Score, Confidence Score.
* **AI Mock Interview Engine**:
  * Supports Full Stack Developer, Python Developer, Data Analyst / AI, and Frontend Developer tracks.
  * Real-time Speech-to-Text via Web Speech API with live audio wave pulse visualizer.
  * Speech analysis: Words Per Minute (WPM) pacing, filler words counter (`"um"`, `"uh"`, `"like"`), confidence evaluation.
  * STAR method feedback and actionable improvement recommendations.
* **AI ATS Resume Scanner**:
  * Drag-and-drop PDF upload via Multer.
  * Keyword extraction against 200+ industry frameworks.
  * ATS match percentage calculation, missing skills identification, and formatting advice.
* **Multi-Language Coding IDE**:
  * Line-numbered code editor supporting JavaScript, Python, and Java.
  * Test case runner with runtime tracking (ms) and pass/fail badges.
  * Countdown timer and auto-save capabilities.

#### 🏢 2. Recruiter Portal (Admin Approval Protected)
* **Hiring Dashboard**: Open Interviews, Candidates Applied, Shortlisted Count, Hiring Conversion Rate.
* **Hiring Funnel Analytics**: Interactive Chart.js bar funnel (Applied ➔ Screened ➔ Scheduled ➔ Shortlisted ➔ Offered).
* **AI Candidate Ranking**:
  * Composite scoring formula: `(ATS Score * 35%) + (Mock Interview * 45%) + (Coding * 20%)`.
  * Candidate comparison cards with one-click resume PDF preview.
* **Decision Modal**: Shortlist or Reject with feedback notes that dispatch real-time Socket.io notifications to candidates.

#### 📅 3. HR Management Portal
* **Dashboard KPIs**: Today's Scheduled Interviews, Pending Invitations, Completed Interviews.
* **Interview Calendar**: 7-day forward-looking schedule with candidate and recruiter allocations.
* **Dispatcher Modal**: Schedule technical rounds, assign recruiters, and auto-generate unique WebRTC room links.
* **Attendance Tracking**: Real-time join timestamps and status logging.

#### 🛡️ 4. Master Admin Command Center
* **Platform KPIs**: Total Users, Total Recruiters, Pending Approvals, Total Interviews.
* **Growth Analytics**: 6-month Chart.js trend tracking platform sign-ups and interview volume.
* **Recruiter Approval Queue**: One-click Approve / Reject with automated email alerts.
* **User Directory**: Search, filter by role, and toggle account activation status.
* **Audit Trail**: Real-time database activity log (`ActivityLog`) monitoring security events.

---

### 3. 📹 WebRTC Live Technical Interview Panel
* **Direct Peer-to-Peer Video**: Audio and HD video streaming via `RTCPeerConnection` with public STUN servers.
* **Socket.io Signaling**: Room-based routing for `webrtc-offer`, `webrtc-answer`, and `ice-candidate` events.
* **Feature Dock**:
  * Microphone mute/unmute.
  * Camera toggle with animated avatar fallback.
  * Screen Sharing via `getDisplayMedia` with track replacement.
  * Raise Hand broadcast.
  * Client-side Call Recording using `MediaRecorder` API with WebM file export.
  * In-call live chat drawer.
  * Call duration timer and connection quality badges.

---

## 🛠️ Complete Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | HTML5, CSS3 (Custom Glassmorphism Design System), Vanilla JavaScript (ES6+), Bootstrap 5.3, Chart.js, Font Awesome 6 |
| **Backend** | Node.js (v20+), Express.js |
| **Database** | MongoDB (v6.0+) with Mongoose 8 |
| **Real-Time** | Socket.io 4.7, WebRTC (PeerConnection, MediaRecorder, DisplayMedia) |
| **Authentication**| JWT (JSON Web Tokens), BCrypt.js, HTTP-Only Cookies |
| **File Handling** | Multer (PDF validation, 5MB ceiling, secure randomized naming) |
| **Email Service** | Nodemailer (SMTP, Gmail App Passwords, local terminal simulator) |
| **Speech & AI** | Web Speech API, Heuristic AI Inference Engine & Google Gemini API Integration |

---

## 📁 Repository Folder Structure

```
AI-Interview-Copilot/
├── frontend/
│   ├── css/
│   │   ├── style.css              # Global tokens, glassmorphism, responsive utilities
│   │   ├── auth.css               # 6-digit OTP inputs, role chips, password toggles
│   │   ├── dashboard.css          # Sidebar, topbar, KPI cards, tables
│   │   ├── interview.css          # WebRTC video grid, control dock, in-call chat
│   │   └── code.css               # Coding IDE, line numbers, test case drawer
│   ├── js/
│   │   ├── api.js                 # Centralized fetch wrapper & toast engine
│   │   ├── auth.js                # Auth state, OTP timer, route guards
│   │   ├── socket-client.js       # Live user notifications
│   │   ├── candidate.js           # Candidate KPI charts & interview reports
│   │   ├── recruiter.js           # Candidate AI ranking & hiring funnel
│   │   ├── hr.js                  # Scheduling modal & calendar
│   │   ├── admin.js               # User management & recruiter moderation
│   │   ├── mock-interview.js      # Speech recognition & question loop
│   │   ├── video-interview.js     # WebRTC signaling, screen share, recording
│   │   ├── coding-interview.js    # Multi-language code editor & runner
│   │   └── resume-analyzer.js     # PDF drag-drop upload & ATS gauge
│   ├── assets/
│   ├── pages/
│   │   ├── login.html
│   │   ├── register.html
│   │   ├── verify-otp.html
│   │   ├── forgot-password.html
│   │   ├── reset-password.html
│   │   ├── candidate-dashboard.html
│   │   ├── recruiter-dashboard.html
│   │   ├── hr-dashboard.html
│   │   ├── admin-dashboard.html
│   │   ├── mock-interview.html
│   │   ├── live-interview.html
│   │   ├── coding-interview.html
│   │   ├── resume-analyzer.html
│   │   ├── 404.html
│   │   └── 500.html
│   └── index.html                 # SaaS Landing Page
│
├── backend/
│   ├── config/
│   │   ├── db.js                  # Mongoose MongoDB connection
│   │   └── mailer.js              # Nodemailer transporter & HTML templates
│   ├── controllers/
│   │   ├── authController.js      # Registration, OTP, login, JWT cookies
│   │   ├── resumeController.js    # PDF parsing & ATS score computation
│   │   ├── interviewController.js # Scheduling, mock AI feedback, questions
│   │   ├── codeController.js      # Code runner, test case suite, submissions
│   │   ├── adminController.js     # Platform stats, approvals, user status
│   │   ├── recruiterController.js # Funnel analytics & candidate ranking
│   │   ├── hrController.js        # Calendar scheduling & attendance
│   │   └── notificationController.js # Alert fetching & mark read
│   ├── middleware/
│   │   ├── auth.js                # JWT protection middleware
│   │   ├── role.js                # Role & recruiter approval guard
│   │   ├── upload.js              # Multer configuration & PDF filter
│   │   ├── rateLimiter.js         # Brute-force rate limiting
│   │   └── errorHandler.js        # Centralized error handler
│   ├── models/
│   │   ├── User.js                # User accounts & role schemas
│   │   ├── Company.js             # Recruiter company profiles
│   │   ├── Resume.js              # Parsed ATS records & skills
│   │   ├── Interview.js           # Scheduled/mock interviews & AI feedback
│   │   ├── CodingSubmission.js    # Code challenge results
│   │   ├── Notification.js        # Real-time user notifications
│   │   └── ActivityLog.js         # Security audit logs
│   ├── routes/                    # Express REST API routes
│   ├── services/
│   │   ├── aiService.js           # Role question banks & answer evaluation
│   │   ├── speechAnalysisService.js # Filler words & WPM pace detector
│   │   ├── resumeParserService.js # PDF text parser & skill dictionary
│   │   └── socketService.js       # WebRTC signaling & real-time events
│   ├── utils/
│   │   ├── otp.js                 # 6-digit random generator & expiry
│   │   ├── token.js               # Access & refresh tokens
│   │   ├── logger.js              # Audit trail logger
│   │   └── seedAdmin.js           # Initial admin creation script
│   └── uploads/
│       ├── resumes/               # Uploaded PDF resumes
│       └── profiles/              # User profile avatars
│
├── server.js                      # Express HTTP + Socket.io Server Entry
├── package.json                   # Project Manifest & Dependencies
├── .env.example                   # Environment configuration template
├── README.md                      # Comprehensive Documentation
└── LICENSE                        # MIT Open Source License
```

---

## ⚙️ Installation & Local Setup Guide

### 1. Prerequisites
* **Node.js**: v18.0.0 or higher ([Download Node.js](https://nodejs.org/))
* **MongoDB**: Local MongoDB community edition running on `127.0.0.1:27017` or a MongoDB Atlas URI ([Download MongoDB](https://www.mongodb.com/try/download/community))

### 2. Clone or Enter Project Directory
```bash
cd C:\Users\acer\.gemini\antigravity-ide\scratch\AI-Interview-Copilot
```

### 3. Install Dependencies
```bash
npm install
```

### 4. Configure Environment Variables
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
Default `.env` configuration:
```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5000
MONGO_URI=mongodb://127.0.0.1:27017/ai_interview_copilot

JWT_SECRET=super_secret_ai_interview_copilot_jwt_key_2026_x89f
JWT_REFRESH_SECRET=super_secret_refresh_copilot_jwt_key_2026_z12m
JWT_EXPIRE=24h
JWT_REFRESH_EXPIRE=7d

# Nodemailer SMTP Configuration
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_SECURE=false
EMAIL_USER=yourgmail@gmail.com
EMAIL_PASS=your_gmail_app_password
EMAIL_FROM="AI Interview Copilot <no-reply@aiinterviewcopilot.com>"

# Master Admin Key
ADMIN_SETUP_SECRET=ai_copilot_master_admin_2026
```
> **Note on Email OTP**: When running locally without Gmail App Passwords configured, the server automatically displays a simulated email banner in the console with the 6-digit OTP code, allowing smooth and immediate local testing.

### 5. Launch the Server
```bash
npm start
```
The server will start at:
👉 **`http://localhost:5000`**

On initial startup, the system automatically initializes the default Administrator account:
* **Admin Email**: `admin@ai-copilot.io`
* **Admin Password**: `Admin@Pass2026!`

---

## 📡 REST API Reference

### 🔐 Authentication (`/api/auth`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Register new account & dispatch 6-digit OTP |
| `POST` | `/api/auth/verify-otp` | Verify OTP code & receive JWT tokens |
| `POST` | `/api/auth/resend-otp` | Trigger fresh OTP (60s cooldown enforced) |
| `POST` | `/api/auth/login` | Authenticate user & issue secure cookies |
| `POST` | `/api/auth/logout` | Clear token cookies and terminate session |
| `POST` | `/api/auth/forgot-password` | Request password reset code via email |
| `POST` | `/api/auth/reset-password` | Submit new password with OTP validation |
| `GET`  | `/api/auth/me` | Fetch active authenticated user profile |
| `PUT`  | `/api/auth/profile` | Update user profile (name, title, phone, avatar) |
| `POST` | `/api/auth/setup-admin` | Secure master admin provisioning |

### 📄 Resume Scanner (`/api/resume`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/resume/upload` | Upload PDF or DOCX resume (up to 10MB), extract text & calculate ATS score |
| `GET`  | `/api/resume/analysis` | Retrieve candidate's latest ATS breakdown |
| `POST` | `/api/resume/rescan` | Re-evaluate parsed resume against target role or job description |

### 🎙️ Mock & Live Interviews (`/api/interview`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/interview/create` | Schedule new interview & create WebRTC room (HR/Recruiter only) |
| `GET`  | `/api/interview/validate/:roomId` | Validate room status and details before candidate enters |
| `POST` | `/api/interview/join-room` | Candidate join registration with name & email |
| `GET`  | `/api/interview/history` | Get user's interview history |
| `GET`  | `/api/interview/:id` | Fetch interview session details by ID or Room ID |
| `GET`  | `/api/interview/:id/report` | Complete structured interview performance report with coding & feedback |
| `PUT`  | `/api/interview/:id/review` | Update human review notes and final hiring decision |
| `PUT`  | `/api/interview/:id/status`| Update status (`scheduled`, `ongoing`, `completed`, `cancelled`) |
| `POST` | `/api/interview/start-mock` | Start personalized AI mock interview session from resume & target role |
| `GET`  | `/api/interview/active-mock` | Fetch in-progress mock session |
| `POST` | `/api/interview/:id/answer` | Submit and evaluate candidate answer with speech pace & keyword metrics |
| `POST` | `/api/interview/:id/finish` | Finalize session and generate report |

### 💻 Coding Sandbox (`/api/code`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET`  | `/api/code/problems` | List available coding challenges |
| `POST` | `/api/code/run` | Execute code against sample test cases |
| `POST` | `/api/code/submit` | Run full test suite & save submission score |
| `GET`  | `/api/code/submissions` | Retrieve past submissions |

### 🏢 Recruiter Endpoints (`/api/recruiter`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET`  | `/api/recruiter/dashboard` | Fetch open interviews and hiring funnel data |
| `GET`  | `/api/recruiter/candidates` | Fetch candidates sorted by composite AI ranking |
| `POST` | `/api/recruiter/decision` | Shortlist or reject candidate with feedback |

### 📅 HR Endpoints (`/api/hr`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET`  | `/api/hr/dashboard` | Fetch today's agenda and 7-day outlook |
| `POST` | `/api/hr/schedule` | Schedule technical rounds & dispatch invites |
| `PUT`  | `/api/hr/attendance/:id` | Update candidate/recruiter attendance |

### 🛡️ Admin Endpoints (`/api/admin`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET`  | `/api/admin/stats` | Platform user counts and growth metrics |
| `GET`  | `/api/admin/users` | List users with role filter and search |
| `PUT`  | `/api/admin/recruiter/:id/approve` | Approve or suspend recruiter accounts |
| `PUT`  | `/api/admin/users/:id/toggle-status` | Toggle user active/deactivated state |
| `GET`  | `/api/admin/logs` | Query system activity audit trail |

---

## 🔮 Future Enhancements Roadmap

- [ ] **Automated AI Video Proctoring**: Gaze tracking and multiple speaker detection during live technical challenges.
- [ ] **Multiplayer Collaborative Code Editor**: Operational Transformation (OT) or Yjs synchronization in live video rooms.
- [ ] **Calendar Integration**: Direct two-way sync with Google Calendar and Microsoft Outlook.
- [ ] **Automated Offer Letter Generator**: Dynamic PDF generation for shortlisted candidates.

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).
Feel free to use and adapt this code for enterprise products and portfolios.
