const path = require('path');
const fs = require('fs');
const Resume = require('../models/Resume');
const User = require('../models/User');
const { extractTextFromPDF, analyzeResumeContent } = require('../services/resumeParserService');
const { logActivity } = require('../utils/logger');

// POST /api/resume/upload
const uploadAndAnalyzeResume = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please upload a resume file (PDF, DOCX, or DOC).' });
    }

    const { targetRole, jobDescription } = req.body;
    const filePath = req.file.path;
    const fileName = req.file.filename;
    const originalName = req.file.originalname;
    const fileSize = req.file.size;

    // 1. Extract text from PDF
    const parsedContent = await extractTextFromPDF(filePath);
    if (!parsedContent || parsedContent.length < 20) {
      // Clean up uploaded file if empty
      try { fs.unlinkSync(filePath); } catch (e) {}
      const ext = require('path').extname(originalName).toLowerCase();
      const hint = ext === '.pdf'
        ? 'Please ensure the PDF is not a scanned image (use a text-based PDF) and try again.'
        : 'Please ensure the DOCX file is not corrupted and try again.';
      return res.status(400).json({
        success: false,
        message: `Could not extract readable text from the uploaded resume. ${hint}`,
      });
    }

    // 2. Analyze content against target role & optional job description
    const analysis = analyzeResumeContent(
      parsedContent,
      targetRole || 'Full Stack Developer',
      jobDescription || ''
    );

    // 3. Save or update candidate's resume document
    let resume = await Resume.findOne({ candidate: req.user._id });

    if (resume) {
      // Remove old file if different
      try {
        const oldPath = path.join(__dirname, '../uploads/resumes', resume.fileName);
        if (fs.existsSync(oldPath) && resume.fileName !== fileName) {
          fs.unlinkSync(oldPath);
        }
      } catch (err) {
        // continue
      }

      resume.fileName = fileName;
      resume.originalName = originalName;
      resume.fileUrl = `/uploads/resumes/${fileName}`;
      resume.fileSize = fileSize;
      resume.atsScore = analysis.atsScore;
      resume.rawText = parsedContent;
      resume.parsedContent = parsedContent.slice(0, 5000);
      resume.candidateName = analysis.candidateName || req.user.name;
      resume.contactInfo = analysis.contactInfo;
      resume.extractedSkills = analysis.extractedSkills;
      resume.categorizedSkills = analysis.categorizedSkills;
      resume.projects = analysis.projects;
      resume.workExperience = analysis.workExperience;
      resume.missingSkills = analysis.missingSkills;
      resume.education = analysis.education;
      resume.experienceYears = analysis.experienceYears;
      resume.resumeSummary = analysis.resumeSummary;
      resume.improvementSuggestions = analysis.improvementSuggestions;
      await resume.save();
    } else {
      resume = await Resume.create({
        candidate: req.user._id,
        fileName,
        originalName,
        fileUrl: `/uploads/resumes/${fileName}`,
        fileSize,
        atsScore: analysis.atsScore,
        rawText: parsedContent,
        parsedContent: parsedContent.slice(0, 5000),
        candidateName: analysis.candidateName || req.user.name,
        contactInfo: analysis.contactInfo,
        extractedSkills: analysis.extractedSkills,
        categorizedSkills: analysis.categorizedSkills,
        projects: analysis.projects,
        workExperience: analysis.workExperience,
        missingSkills: analysis.missingSkills,
        education: analysis.education,
        experienceYears: analysis.experienceYears,
        resumeSummary: analysis.resumeSummary,
        improvementSuggestions: analysis.improvementSuggestions,
      });
    }

    // Sync extracted skills with candidate's user profile
    if (analysis.extractedSkills.length > 0) {
      await User.findByIdAndUpdate(req.user._id, {
        $addToSet: { skills: { $each: analysis.extractedSkills } },
      });
    }

    await logActivity({
      userId: req.user._id,
      role: req.user.role,
      action: 'RESUME_UPLOAD_ANALYZED',
      details: `Resume "${originalName}" parsed for role "${targetRole || 'Full Stack'}". Estimated ATS Compatibility: ${analysis.atsScore}%`,
      ip: req.ip,
    });

    res.status(200).json({
      success: true,
      message: 'Resume analyzed successfully.',
      analysis: {
        atsScore: analysis.atsScore,
        atsScoreLabel: analysis.atsScoreLabel,
        candidateName: resume.candidateName,
        contactInfo: resume.contactInfo,
        extractedSkills: resume.extractedSkills,
        categorizedSkills: resume.categorizedSkills,
        projects: resume.projects,
        workExperience: resume.workExperience,
        matchedSkills: analysis.matchedSkills,
        missingSkills: analysis.missingSkills,
        education: analysis.education,
        experienceYears: analysis.experienceYears,
        resumeSummary: analysis.resumeSummary,
        improvementSuggestions: analysis.improvementSuggestions,
        originalName,
        fileUrl: resume.fileUrl,
      },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/resume/analysis
const getResumeAnalysis = async (req, res, next) => {
  try {
    const resume = await Resume.findOne({ candidate: req.user._id }).sort({ updatedAt: -1 });

    if (!resume) {
      return res.status(200).json({
        success: true,
        hasResume: false,
        message: 'No resume found for this account. Upload your resume to unlock personalized interview questions.',
      });
    }

    res.status(200).json({
      success: true,
      hasResume: true,
      analysis: {
        atsScore: resume.atsScore,
        atsScoreLabel: 'Estimated ATS Compatibility Score',
        candidateName: resume.candidateName,
        contactInfo: resume.contactInfo,
        extractedSkills: resume.extractedSkills,
        categorizedSkills: resume.categorizedSkills,
        projects: resume.projects,
        workExperience: resume.workExperience,
        missingSkills: resume.missingSkills,
        education: resume.education,
        experienceYears: resume.experienceYears,
        resumeSummary: resume.resumeSummary,
        improvementSuggestions: resume.improvementSuggestions,
        originalName: resume.originalName,
        fileUrl: resume.fileUrl,
        updatedAt: resume.updatedAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/resume/rescan (Re-evaluate existing resume against target role or JD)
const rescanResume = async (req, res, next) => {
  try {
    const { targetRole, jobDescription } = req.body;
    const resume = await Resume.findOne({ candidate: req.user._id });

    if (!resume) {
      return res.status(404).json({
        success: false,
        message: 'No uploaded resume found. Please upload a resume first.',
      });
    }

    const textToAnalyze = resume.rawText || resume.parsedContent;
    const analysis = analyzeResumeContent(
      textToAnalyze,
      targetRole || 'Full Stack Developer',
      jobDescription || ''
    );

    resume.atsScore = analysis.atsScore;
    resume.missingSkills = analysis.missingSkills;
    resume.resumeSummary = analysis.resumeSummary;
    resume.improvementSuggestions = analysis.improvementSuggestions;
    if (analysis.projects && analysis.projects.length > 0) {
      resume.projects = analysis.projects;
    }
    await resume.save();

    res.status(200).json({
      success: true,
      message: 'Resume rescanned successfully.',
      analysis: {
        atsScore: analysis.atsScore,
        atsScoreLabel: analysis.atsScoreLabel,
        candidateName: resume.candidateName,
        contactInfo: resume.contactInfo,
        extractedSkills: resume.extractedSkills,
        categorizedSkills: resume.categorizedSkills,
        projects: resume.projects,
        workExperience: resume.workExperience,
        matchedSkills: analysis.matchedSkills,
        missingSkills: analysis.missingSkills,
        education: analysis.education,
        experienceYears: analysis.experienceYears,
        resumeSummary: analysis.resumeSummary,
        improvementSuggestions: analysis.improvementSuggestions,
        originalName: resume.originalName,
        fileUrl: resume.fileUrl,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  uploadAndAnalyzeResume,
  getResumeAnalysis,
  rescanResume,
};
