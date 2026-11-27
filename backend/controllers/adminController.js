const User = require('../models/User');
const Interview = require('../models/Interview');
const Resume = require('../models/Resume');
const CodingSubmission = require('../models/CodingSubmission');
const ActivityLog = require('../models/ActivityLog');
const Notification = require('../models/Notification');
const { sendEmail } = require('../config/mailer');
const { sendLiveNotification } = require('../services/socketService');

// GET /api/admin/stats
const getDashboardStats = async (req, res, next) => {
  try {
    const totalUsers = await User.countDocuments();
    const totalCandidates = await User.countDocuments({ role: 'candidate' });
    const totalRecruiters = await User.countDocuments({ role: 'recruiter' });
    const pendingRecruiters = await User.countDocuments({ role: 'recruiter', isApproved: false });
    const totalHR = await User.countDocuments({ role: 'hr' });

    const totalInterviews = await Interview.countDocuments();
    const completedInterviews = await Interview.countDocuments({ status: 'completed' });
    const scheduledInterviews = await Interview.countDocuments({ status: 'scheduled' });

    const totalResumes = await Resume.countDocuments();
    const totalSubmissions = await CodingSubmission.countDocuments();

    // Chart.js data: User growth mockup/calculation by last 6 months
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const currentMonthIdx = new Date().getMonth();
    const last6Months = [];
    for (let i = 5; i >= 0; i--) {
      const idx = (currentMonthIdx - i + 12) % 12;
      last6Months.push(months[idx]);
    }

    const stats = {
      users: {
        total: totalUsers,
        candidates: totalCandidates,
        recruiters: totalRecruiters,
        pendingRecruiters,
        hr: totalHR,
      },
      interviews: {
        total: totalInterviews,
        completed: completedInterviews,
        scheduled: scheduledInterviews,
      },
      resumes: totalResumes,
      codingSubmissions: totalSubmissions,
      growthChart: {
        labels: last6Months,
        candidateGrowth: [0, 0, 0, 0, 0, totalCandidates],
        interviewGrowth: [0, 0, 0, 0, 0, totalInterviews],
      },
    };

    res.status(200).json({ success: true, stats });
  } catch (error) {
    next(error);
  }
};

// GET /api/admin/users
const getAllUsers = async (req, res, next) => {
  try {
    const { role, search, page = 1, limit = 20 } = req.query;

    const query = {};
    if (role && role !== 'all') {
      query.role = role;
    }
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ];
    }

    const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);
    const users = await User.find(query)
      .select('-password -otp -refreshToken')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit, 10));

    const total = await User.countDocuments(query);

    res.status(200).json({
      success: true,
      total,
      page: parseInt(page, 10),
      pages: Math.ceil(total / parseInt(limit, 10)),
      users,
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/admin/recruiter/:id/approve
const approveRecruiter = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { approved = true } = req.body;

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    user.isApproved = approved;
    await user.save();

    // Send email notification to recruiter
    if (approved) {
      await sendEmail({
        to: user.email,
        subject: '[Approved] Your Recruiter Account is Now Active - AI Interview Copilot',
        text: `Hello ${user.name},\n\nYour recruiter account on AI Interview Copilot has been verified and approved by the administrator. You now have full access to create interviews, review candidates, and access AI candidate rankings.\n\nLogin: http://localhost:5000/pages/login.html`,
      });

      const notif = await Notification.create({
        user: user._id,
        title: 'Account Approved!',
        message: 'Your recruiter account has been approved by the platform administrator.',
        type: 'success',
        link: '/pages/recruiter-dashboard.html',
      });
      sendLiveNotification(user._id.toString(), notif);
    }

    res.status(200).json({
      success: true,
      message: `Recruiter account ${approved ? 'approved' : 'suspended'} successfully.`,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        isApproved: user.isApproved,
      },
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/admin/users/:id/toggle-status
const toggleUserStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const user = await User.findById(id);

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    if (user.role === 'admin' && user._id.toString() === req.user._id.toString()) {
      return res.status(400).json({ success: false, message: 'You cannot deactivate your own admin account.' });
    }

    user.isActive = !user.isActive;
    await user.save();

    res.status(200).json({
      success: true,
      message: `User ${user.isActive ? 'activated' : 'deactivated'} successfully.`,
      isActive: user.isActive,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/admin/logs
const getActivityLogs = async (req, res, next) => {
  try {
    const { page = 1, limit = 30 } = req.query;
    const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10);

    const logs = await ActivityLog.find()
      .populate('user', 'name email role')
      .sort({ timestamp: -1 })
      .skip(skip)
      .limit(parseInt(limit, 10));

    const total = await ActivityLog.countDocuments();

    res.status(200).json({
      success: true,
      total,
      page: parseInt(page, 10),
      pages: Math.ceil(total / parseInt(limit, 10)),
      logs,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getDashboardStats,
  getAllUsers,
  approveRecruiter,
  toggleUserStatus,
  getActivityLogs,
};
