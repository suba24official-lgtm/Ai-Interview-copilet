const mongoose = require('mongoose');

const resumeSchema = new mongoose.Schema(
  {
    candidate: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    fileName: {
      type: String,
      required: true,
    },
    originalName: {
      type: String,
      required: true,
    },
    fileUrl: {
      type: String,
      required: true,
    },
    fileSize: {
      type: Number,
    },
    atsScore: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    parsedContent: {
      type: String,
      default: '',
    },
    extractedSkills: [
      {
        type: String,
        trim: true,
      },
    ],
    missingSkills: [
      {
        type: String,
        trim: true,
      },
    ],
    education: [
      {
        degree: String,
        institution: String,
        year: String,
      },
    ],
    experienceYears: {
      type: Number,
      default: 0,
    },
    experienceSummary: {
      type: String,
      default: '',
    },
    candidateName: {
      type: String,
      default: '',
    },
    contactInfo: {
      email: { type: String, default: '' },
      phone: { type: String, default: '' },
      linkedin: { type: String, default: '' },
      github: { type: String, default: '' },
    },
    projects: [
      {
        title: { type: String, default: '' },
        description: { type: String, default: '' },
        technologies: [{ type: String }],
      },
    ],
    workExperience: [
      {
        role: { type: String, default: '' },
        company: { type: String, default: '' },
        duration: { type: String, default: '' },
        description: { type: String, default: '' },
      },
    ],
    certifications: [
      {
        type: String,
      },
    ],
    categorizedSkills: {
      languages: [{ type: String }],
      frontend: [{ type: String }],
      backend: [{ type: String }],
      database: [{ type: String }],
      ai_ml: [{ type: String }],
      cloud_devops: [{ type: String }],
      tools: [{ type: String }],
    },
    rawText: {
      type: String,
      default: '',
    },
    resumeSummary: {
      type: String,
      default: '',
    },
    improvementSuggestions: [
      {
        type: String,
      },
    ],
    formattingTips: [
      {
        type: String,
      },
    ],
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Resume', resumeSchema);
