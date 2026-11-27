const express = require('express');
const router = express.Router();
const {
  getRecruiterDashboard,
  getCandidatesRanked,
  makeHiringDecision,
} = require('../controllers/recruiterController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/role');

router.use(protect);
router.use(authorize('recruiter', 'admin'));

router.get('/dashboard', getRecruiterDashboard);
router.get('/candidates', getCandidatesRanked);
router.post('/decision', makeHiringDecision);

module.exports = router;
