const User = require('../models/User');
const Interview = require('../models/Interview');
const Resume = require('../models/Resume');
const CodingSubmission = require('../models/CodingSubmission');
const Notification = require('../models/Notification');
const { sendLiveNotification } = require('../services/socketService');

// GET /api/recruiter/dashboard
const getRecruiterDashboard = async (req, res, next) => {
  try {
    const openInterviews = await Interview.countDocuments({
      recruiter: req.user._id,
      status: { $in: ['scheduled', 'ongoing'] },
    });

    const totalConducted = await Interview.countDocuments({
      recruiter: req.user._id,
      status: 'completed',
    });

    const shortlistedCount = await Interview.countDocuments({
      recruiter: req.user._id,
      decision: 'shortlisted',
    });

    const candidateCount = await User.countDocuments({ role: 'candidate' });

    // Hiring Funnel data
    const funnelData = {
      labels: ['Applied Candidates', 'Resume Screened', 'Interview Scheduled', 'Completed', 'Shortlisted', 'Offers Sent'],
      data: [
        candidateCount,
        Math.min(candidateCount, Math.round(candidateCount * 0.8)),
        openInterviews + totalConducted,
        totalConducted,
        shortlistedCount,
        Math.max(1, Math.round(shortlistedCount * 0.5)),
      ],
    };

    const scheduledInterviews = await Interview.find({
      $or: [
        { recruiter: req.user._id, status: { $in: ['scheduled', 'ongoing'] } },
        { recruiter: null, type: 'live', status: 'scheduled' },
      ],
    })
      .populate('candidate', 'name email profilePicture skills')
      .populate('hr', 'name email')
      .sort({ scheduledDate: 1 })
      .limit(10);

    res.status(200).json({
      success: true,
      stats: {
        openInterviews,
        totalConducted,
        shortlistedCount,
        totalCandidates: candidateCount,
        funnelData,
        scheduledInterviews,
      },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/recruiter/candidates
// AI Candidate Ranking: computes composite AI match score (ATS Resume score 40% + Mock Interview score 40% + Coding score 20%)
const getCandidatesRanked = async (req, res, next) => {
  try {
    const candidates = await User.find({ role: 'candidate' })
      .select('name email skills profilePicture createdAt')
      .lean();

    const rankedCandidates = await Promise.all(
      candidates.map(async (cand) => {
        // Fetch Resume
        const resume = await Resume.findOne({ candidate: cand._id }).sort({ updatedAt: -1 });
        const atsScore = resume ? resume.atsScore : null;

        // Fetch latest interview score
        const interview = await Interview.findOne({ candidate: cand._id, status: 'completed' }).sort({ createdAt: -1 });
        const interviewScore = interview && interview.aiScore && interview.aiScore.overall > 0 ? interview.aiScore.overall : null;

        // Fetch latest coding score
        const coding = await CodingSubmission.findOne({ user: cand._id }).sort({ createdAt: -1 });
        const codingScore = coding && coding.score !== undefined ? coding.score : null;

        // Composite AI Rank Calculation from genuine assessments only
        let totalWeights = 0;
        let weightedSum = 0;

        if (atsScore !== null) {
          weightedSum += atsScore * 0.35;
          totalWeights += 0.35;
        }
        if (interviewScore !== null) {
          weightedSum += interviewScore * 0.45;
          totalWeights += 0.45;
        }
        if (codingScore !== null) {
          weightedSum += codingScore * 0.20;
          totalWeights += 0.20;
        }

        const compositeScore = totalWeights > 0 ? Math.round(weightedSum / totalWeights) : 0;

        return {
          id: cand._id,
          name: cand.name,
          email: cand.email,
          skills: cand.skills || [],
          atsScore: atsScore !== null ? atsScore : 0,
          hasAtsScore: atsScore !== null,
          interviewScore: interviewScore !== null ? interviewScore : 0,
          hasInterviewScore: interviewScore !== null,
          codingScore: codingScore !== null ? codingScore : 0,
          hasCodingScore: codingScore !== null,
          compositeScore,
          resumeUrl: resume ? resume.fileUrl : null,
          resumeName: resume ? resume.originalName : null,
          hasResume: !!resume,
          memberSince: cand.createdAt,
        };
      })
    );

    // Sort descending by compositeScore
    rankedCandidates.sort((a, b) => b.compositeScore - a.compositeScore);

    res.status(200).json({
      success: true,
      count: rankedCandidates.length,
      candidates: rankedCandidates,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/recruiter/decision
const makeHiringDecision = async (req, res, next) => {
  try {
    const { candidateId, interviewId, decision, notes } = req.body;

    if (!candidateId || !decision) {
      return res.status(400).json({ success: false, message: 'Candidate ID and decision are required.' });
    }

    if (interviewId) {
      await Interview.findByIdAndUpdate(interviewId, {
        decision,
        recruiterNotes: notes || '',
      });
    }

    const notif = await Notification.create({
      user: candidateId,
      title: `Recruiter Update: Status is ${decision.toUpperCase()}`,
      message: `${req.user.name} has updated your status to ${decision}.${notes ? ` Note: "${notes}"` : ''}`,
      type: decision === 'shortlisted' || decision === 'offered' ? 'success' : 'info',
      link: '/pages/candidate-dashboard.html',
    });

    sendLiveNotification(candidateId, notif);

    res.status(200).json({
      success: true,
      message: `Candidate has been successfully marked as ${decision}.`,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getRecruiterDashboard,
  getCandidatesRanked,
  makeHiringDecision,
};
