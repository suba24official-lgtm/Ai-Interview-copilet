const crypto = require('crypto');
const User = require('../models/User');
const Interview = require('../models/Interview');
const Notification = require('../models/Notification');
const { sendLiveNotification } = require('../services/socketService');

// GET /api/hr/dashboard
const getHRDashboard = async (req, res, next) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const todaysInterviews = await Interview.find({
      scheduledDate: { $gte: today, $lt: tomorrow },
    })
      .populate('candidate', 'name email')
      .populate('recruiter', 'name email');

    const pendingCount = await Interview.countDocuments({ status: 'scheduled' });
    const completedCount = await Interview.countDocuments({ status: 'completed' });
    const ongoingCount = await Interview.countDocuments({ status: 'ongoing' });

    // Next 7 days upcoming interviews
    const sevenDaysLater = new Date(today);
    sevenDaysLater.setDate(sevenDaysLater.getDate() + 7);

    const upcomingCalendar = await Interview.find({
      scheduledDate: { $gte: today, $lte: sevenDaysLater },
    })
      .populate('candidate', 'name email')
      .populate('recruiter', 'name email')
      .sort({ scheduledDate: 1 });

    res.status(200).json({
      success: true,
      stats: {
        todaysCount: todaysInterviews.length,
        pendingCount,
        completedCount,
        ongoingCount,
        todaysInterviews,
        upcomingCalendar,
      },
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/hr/schedule
const scheduleInterviewHR = async (req, res, next) => {
  try {
    const { title, candidateEmail, recruiterEmail, scheduledDate, durationMinutes, roleCategory } = req.body;

    if (!candidateEmail || !scheduledDate) {
      return res.status(400).json({ success: false, message: 'Candidate email and scheduled date are required.' });
    }

    const candidate = await User.findOne({ email: candidateEmail.toLowerCase().trim() });
    if (!candidate) {
      return res.status(404).json({ success: false, message: `No registered candidate found with email "${candidateEmail}".` });
    }

    let recruiter = null;
    if (recruiterEmail) {
      recruiter = await User.findOne({ email: recruiterEmail.toLowerCase().trim() });
    }

    const roomId = 'room_' + crypto.randomBytes(6).toString('hex');

    const interview = await Interview.create({
      candidate: candidate._id,
      recruiter: recruiter ? recruiter._id : null,
      hr: req.user._id,
      title: title || `${roleCategory || 'Software Engineering'} Technical Interview`,
      roleCategory: roleCategory || 'Full Stack Developer',
      scheduledDate: new Date(scheduledDate),
      durationMinutes: durationMinutes || 45,
      type: 'live',
      roomId,
      status: 'scheduled',
    });

    // Notify candidate
    const candNotif = await Notification.create({
      user: candidate._id,
      title: 'Interview Scheduled by HR',
      message: `Your interview "${interview.title}" is confirmed for ${new Date(scheduledDate).toLocaleString()}. Room link generated.`,
      type: 'interview',
      link: `/pages/live-interview.html?room=${roomId}`,
    });
    sendLiveNotification(candidate._id.toString(), candNotif);

    // Notify recruiter if assigned
    if (recruiter) {
      const recNotif = await Notification.create({
        user: recruiter._id,
        title: 'New Interview Assigned by HR',
        message: `You have an interview with candidate ${candidate.name} scheduled for ${new Date(scheduledDate).toLocaleString()}.`,
        type: 'interview',
        link: `/pages/live-interview.html?room=${roomId}`,
      });
      sendLiveNotification(recruiter._id.toString(), recNotif);
    }

    res.status(201).json({
      success: true,
      message: 'Interview scheduled and invitations dispatched.',
      interview,
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/hr/attendance/:interviewId
const updateAttendance = async (req, res, next) => {
  try {
    const { interviewId } = req.params;
    const { candidateJoined, recruiterJoined } = req.body;

    const interview = await Interview.findById(interviewId);
    if (!interview) {
      return res.status(404).json({ success: false, message: 'Interview not found.' });
    }

    if (candidateJoined !== undefined) interview.attendance.candidateJoined = candidateJoined;
    if (recruiterJoined !== undefined) interview.attendance.recruiterJoined = recruiterJoined;
    if (candidateJoined && !interview.attendance.joinedAt) {
      interview.attendance.joinedAt = new Date();
    }

    await interview.save();

    res.status(200).json({
      success: true,
      attendance: interview.attendance,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getHRDashboard,
  scheduleInterviewHR,
  updateAttendance,
};
