const express = require('express');
const router = express.Router();
const {
  getDashboardStats,
  getAllUsers,
  approveRecruiter,
  toggleUserStatus,
  getActivityLogs,
} = require('../controllers/adminController');
const { protect } = require('../middleware/auth');
const { authorize } = require('../middleware/role');

router.use(protect);
router.use(authorize('admin'));

router.get('/stats', getDashboardStats);
router.get('/users', getAllUsers);
router.put('/recruiter/:id/approve', approveRecruiter);
router.put('/users/:id/toggle-status', toggleUserStatus);
router.get('/logs', getActivityLogs);

module.exports = router;
