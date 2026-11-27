const express = require('express');
const router = express.Router();
const {
  startMockInterviewSession,
  getActiveMockSession,
  submitQuestionAnswer,
  skipQuestion,
  finishInterviewSession,
  getInterviewHistory,
  getInterviewById,
  updateInterviewStatus,
  createInterview,
  validateInterviewRoom,
  joinInterviewRoomByCandidate,
  getInterviewReport,
  updateHumanReview,
  evaluateAnswerLive,
  getQuestions,
  submitMockInterview,
} = require('../controllers/interviewController');
const { protect, optionalAuth, authorizeRoles } = require('../middleware/auth');

// Room Validation & Candidate Joining Flow
router.get('/validate/:roomId', optionalAuth, validateInterviewRoom);
router.post('/join-room', optionalAuth, joinInterviewRoomByCandidate);

// Mock Interview Session Flow
router.post('/start-mock', protect, startMockInterviewSession);
router.get('/active-mock', protect, getActiveMockSession);
router.post('/:id/answer', protect, submitQuestionAnswer);
router.post('/:id/skip', protect, skipQuestion);
router.post('/:id/finish', protect, finishInterviewSession);

// Interview History & Reports
router.get('/history', protect, getInterviewHistory);
router.get('/:id/report', protect, getInterviewReport);
router.put('/:id/review', protect, authorizeRoles('recruiter', 'hr', 'admin'), updateHumanReview);
router.get('/:id', protect, getInterviewById);
router.put('/:id/status', protect, updateInterviewStatus);

// Live & Scheduled Interviews (HR/Recruiter only)
router.post('/create', protect, authorizeRoles('recruiter', 'hr', 'admin'), createInterview);
router.post('/evaluate-live', protect, evaluateAnswerLive);

// Legacy routes for backwards compatibility
router.post('/questions', protect, getQuestions);
router.post('/submit-mock', protect, submitMockInterview);

module.exports = router;
