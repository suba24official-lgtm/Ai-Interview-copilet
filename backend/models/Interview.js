const mongoose = require('mongoose');

const interviewSchema = new mongoose.Schema(
  {
    candidate: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    candidateName: {
      type: String,
      default: '',
      trim: true,
    },
    candidateEmail: {
      type: String,
      default: '',
      trim: true,
      lowercase: true,
    },
    recruiter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    hr: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    title: {
      type: String,
      required: [true, 'Interview title is required'],
      trim: true,
    },
    roleCategory: {
      type: String,
      default: 'Full Stack Developer',
    },
    targetRole: {
      type: String,
      default: 'Full Stack Developer',
    },
    resume: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resume',
      default: null,
    },
    jobDescription: {
      type: String,
      default: '',
    },
    difficulty: {
      type: String,
      enum: ['Easy', 'Medium', 'Hard'],
      default: 'Medium',
    },
    experienceLevel: {
      type: String,
      enum: ['Entry Level / Fresher', 'Mid-Level', 'Senior Level', 'Lead / Architect'],
      default: 'Entry Level / Fresher',
    },
    totalQuestions: {
      type: Number,
      default: 5,
    },
    answeredCount: {
      type: Number,
      default: 0,
    },
    unansweredCount: {
      type: Number,
      default: 5,
    },
    completionPercentage: {
      type: Number,
      default: 0,
    },
    type: {
      type: String,
      enum: ['mock', 'live', 'coding', 'audio'],
      default: 'mock',
    },
    scheduledDate: {
      type: Date,
      default: Date.now,
    },
    durationMinutes: {
      type: Number,
      default: 45,
    },
    roomId: {
      type: String,
      unique: true,
      sparse: true,
    },
    status: {
      type: String,
      enum: ['scheduled', 'ongoing', 'in_progress', 'completed', 'cancelled', 'abandoned'],
      default: 'scheduled',
      index: true,
    },
    attendance: {
      candidateJoined: { type: Boolean, default: false },
      recruiterJoined: { type: Boolean, default: false },
      joinedAt: { type: Date },
      endedAt: { type: Date },
    },
    questions: [
      {
        questionId: { type: String, required: true },
        questionText: { type: String, required: true },
        question: { type: String }, // For backwards compatibility
        questionSource: {
          type: String,
          enum: ['resume', 'role', 'job_description', 'mixed'],
          default: 'role',
        },
        category: { type: String, default: 'Technical' },
        difficulty: { type: String, default: 'Medium' },
        resumeReference: { type: String, default: '' },
        roleReference: { type: String, default: '' },
        jobDescriptionReference: { type: String, default: '' },
        expectedKeywords: [String],
        answered: { type: Boolean, default: false },
        candidateAnswer: { type: String, default: null },
        durationSeconds: { type: Number, default: 0 },
        score: { type: Number, default: null },
        technicalScore: { type: Number, default: null },
        communicationScore: { type: Number, default: null },
        confidenceScore: { type: Number, default: null },
        relevanceScore: { type: Number, default: null },
        evaluationSource: { type: String, default: 'Deterministic Rule Engine' },
        feedback: { type: String, default: '' },
        strengths: [String],
        weaknesses: [String],
        missingConcepts: [String],
        improvementSuggestions: [String],
        answeredAt: { type: Date },
      },
    ],
    aiScore: {
      overall: { type: Number, default: 0 },
      technical: { type: Number, default: 0 },
      communication: { type: Number, default: 0 },
      confidence: { type: Number, default: 0 },
      relevance: { type: Number, default: 0 },
      problemSolving: { type: Number, default: 0 },
      scoreBasisCount: { type: Number, default: 0 },
      evaluationEngine: { type: String, default: 'Deterministic Rule Engine' },
    },
    aiMetrics: {
      fillerWordsCount: { type: Number, default: 0 },
      fillerWordsList: [String],
      speakingSpeedWpm: { type: Number, default: 0 },
      transcript: { type: String, default: '' },
      grammarSuggestions: [String],
      improvementTips: [String],
      strengths: [String],
      weaknesses: [String],
    },
    recruiterNotes: {
      type: String,
      default: '',
    },
    decision: {
      type: String,
      enum: ['pending', 'shortlisted', 'rejected', 'offered'],
      default: 'pending',
    },
    recordingUrl: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Interview', interviewSchema);
