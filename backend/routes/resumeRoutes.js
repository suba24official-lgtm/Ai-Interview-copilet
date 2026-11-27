const express = require('express');
const router = express.Router();
const { uploadAndAnalyzeResume, getResumeAnalysis, rescanResume } = require('../controllers/resumeController');
const { protect } = require('../middleware/auth');
const { uploadResume } = require('../middleware/upload');

router.post('/upload', protect, uploadResume.single('resume'), uploadAndAnalyzeResume);
router.get('/analysis', protect, getResumeAnalysis);
router.post('/rescan', protect, rescanResume);

module.exports = router;
