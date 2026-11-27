const express = require('express');
const router = express.Router();
const {
  getUserNotifications,
  markAsRead,
  markAllAsRead,
} = require('../controllers/notificationController');
const { protect } = require('../middleware/auth');

router.use(protect);

router.get('/', getUserNotifications);
// NOTE: read-all must come BEFORE /:id/read to prevent 'read-all' being treated as an ID param
router.put('/read-all', markAllAsRead);
router.put('/:id/read', markAsRead);

module.exports = router;
