const express = require('express');
const router = express.Router();
const {
  getProblems,
  runCode,
  submitCode,
  getUserSubmissions,
} = require('../controllers/codeController');
const { protect } = require('../middleware/auth');

router.get('/problems', protect, getProblems);
router.post('/run', protect, runCode);
router.post('/submit', protect, submitCode);
router.get('/submissions', protect, getUserSubmissions);

module.exports = router;
