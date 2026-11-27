const express = require('express');
const router = express.Router();
const {
  getHRDashboard,
  scheduleInterviewHR,
  updateAttendance,
} = require('../controllers/hrController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/role');

router.use(protect);
router.use(authorize('hr', 'admin'));

router.get('/dashboard', getHRDashboard);
router.post('/schedule', scheduleInterviewHR);
router.put('/attendance/:interviewId', updateAttendance);

module.exports = router;
