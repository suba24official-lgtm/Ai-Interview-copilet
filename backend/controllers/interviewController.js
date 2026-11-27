const crypto = require('crypto');
const Interview = require('../models/Interview');
const Resume = require('../models/Resume');
const User = require('../models/User');
const CodingSubmission = require('../models/CodingSubmission');
const Notification = require('../models/Notification');
const {
  generatePersonalizedInterviewQuestions,
  evaluateCandidateAnswer,
} = require('../services/aiService');
const { analyzeSpeech } = require('../services/speechAnalysisService');
const { sendLiveNotification } = require('../services/socketService');
const { logActivity } = require('../utils/logger');

// POST /api/interview/start-mock
// Starts a personalized, DB-persisted mock interview session
const startMockInterviewSession = async (req, res, next) => {
  try {
    const {
      targetRole = 'Full Stack Developer',
      experienceLevel = 'Entry Level / Fresher',
      difficulty = 'Medium',
      totalQuestions = 5,
      jobDescription = '',
    } = req.body;

    const questionCount = Math.max(1, parseInt(totalQuestions, 10) || 5);

    // 1. Fetch candidate's actual resume from MongoDB
    const resume = await Resume.findOne({ candidate: req.user._id }).sort({ updatedAt: -1 });

    // 2. Generate personalized questions from actual resume + target role + JD
    const questions = await generatePersonalizedInterviewQuestions({
      resume,
      targetRole,
      jobDescription,
      experienceLevel,
      difficulty,
      totalQuestions: questionCount,
    });

    // 3. Persist session in MongoDB
    const interview = await Interview.create({
      candidate: req.user._id,
      resume: resume ? resume._id : null,
      title: `${targetRole} AI Mock Interview`,
      targetRole,
      roleCategory: targetRole,
      jobDescription: (jobDescription || '').trim(),
      experienceLevel,
      difficulty,
      type: 'mock',
      totalQuestions: questions.length,
      answeredCount: 0,
      unansweredCount: questions.length,
      completionPercentage: 0,
      status: 'in_progress',
      questions,
      aiScore: {
        overall: 0,
        technical: 0,
        communication: 0,
        confidence: 0,
        relevance: 0,
        problemSolving: 0,
        scoreBasisCount: 0,
        evaluationEngine: 'Deterministic Rule Engine',
      },
    });

    await logActivity({
      userId: req.user._id,
      role: req.user.role,
      action: 'MOCK_INTERVIEW_STARTED',
      details: `Started ${questions.length}-question mock session for role "${targetRole}" (Resume: ${resume ? resume.originalName : 'None'}).`,
      ip: req.ip,
    });

    res.status(201).json({
      success: true,
      message: 'Personalized interview session initialized.',
      interviewId: interview._id,
      interview: {
        _id: interview._id,
        targetRole: interview.targetRole,
        experienceLevel: interview.experienceLevel,
        difficulty: interview.difficulty,
        totalQuestions: interview.totalQuestions,
        answeredCount: interview.answeredCount,
        unansweredCount: interview.unansweredCount,
        completionPercentage: interview.completionPercentage,
        status: interview.status,
        hasResume: Boolean(resume),
        resumeName: resume ? resume.originalName : null,
        questions: interview.questions,
      },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/interview/active-mock
// Refresh-safe: loads the current in-progress mock session for the logged-in user
const getActiveMockSession = async (req, res, next) => {
  try {
    const interview = await Interview.findOne({
      candidate: req.user._id,
      type: 'mock',
      status: 'in_progress',
    })
      .populate('resume', 'originalName atsScore extractedSkills projects')
      .sort({ updatedAt: -1 });

    if (!interview) {
      return res.status(200).json({
        success: true,
        hasActive: false,
        message: 'No in-progress interview session found.',
      });
    }

    res.status(200).json({
      success: true,
      hasActive: true,
      interview: {
        _id: interview._id,
        title: interview.title,
        targetRole: interview.targetRole,
        experienceLevel: interview.experienceLevel,
        difficulty: interview.difficulty,
        totalQuestions: interview.totalQuestions,
        answeredCount: interview.answeredCount,
        unansweredCount: interview.unansweredCount,
        completionPercentage: interview.completionPercentage,
        status: interview.status,
        resume: interview.resume,
        questions: interview.questions,
        aiScore: interview.aiScore,
        updatedAt: interview.updatedAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/interview/:id/answer
// Submit answer for an individual question with duplicate protection & backend recalculation
const submitQuestionAnswer = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { questionId, candidateAnswer, durationSeconds } = req.body;

    if (!questionId) {
      return res.status(400).json({ success: false, message: 'Question ID is required.' });
    }

    const interview = await Interview.findById(id);
    if (!interview) {
      return res.status(404).json({ success: false, message: 'Interview session not found.' });
    }

    // Ownership check
    if (interview.candidate.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Access denied: You do not own this interview session.',
      });
    }

    // Find the specific question by questionId
    const qIndex = interview.questions.findIndex(
      (q) => q.questionId === questionId || q._id.toString() === questionId
    );

    if (qIndex === -1) {
      return res.status(404).json({ success: false, message: 'Question not found in this session.' });
    }

    const targetQuestion = interview.questions[qIndex];
    const answerText = (candidateAnswer || '').trim();

    // Real evaluation of user answer
    const evalResult = await evaluateCandidateAnswer({
      question: targetQuestion.questionText || targetQuestion.question,
      candidateAnswer: answerText,
      expectedKeywords: targetQuestion.expectedKeywords || [],
      roleCategory: interview.targetRole,
      durationSeconds: durationSeconds || 45,
    });

    const speechResult = analyzeSpeech(answerText, durationSeconds || 45);

    // Update question state (idempotent: updates existing, preventing duplicates)
    targetQuestion.answered = Boolean(answerText.length >= 3);
    targetQuestion.candidateAnswer = answerText || null;
    targetQuestion.durationSeconds = durationSeconds || 30;
    targetQuestion.score = targetQuestion.answered ? evalResult.score : null;
    targetQuestion.technicalScore = targetQuestion.answered ? evalResult.technicalScore : null;
    targetQuestion.communicationScore = targetQuestion.answered ? evalResult.communicationScore : null;
    targetQuestion.confidenceScore = targetQuestion.answered ? evalResult.confidenceScore : null;
    targetQuestion.relevanceScore = targetQuestion.answered ? evalResult.relevanceScore : null;
    targetQuestion.feedback = evalResult.feedback;
    targetQuestion.strengths = evalResult.strengths;
    targetQuestion.weaknesses = evalResult.weaknesses;
    targetQuestion.missingConcepts = evalResult.missingConcepts;
    targetQuestion.improvementSuggestions = evalResult.improvementSuggestions;
    targetQuestion.answeredAt = new Date();

    // Recalculate authoritative backend session metrics
    const answeredList = interview.questions.filter((q) => q.answered && q.score !== null);
    const answeredCount = answeredList.length;
    const totalQuestions = interview.totalQuestions || interview.questions.length;
    const unansweredCount = Math.max(0, totalQuestions - answeredCount);
    const completionPercentage = Math.round((answeredCount / totalQuestions) * 100);

    let avgOverall = 0;
    let avgTech = 0;
    let avgComm = 0;
    let avgConf = 0;
    let avgRelevance = 0;

    if (answeredCount > 0) {
      avgOverall = Math.round(answeredList.reduce((s, q) => s + (q.score || 0), 0) / answeredCount);
      avgTech = Math.round(answeredList.reduce((s, q) => s + (q.technicalScore || q.score || 0), 0) / answeredCount);
      avgComm = Math.round(answeredList.reduce((s, q) => s + (q.communicationScore || q.score || 0), 0) / answeredCount);
      avgConf = Math.round(answeredList.reduce((s, q) => s + (q.confidenceScore || 70), 0) / answeredCount);
      avgRelevance = Math.round(answeredList.reduce((s, q) => s + (q.relevanceScore || q.score || 0), 0) / answeredCount);
    }

    interview.answeredCount = answeredCount;
    interview.unansweredCount = unansweredCount;
    interview.completionPercentage = completionPercentage;
    interview.aiScore = {
      overall: avgOverall,
      technical: avgTech,
      communication: avgComm,
      confidence: avgConf,
      relevance: avgRelevance,
      problemSolving: Math.round((avgTech + avgRelevance) / 2),
      scoreBasisCount: answeredCount,
      evaluationEngine: 'Deterministic Rule Engine',
    };

    // Status: Completed ONLY when ALL questions are answered!
    if (answeredCount === totalQuestions) {
      interview.status = 'completed';
    } else {
      interview.status = 'in_progress';
    }

    await interview.save();

    res.status(200).json({
      success: true,
      message: 'Answer evaluated and recorded.',
      questionEvaluation: {
        questionId: targetQuestion.questionId,
        score: targetQuestion.score,
        technicalScore: targetQuestion.technicalScore,
        relevanceScore: targetQuestion.relevanceScore,
        communicationScore: targetQuestion.communicationScore,
        confidenceScore: targetQuestion.confidenceScore,
        feedback: targetQuestion.feedback,
        strengths: targetQuestion.strengths,
        weaknesses: targetQuestion.weaknesses,
        missingConcepts: targetQuestion.missingConcepts,
        improvementSuggestions: targetQuestion.improvementSuggestions,
        speechPaceWpm: speechResult.speakingSpeedWpm,
        fillerWordsCount: speechResult.fillerWordsCount,
      },
      sessionMetrics: {
        totalQuestions,
        answeredCount,
        unansweredCount,
        completionPercentage,
        overallScore: avgOverall,
        scoreBasisCount: answeredCount,
        status: interview.status,
      },
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/interview/:id/skip
// Explicitly skips a question without giving fake score
const skipQuestion = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { questionId } = req.body;

    const interview = await Interview.findById(id);
    if (!interview) {
      return res.status(404).json({ success: false, message: 'Interview session not found.' });
    }

    if (interview.candidate.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    const q = interview.questions.find((item) => item.questionId === questionId);
    if (q) {
      q.answered = false;
      q.candidateAnswer = null;
      q.score = null;
      q.feedback = 'Question was skipped by candidate.';
    }

    await interview.save();

    res.status(200).json({
      success: true,
      message: 'Question marked as skipped.',
      sessionMetrics: {
        totalQuestions: interview.totalQuestions,
        answeredCount: interview.answeredCount,
        unansweredCount: interview.unansweredCount,
        completionPercentage: interview.completionPercentage,
        overallScore: interview.aiScore.overall,
        status: interview.status,
      },
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/interview/:id/finish
// Finish or pause mock interview session (authoritative report generation)
const finishInterviewSession = async (req, res, next) => {
  try {
    const { id } = req.params;
    const interview = await Interview.findById(id).populate('resume', 'originalName fileUrl');

    if (!interview) {
      return res.status(404).json({ success: false, message: 'Interview session not found.' });
    }

    if (interview.candidate.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    const answeredList = interview.questions.filter((q) => q.answered && q.score !== null);
    const answeredCount = answeredList.length;
    const totalQuestions = interview.totalQuestions || interview.questions.length;
    const unansweredCount = Math.max(0, totalQuestions - answeredCount);
    const completionPercentage = Math.round((answeredCount / totalQuestions) * 100);

    let avgOverall = 0;
    let avgTech = 0;
    let avgComm = 0;
    let avgConf = 0;
    let avgRelevance = 0;

    if (answeredCount > 0) {
      avgOverall = Math.round(answeredList.reduce((s, q) => s + (q.score || 0), 0) / answeredCount);
      avgTech = Math.round(answeredList.reduce((s, q) => s + (q.technicalScore || q.score || 0), 0) / answeredCount);
      avgComm = Math.round(answeredList.reduce((s, q) => s + (q.communicationScore || q.score || 0), 0) / answeredCount);
      avgConf = Math.round(answeredList.reduce((s, q) => s + (q.confidenceScore || 70), 0) / answeredCount);
      avgRelevance = Math.round(answeredList.reduce((s, q) => s + (q.relevanceScore || q.score || 0), 0) / answeredCount);
    }

    interview.answeredCount = answeredCount;
    interview.unansweredCount = unansweredCount;
    interview.completionPercentage = completionPercentage;
    interview.aiScore = {
      overall: avgOverall,
      technical: avgTech,
      communication: avgComm,
      confidence: avgConf,
      relevance: avgRelevance,
      problemSolving: Math.round((avgTech + avgRelevance) / 2),
      scoreBasisCount: answeredCount,
      evaluationEngine: 'Deterministic Rule Engine',
    };

    // If all questions are answered, mark completed. If partial, status is in_progress / incomplete.
    if (answeredCount === totalQuestions && totalQuestions > 0) {
      interview.status = 'completed';
    } else {
      interview.status = 'in_progress';
    }

    await interview.save();

    await logActivity({
      userId: req.user._id,
      role: req.user.role,
      action: interview.status === 'completed' ? 'MOCK_INTERVIEW_COMPLETED' : 'MOCK_INTERVIEW_SAVED_PARTIAL',
      details: `Session ${interview.status}: ${answeredCount}/${totalQuestions} answered (${completionPercentage}%). Overall Score: ${avgOverall}%.`,
      ip: req.ip,
    });

    res.status(200).json({
      success: true,
      report: {
        interviewId: interview._id,
        title: interview.title,
        targetRole: interview.targetRole,
        experienceLevel: interview.experienceLevel,
        difficulty: interview.difficulty,
        status: interview.status,
        statusDisplay: interview.status === 'completed' ? 'Completed' : 'Incomplete',
        totalQuestions,
        answeredCount,
        unansweredCount,
        completionPercentage,
        overallScore: avgOverall,
        scoreNotice: `Score is calculated from ${answeredCount} answered question${answeredCount === 1 ? '' : 's'}.`,
        scores: interview.aiScore,
        resume: interview.resume,
        questions: interview.questions,
        createdAt: interview.createdAt,
        updatedAt: interview.updatedAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/interview/history
// Returns candidate's own interview history with accurate real calculations
const getInterviewHistory = async (req, res, next) => {
  try {
    let query = {};
    if (req.user.role === 'candidate') {
      query.candidate = req.user._id;
    } else if (req.user.role === 'recruiter') {
      query.recruiter = req.user._id;
    } else if (req.user.role === 'hr') {
      query.hr = req.user._id;
    }

    const interviews = await Interview.find(query)
      .populate('candidate', 'name email profilePicture')
      .populate('recruiter', 'name email company')
      .populate('resume', 'originalName')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: interviews.length,
      interviews,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/interview/:id
// Strict IDOR authorization: user can only view their own interview unless recruiter/hr/admin
const getInterviewById = async (req, res, next) => {
  try {
    const { id } = req.params;
    let query = {};

    if (id.startsWith('room_')) {
      query.roomId = id;
    } else {
      query._id = id;
    }

    const interview = await Interview.findOne(query)
      .populate('candidate', 'name email profilePicture')
      .populate('recruiter', 'name email company')
      .populate('hr', 'name email')
      .populate('resume', 'originalName fileUrl');

    if (!interview) {
      return res.status(404).json({ success: false, message: 'Interview session not found.' });
    }

    // Strict authorization
    let isOwner =
      interview.candidate && interview.candidate._id.toString() === req.user._id.toString();
    let isRecruiter =
      interview.recruiter && interview.recruiter._id.toString() === req.user._id.toString();
    let isHR =
      interview.hr && interview.hr._id.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    // If candidate visits an unassigned scheduled/live interview, assign candidate
    if (!interview.candidate && req.user.role === 'candidate') {
      interview.candidate = req.user._id;
      await interview.save();
      isOwner = true;
    }

    // If recruiter visits an unassigned scheduled interview, assign recruiter
    if (!interview.recruiter && req.user.role === 'recruiter') {
      interview.recruiter = req.user._id;
      await interview.save();
      isRecruiter = true;
    }

    // If HR visits an unassigned scheduled interview, assign HR
    if (!interview.hr && req.user.role === 'hr') {
      interview.hr = req.user._id;
      await interview.save();
      isHR = true;
    }

    if (!isOwner && !isRecruiter && !isHR && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Access denied: You are not authorized to view this interview session.',
      });
    }

    res.status(200).json({
      success: true,
      interview,
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/interview/:id/status
const updateInterviewStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, decision, recruiterNotes } = req.body;

    const interview = await Interview.findById(id);
    if (!interview) {
      return res.status(404).json({ success: false, message: 'Interview not found.' });
    }

    const isAuthorized =
      (interview.candidate && interview.candidate.toString() === req.user._id.toString()) ||
      (interview.recruiter && interview.recruiter.toString() === req.user._id.toString()) ||
      (interview.hr && interview.hr.toString() === req.user._id.toString()) ||
      req.user.role === 'admin';

    if (!isAuthorized) {
      return res.status(403).json({
        success: false,
        message: 'Access denied: You are not authorized to update this session.',
      });
    }

    if (status) interview.status = status;
    if (decision) interview.decision = decision;
    if (recruiterNotes) interview.recruiterNotes = recruiterNotes;

    await interview.save();

    if (interview.candidate && decision && decision !== 'pending') {
      const notif = await Notification.create({
        user: interview.candidate,
        title: `Interview Update: ${decision.toUpperCase()}`,
        message: `Your interview status for "${interview.title}" has been marked as: ${decision}.`,
        type: decision === 'shortlisted' || decision === 'offered' ? 'success' : 'info',
        link: '/pages/candidate-dashboard.html',
      });
      sendLiveNotification(interview.candidate.toString(), notif);
    }

    res.status(200).json({
      success: true,
      message: 'Interview updated successfully.',
      interview,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/interview/create
// For HR / Recruiter scheduled or instant live interview rooms
const createInterview = async (req, res, next) => {
  try {
    // Only HR, Recruiter, and Admin roles can create interview rooms
    if (req.user.role !== 'recruiter' && req.user.role !== 'hr' && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Access denied: Only HR and Recruiters are authorized to create live interview rooms.',
      });
    }

    const { title, roleCategory, experienceLevel, scheduledDate, durationMinutes, candidateEmail } = req.body;

    const roomId = 'room_' + crypto.randomBytes(6).toString('hex');
    let candidateId = null;
    let recruiterId = req.user.role === 'recruiter' ? req.user._id : null;
    let hrId = req.user.role === 'hr' ? req.user._id : null;

    if (candidateEmail) {
      const candidateUser = await User.findOne({ email: candidateEmail.toLowerCase().trim() });
      if (candidateUser) {
        candidateId = candidateUser._id;
        const notif = await Notification.create({
          user: candidateUser._id,
          title: 'New Interview Scheduled!',
          message: `${req.user.name} scheduled a "${title || 'Live Interview'}" interview session.`,
          type: 'interview',
          link: `/pages/live-interview.html?room=${roomId}`,
        });
        sendLiveNotification(candidateUser._id.toString(), notif);
      }
    }

    const interview = await Interview.create({
      candidate: candidateId,
      recruiter: recruiterId,
      hr: hrId,
      title: title || `${roleCategory || 'Live Technical'} Interview`,
      roleCategory: roleCategory || 'Full Stack Developer',
      targetRole: roleCategory || 'Full Stack Developer',
      experienceLevel: experienceLevel || 'Entry Level / Fresher',
      type: 'live',
      scheduledDate: scheduledDate ? new Date(scheduledDate) : new Date(),
      durationMinutes: durationMinutes || 45,
      roomId,
      status: 'scheduled',
    });

    await logActivity({
      userId: req.user._id,
      role: req.user.role,
      action: 'INTERVIEW_CREATED',
      details: `Created interview ${interview.title} with room ${roomId}`,
      ip: req.ip,
    });

    res.status(201).json({
      success: true,
      message: 'Interview session created successfully.',
      interview,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/interview/validate/:roomId
// Validate room existence, status, and role accessibility before candidate joins
const validateInterviewRoom = async (req, res, next) => {
  try {
    const { roomId } = req.params;
    if (!roomId) {
      return res.status(400).json({ success: false, valid: false, message: 'Room ID is required.' });
    }

    const interview = await Interview.findOne({ roomId })
      .populate('recruiter', 'name company email')
      .populate('hr', 'name email')
      .populate('candidate', 'name email');

    if (!interview) {
      return res.status(404).json({
        success: false,
        valid: false,
        message: 'Interview room not found. Please verify the Room ID or invitation link with your interviewer.',
      });
    }

    if (interview.status === 'completed' || interview.status === 'cancelled' || interview.status === 'abandoned') {
      return res.status(400).json({
        success: false,
        valid: false,
        message: `This interview session is closed (Status: ${interview.status}).`,
        status: interview.status,
      });
    }

    const interviewerName = interview.recruiter?.name || interview.hr?.name || 'Assigned Interviewer';

    res.status(200).json({
      success: true,
      valid: true,
      interview: {
        roomId: interview.roomId,
        title: interview.title,
        roleCategory: interview.roleCategory,
        status: interview.status,
        durationMinutes: interview.durationMinutes,
        interviewerName,
        candidateName: interview.candidateName || interview.candidate?.name || '',
        candidateEmail: interview.candidateEmail || interview.candidate?.email || '',
      },
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/interview/join-room
// Candidate joins with Candidate Name and Candidate Email
const joinInterviewRoomByCandidate = async (req, res, next) => {
  try {
    const { roomId, candidateName, candidateEmail } = req.body;
    if (!roomId) {
      return res.status(400).json({ success: false, message: 'Room ID is required.' });
    }

    const interview = await Interview.findOne({ roomId });
    if (!interview) {
      return res.status(404).json({ success: false, message: 'Interview room not found.' });
    }

    if (interview.status === 'completed' || interview.status === 'cancelled') {
      return res.status(400).json({ success: false, message: `Interview room is ${interview.status}.` });
    }

    if (candidateName) interview.candidateName = candidateName.trim();
    if (candidateEmail) interview.candidateEmail = candidateEmail.trim().toLowerCase();

    // Link candidate user if logged in
    if (req.user && req.user.role === 'candidate') {
      interview.candidate = req.user._id;
      if (!interview.candidateName) interview.candidateName = req.user.name;
      if (!interview.candidateEmail) interview.candidateEmail = req.user.email;
    } else if (candidateEmail) {
      const existingUser = await User.findOne({ email: candidateEmail.trim().toLowerCase() });
      if (existingUser) {
        interview.candidate = existingUser._id;
      }
    }

    if (!interview.attendance) interview.attendance = {};
    interview.attendance.candidateJoined = true;
    interview.attendance.joinedAt = interview.attendance.joinedAt || new Date();

    if (interview.status === 'scheduled') {
      interview.status = 'ongoing';
    }

    await interview.save();

    res.status(200).json({
      success: true,
      message: 'Joined interview room successfully.',
      interview: {
        roomId: interview.roomId,
        title: interview.title,
        roleCategory: interview.roleCategory,
        status: interview.status,
        candidateName: interview.candidateName,
        candidateEmail: interview.candidateEmail,
      },
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/interview/evaluate-live
const evaluateAnswerLive = async (req, res, next) => {
  try {
    const { question, candidateAnswer, expectedKeywords, durationSeconds } = req.body;

    const evalResult = await evaluateCandidateAnswer({
      question,
      candidateAnswer,
      expectedKeywords: expectedKeywords || [],
      durationSeconds: durationSeconds || 45,
    });

    const speechResult = analyzeSpeech(candidateAnswer, durationSeconds || 60);

    res.status(200).json({
      success: true,
      evaluation: evalResult,
      speechAnalysis: speechResult,
    });
  } catch (error) {
    next(error);
  }
};

// Legacy support: POST /api/interview/questions
const getQuestions = async (req, res, next) => {
  try {
    const { roleCategory, experienceLevel, skills } = req.body;
    const resume = await Resume.findOne({ candidate: req.user._id });
    const questions = await generatePersonalizedInterviewQuestions({
      resume,
      targetRole: roleCategory || 'Full Stack Developer',
      experienceLevel,
      totalQuestions: 5,
    });

    res.status(200).json({
      success: true,
      roleCategory,
      count: questions.length,
      questions,
    });
  } catch (error) {
    next(error);
  }
};

// Legacy support: POST /api/interview/submit-mock
const submitMockInterview = async (req, res, next) => {
  try {
    const { interviewId, roleCategory, experienceLevel, answers } = req.body;

    if (!answers || !Array.isArray(answers) || answers.length === 0) {
      return res.status(400).json({ success: false, message: 'Please provide question answers to evaluate.' });
    }

    const processedQuestions = [];
    let totalScore = 0;
    let totalTech = 0;
    let totalComm = 0;
    let totalConf = 0;
    let totalFillers = 0;
    let totalWords = 0;
    const allImprovementTips = new Set();
    const allGrammarTips = new Set();
    let combinedTranscript = '';

    for (let i = 0; i < answers.length; i++) {
      const item = answers[i];
      const { question, category, expectedKeywords, candidateAnswer, durationSeconds } = item;

      const evalResult = await evaluateCandidateAnswer({
        question,
        candidateAnswer,
        expectedKeywords: expectedKeywords || [],
        roleCategory,
      });

      const speechResult = analyzeSpeech(candidateAnswer, durationSeconds || 45);

      totalScore += evalResult.score;
      totalTech += evalResult.technicalScore;
      totalComm += evalResult.communicationScore;
      totalConf += evalResult.confidenceScore;
      totalFillers += speechResult.fillerWordsCount;
      totalWords += speechResult.wordCount;
      combinedTranscript += `\nQ: ${question}\nA: ${candidateAnswer}\n`;

      (evalResult.tips || []).forEach((t) => allImprovementTips.add(t));
      (evalResult.grammarSuggestions || []).forEach((g) => allGrammarTips.add(g));
      (speechResult.improvementTips || []).forEach((t) => allImprovementTips.add(t));

      processedQuestions.push({
        questionId: `q_${Date.now()}_${i + 1}`,
        questionText: question,
        question,
        category: category || 'Technical',
        expectedKeywords: expectedKeywords || [],
        answered: true,
        candidateAnswer,
        score: evalResult.score,
        technicalScore: evalResult.technicalScore,
        communicationScore: evalResult.communicationScore,
        confidenceScore: evalResult.confidenceScore,
        relevanceScore: evalResult.relevanceScore,
        feedback: evalResult.feedback,
      });
    }

    const count = answers.length;
    const avgScore = Math.round(totalScore / count);
    const avgTech = Math.round(totalTech / count);
    const avgComm = Math.round(totalComm / count);
    const avgConf = Math.round(totalConf / count);
    const avgProblem = Math.round((avgTech + avgConf) / 2);
    const avgWpm = Math.round(totalWords / Math.max(count * 0.75, 1));

    const aiScore = {
      overall: avgScore,
      technical: avgTech,
      communication: avgComm,
      confidence: avgConf,
      problemSolving: avgProblem,
      scoreBasisCount: count,
    };

    const aiMetrics = {
      fillerWordsCount: totalFillers,
      speakingSpeedWpm: avgWpm,
      transcript: combinedTranscript,
      grammarSuggestions: Array.from(allGrammarTips),
      improvementTips: Array.from(allImprovementTips),
      strengths: [
        avgTech >= 75 ? 'Strong technical grasp and knowledge of industry practices' : 'Structured basic explanations',
        avgComm >= 75 ? 'Clear and articulate communication flow' : 'Good conversational tone',
        avgConf >= 75 ? 'Assertive problem-solving demeanor' : 'Receptive to complex problem scenarios',
      ],
      weaknesses: [
        totalFillers > 6 ? 'Excessive filler words under pressure' : 'Could incorporate more architecture trade-off discussions',
        avgTech < 70 ? 'Deep-dive technical mechanisms could be expanded' : 'Opportunity to provide quantifiable metrics from past projects',
      ],
    };

    let interview = null;
    if (interviewId) {
      interview = await Interview.findById(interviewId);
    }

    if (interview) {
      interview.status = 'completed';
      interview.questions = processedQuestions;
      interview.totalQuestions = processedQuestions.length;
      interview.answeredCount = processedQuestions.length;
      interview.unansweredCount = 0;
      interview.completionPercentage = 100;
      interview.aiScore = aiScore;
      interview.aiMetrics = aiMetrics;
      await interview.save();
    } else {
      interview = await Interview.create({
        candidate: req.user._id,
        title: `${roleCategory || 'Full Stack'} Mock Interview Session`,
        roleCategory: roleCategory || 'Full Stack Developer',
        targetRole: roleCategory || 'Full Stack Developer',
        experienceLevel: experienceLevel || 'Entry Level / Fresher',
        type: 'mock',
        status: 'completed',
        totalQuestions: processedQuestions.length,
        answeredCount: processedQuestions.length,
        unansweredCount: 0,
        completionPercentage: 100,
        questions: processedQuestions,
        aiScore,
        aiMetrics,
      });
    }

    res.status(200).json({
      success: true,
      message: 'Mock interview evaluation generated successfully.',
      interviewId: interview._id,
      aiScore,
      aiMetrics,
      questions: processedQuestions,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/interview/:id/report
// Generates or retrieves the complete structured interview performance report
const getInterviewReport = async (req, res, next) => {
  try {
    const { id } = req.params;
    let query = {};
    if (id.startsWith('room_')) {
      query.roomId = id;
    } else {
      query._id = id;
    }

    const interview = await Interview.findOne(query)
      .populate('candidate', 'name email profilePicture skills')
      .populate('recruiter', 'name email company')
      .populate('hr', 'name email')
      .populate('resume', 'originalName extractedSkills atsScore projects education');

    if (!interview) {
      return res.status(404).json({ success: false, message: 'Interview session not found.' });
    }

    // Authorization check
    const isOwner = interview.candidate && interview.candidate._id.toString() === req.user._id.toString();
    const isRecruiter = interview.recruiter && interview.recruiter._id.toString() === req.user._id.toString();
    const isHR = interview.hr && interview.hr._id.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isRecruiter && !isHR && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Access denied: You are not authorized to view this interview report.',
      });
    }

    // Retrieve genuine coding submissions linked to this interview or candidate
    const codingQuery = {
      $or: [{ interview: interview._id }],
    };
    if (interview.candidate) {
      codingQuery.$or.push({ user: interview.candidate._id });
    }

    const codingSubmissions = await CodingSubmission.find(codingQuery)
      .sort({ createdAt: -1 })
      .limit(6);

    // Compute metrics
    const answeredQuestions = (interview.questions || []).filter((q) => q.candidateAnswer && q.candidateAnswer.trim().length > 0);
    const avgTechnical = answeredQuestions.length > 0
      ? Math.round(answeredQuestions.reduce((acc, q) => acc + (q.technicalScore || 0), 0) / answeredQuestions.length)
      : (interview.aiScore?.technical || 0);

    const avgRelevance = answeredQuestions.length > 0
      ? Math.round(answeredQuestions.reduce((acc, q) => acc + (q.relevanceScore || 0), 0) / answeredQuestions.length)
      : (interview.aiScore?.relevance || 0);

    const avgCommunication = answeredQuestions.length > 0
      ? Math.round(answeredQuestions.reduce((acc, q) => acc + (q.communicationScore || 0), 0) / answeredQuestions.length)
      : (interview.aiScore?.communication || 0);

    const overallAiScore = interview.aiScore?.overall || Math.round((avgTechnical * 0.45) + (avgRelevance * 0.3) + (avgCommunication * 0.25));

    const skillsDemonstrated = new Set();
    const areasForImprovement = new Set();

    (interview.questions || []).forEach((q) => {
      (q.matchedKeywords || []).forEach((kw) => skillsDemonstrated.add(kw));
      (q.missingConcepts || []).forEach((kw) => areasForImprovement.add(kw));
    });

    if (interview.resume?.extractedSkills) {
      interview.resume.extractedSkills.slice(0, 8).forEach((s) => skillsDemonstrated.add(s));
    }

    const codingSummary = {
      totalSubmissions: codingSubmissions.length,
      passedSubmissions: codingSubmissions.filter((c) => c.status === 'passed').length,
      averageScore: codingSubmissions.length > 0
        ? Math.round(codingSubmissions.reduce((acc, c) => acc + (c.score || 0), 0) / codingSubmissions.length)
        : null,
      submissions: codingSubmissions.map((c) => ({
        problemId: c.problemId,
        problemTitle: c.problemTitle,
        language: c.language,
        score: c.score,
        testCasesPassed: c.testCasesPassed,
        totalTestCases: c.totalTestCases,
        status: c.status,
        submittedAt: c.createdAt,
      })),
    };

    const report = {
      interviewId: interview._id,
      roomId: interview.roomId,
      title: interview.title,
      roleCategory: interview.roleCategory,
      experienceLevel: interview.experienceLevel,
      type: interview.type,
      status: interview.status,
      scheduledDate: interview.scheduledDate,
      durationMinutes: interview.durationMinutes,
      candidate: {
        id: interview.candidate?._id,
        name: interview.candidateName || interview.candidate?.name || 'Candidate',
        email: interview.candidateEmail || interview.candidate?.email || 'N/A',
      },
      interviewer: {
        id: interview.recruiter?._id || interview.hr?._id,
        name: interview.recruiter?.name || interview.hr?.name || 'Assigned Interviewer',
        email: interview.recruiter?.email || interview.hr?.email || 'N/A',
        role: interview.recruiter ? 'Technical Recruiter' : interview.hr ? 'HR Manager' : 'Interviewer',
        company: interview.recruiter?.company || 'Organization',
      },
      attendance: interview.attendance,
      overallScore: overallAiScore,
      scoreMetrics: {
        technical: avgTechnical,
        relevance: avgRelevance,
        communication: avgCommunication,
        confidence: interview.aiScore?.confidence || 75,
        evaluationEngine: interview.aiScore?.evaluationEngine || 'AI Interview Copilot Evaluation Engine',
      },
      questions: (interview.questions || []).map((q, idx) => ({
        index: idx + 1,
        questionId: q.questionId,
        questionText: q.questionText,
        questionSource: q.questionSource,
        category: q.category,
        difficulty: q.difficulty,
        candidateAnswer: q.candidateAnswer || '',
        score: q.score || 0,
        technicalScore: q.technicalScore || 0,
        relevanceScore: q.relevanceScore || 0,
        feedback: q.feedback || '',
        strengths: q.strengths || [],
        weaknesses: q.weaknesses || [],
        matchedKeywords: q.matchedKeywords || [],
        missingConcepts: q.missingConcepts || [],
      })),
      codingAssessment: codingSummary,
      skillsDemonstrated: Array.from(skillsDemonstrated),
      areasForImprovement: Array.from(areasForImprovement),
      learningResources: [
        { topic: 'System Architecture & Best Practices', url: 'https://github.com/donnemartin/system-design-primer' },
        { topic: 'Clean Code & Patterns', url: 'https://refactoring.guru' },
        { topic: 'Algorithmic Problem Solving', url: 'https://leetcode.com' },
      ],
      aiDisclosure: {
        isAiGenerated: true,
        disclaimer: 'AI-generated assessments are advisory estimates intended to assist human evaluators. AI scores do not evaluate personality or character, and hiring decisions are made by human reviewers.',
      },
      humanReview: {
        recruiterNotes: interview.recruiterNotes || '',
        decision: interview.decision || 'pending',
        reviewedAt: interview.updatedAt,
      },
    };

    res.status(200).json({
      success: true,
      report,
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/interview/:id/review
// Interviewers record human notes, decision, and recommendations
const updateHumanReview = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { recruiterNotes, decision } = req.body;

    if (req.user.role !== 'recruiter' && req.user.role !== 'hr' && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Only recruiters, HR, or administrators can record interview decisions.',
      });
    }

    let query = id.startsWith('room_') ? { roomId: id } : { _id: id };
    const interview = await Interview.findOne(query);

    if (!interview) {
      return res.status(404).json({ success: false, message: 'Interview not found.' });
    }

    if (recruiterNotes !== undefined) interview.recruiterNotes = recruiterNotes;
    if (decision !== undefined) interview.decision = decision;

    await interview.save();

    res.status(200).json({
      success: true,
      message: 'Human review updated successfully.',
      interview: {
        id: interview._id,
        recruiterNotes: interview.recruiterNotes,
        decision: interview.decision,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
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
};
