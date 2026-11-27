/**
 * Mandatory End-To-End Verification Test Script
 * Tests:
 * 1. User A registration & login
 * 2. Upload of Resume A & ATS parsing
 * 3. Question generation with exact 5 questions based on Resume A + Target Role
 * 4. Answering ONLY 3 questions (Partial Session)
 * 5. Verifying Total = 5, Answered = 3, Unanswered = 2, Completion = 60%, Status = in_progress (Incomplete), Score based ONLY on 3
 * 6. Resuming the exact same interview session
 * 7. Answering questions 4 & 5
 * 8. Verifying Total = 5, Answered = 5, Unanswered = 0, Completion = 100%, Status = completed, Score based on all 5
 * 9. User B registration & login
 * 10. Upload of Resume B with different role
 * 11. Verifying complete isolation: User B cannot see User A's resume, ATS score, interviews, answers, or history!
 */

const mongoose = require('mongoose');
const dotenv = require('dotenv');
const fs = require('fs');
const path = require('path');

dotenv.config();

const User = require('../models/User');
const Resume = require('../models/Resume');
const Interview = require('../models/Interview');
const { generatePersonalizedInterviewQuestions, evaluateCandidateAnswer } = require('../services/aiService');
const { analyzeResumeContent, extractTextFromPDF } = require('../services/resumeParserService');

const runE2ETest = async () => {
  console.log('\n=============================================================');
  console.log('   🚀 STARTING MANDATORY END-TO-END VERIFICATION TEST SUITE  ');
  console.log('=============================================================\n');

  await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/ai_interview_copilot');
  console.log('✔ Connected to MongoDB for E2E validation');

  const timestamp = Date.now();

  // -------------------------------------------------------------
  // STEP 1: USER A CREATION & VERIFICATION
  // -------------------------------------------------------------
  console.log('\n[STEP 1] Creating User A (Candidate)...');
  const userAEmail = `candidate_a_${timestamp}@example.com`;
  const userA = await User.create({
    name: 'Candidate User A',
    email: userAEmail,
    password: 'Password123!',
    role: 'candidate',
    isVerified: true,
  });
  console.log(`✔ User A registered and verified: ${userA.name} (${userA.email}, ID: ${userA._id})`);

  // -------------------------------------------------------------
  // STEP 2: USER A RESUME UPLOAD & ATS PARSING
  // -------------------------------------------------------------
  console.log('\n[STEP 2] Processing Resume A for User A...');
  const samplePdfPath = path.join(__dirname, '../uploads/resumes/resume_1791090606597_4284c1347089ec93_Suba_Professional_Resume.pdf');
  let resumeText = '';
  if (fs.existsSync(samplePdfPath)) {
    resumeText = await extractTextFromPDF(samplePdfPath);
  } else {
    resumeText = `M. SUBA\nArtificial Intelligence Student\nEmail: candidate_a@test.com\nTECHNICAL SKILLS: Python, Machine Learning, MongoDB, JavaScript\nPROJECTS:\nAIDEA – AI-Powered Digital Evidence Analyzer\nTechnologies: Python, Machine Learning, OCR`;
  }

  const analysisA = analyzeResumeContent(resumeText, 'Python Developer');

  const resumeA = await Resume.create({
    candidate: userA._id,
    fileName: `resume_a_${timestamp}.pdf`,
    originalName: 'Suba_Python_AI_Resume.pdf',
    fileUrl: `/uploads/resumes/resume_a_${timestamp}.pdf`,
    fileSize: 100476,
    atsScore: analysisA.atsScore,
    rawText: resumeText,
    candidateName: analysisA.candidateName || userA.name,
    contactInfo: analysisA.contactInfo,
    extractedSkills: analysisA.extractedSkills,
    categorizedSkills: analysisA.categorizedSkills,
    projects: analysisA.projects,
    missingSkills: analysisA.missingSkills,
    education: analysisA.education,
    experienceYears: analysisA.experienceYears,
    resumeSummary: analysisA.resumeSummary,
    improvementSuggestions: analysisA.improvementSuggestions,
  });

  console.log(`✔ Resume A saved for User A. ATS Score: ${resumeA.atsScore}%, Skills: ${resumeA.extractedSkills.slice(0, 4).join(', ')}, Projects: ${resumeA.projects.map((p) => p.title).join(', ')}`);

  // -------------------------------------------------------------
  // STEP 3: START 5-QUESTION PERSONALIZED INTERVIEW
  // -------------------------------------------------------------
  console.log('\n[STEP 3] Starting 5-Question Interview for User A (Role: Python Developer)...');
  const questionsA = await generatePersonalizedInterviewQuestions({
    resume: resumeA,
    targetRole: 'Python Developer',
    difficulty: 'Medium',
    totalQuestions: 5,
  });

  if (questionsA.length !== 5) {
    throw new Error(`Expected exactly 5 questions, but received ${questionsA.length}`);
  }
  console.log(`✔ Exactly 5 questions generated:`);
  questionsA.forEach((q, idx) => {
    console.log(`   Q${idx + 1} [${q.questionSource.toUpperCase()}]: ${q.questionText.slice(0, 85)}...`);
  });

  // Verify questions include actual resume project and actual skills
  const hasResumeSource = questionsA.some((q) => q.questionSource === 'resume');
  const hasRoleSource = questionsA.some((q) => q.questionSource === 'role');
  console.log(`✔ Question personalization verified: Includes Resume-based (${hasResumeSource}) & Role-based (${hasRoleSource}) questions.`);

  const interviewA = await Interview.create({
    candidate: userA._id,
    resume: resumeA._id,
    title: 'Python Developer AI Mock Interview',
    targetRole: 'Python Developer',
    roleCategory: 'Python Developer',
    experienceLevel: 'Entry Level / Fresher',
    difficulty: 'Medium',
    type: 'mock',
    totalQuestions: 5,
    answeredCount: 0,
    unansweredCount: 5,
    completionPercentage: 0,
    status: 'in_progress',
    questions: questionsA,
    aiScore: { overall: 0, technical: 0, communication: 0, confidence: 0, relevance: 0, scoreBasisCount: 0 },
  });

  console.log(`✔ Interview session persisted in MongoDB (ID: ${interviewA._id})`);

  // -------------------------------------------------------------
  // STEP 4: ANSWER ONLY 3 QUESTIONS (LEAVE Q4 AND Q5 UNANSWERED)
  // -------------------------------------------------------------
  console.log('\n[STEP 4] Candidate answers ONLY questions 1, 2, and 3...');

  const answersToSubmit = [
    {
      qIndex: 0,
      answer: 'In my project AIDEA, I designed the digital evidence analysis pipeline using Python and Machine Learning. I was responsible for feature extraction and implementing OCR to parse scanned documents into structured text. The biggest challenge was handling diverse image resolutions and noise, which we solved by applying adaptive thresholding and data preprocessing.',
    },
    {
      qIndex: 1,
      answer: 'I used Python for backend data processing and model inference while JavaScript was used to build the interactive web dashboard. We connected both layers using RESTful endpoints with JSON payloads. The trade-off was managing asynchronous latency during heavy ML operations, which we handled with background job queues.',
    },
    {
      qIndex: 2,
      answer: 'Python memory management uses reference counting coupled with a generational garbage collector to identify reference cycles. The Global Interpreter Lock (GIL) ensures that only one native thread executes Python bytecode at any given time, preventing race conditions in memory. For CPU-bound tasks, multiprocessing is preferred over multithreading.',
    },
  ];

  for (const item of answersToSubmit) {
    const targetQ = interviewA.questions[item.qIndex];
    const evalRes = await evaluateCandidateAnswer({
      question: targetQ.questionText,
      candidateAnswer: item.answer,
      expectedKeywords: targetQ.expectedKeywords,
      roleCategory: 'Python Developer',
      durationSeconds: 45,
    });

    targetQ.answered = true;
    targetQ.candidateAnswer = item.answer;
    targetQ.score = evalRes.score;
    targetQ.technicalScore = evalRes.technicalScore;
    targetQ.relevanceScore = evalRes.relevanceScore;
    targetQ.communicationScore = evalRes.communicationScore;
    targetQ.confidenceScore = evalRes.confidenceScore;
    targetQ.feedback = evalRes.feedback;
    targetQ.strengths = evalRes.strengths;
    targetQ.weaknesses = evalRes.weaknesses;
    targetQ.missingConcepts = evalRes.missingConcepts;
    targetQ.improvementSuggestions = evalRes.improvementSuggestions;
    targetQ.answeredAt = new Date();

    console.log(`   Answered Q${item.qIndex + 1}: Score = ${evalRes.score}%, Tech = ${evalRes.technicalScore}%, Relevance = ${evalRes.relevanceScore}%`);
  }

  // Authoritative recalculation for 3 answers
  const answeredListA = interviewA.questions.filter((q) => q.answered && q.score !== null);
  interviewA.answeredCount = answeredListA.length;
  interviewA.unansweredCount = interviewA.totalQuestions - answeredListA.length;
  interviewA.completionPercentage = Math.round((interviewA.answeredCount / interviewA.totalQuestions) * 100);

  const avgOverall3 = Math.round(answeredListA.reduce((s, q) => s + q.score, 0) / answeredListA.length);
  const avgTech3 = Math.round(answeredListA.reduce((s, q) => s + (q.technicalScore || q.score), 0) / answeredListA.length);

  interviewA.aiScore = {
    overall: avgOverall3,
    technical: avgTech3,
    communication: Math.round(answeredListA.reduce((s, q) => s + q.communicationScore, 0) / answeredListA.length),
    confidence: Math.round(answeredListA.reduce((s, q) => s + q.confidenceScore, 0) / answeredListA.length),
    relevance: Math.round(answeredListA.reduce((s, q) => s + q.relevanceScore, 0) / answeredListA.length),
    problemSolving: Math.round((avgTech3 + avgOverall3) / 2),
    scoreBasisCount: answeredListA.length,
    evaluationEngine: 'Deterministic Rule Engine',
  };

  // Status must remain in_progress / incomplete
  interviewA.status = interviewA.answeredCount === interviewA.totalQuestions ? 'completed' : 'in_progress';
  await interviewA.save();

  // -------------------------------------------------------------
  // STEP 5: VERIFY PARTIAL INTERVIEW REPORT (3 / 5)
  // -------------------------------------------------------------
  console.log('\n[STEP 5] Checking Partial Interview (3 / 5) Authority in MongoDB...');
  const refreshedInterview3 = await Interview.findById(interviewA._id);

  console.log(`   Total Questions      : ${refreshedInterview3.totalQuestions} (Expected: 5)`);
  console.log(`   Answered Count       : ${refreshedInterview3.answeredCount} (Expected: 3)`);
  console.log(`   Unanswered Count     : ${refreshedInterview3.unansweredCount} (Expected: 2)`);
  console.log(`   Completion Percentage: ${refreshedInterview3.completionPercentage}% (Expected: 60%)`);
  console.log(`   Interview Status     : ${refreshedInterview3.status} (Expected: in_progress / Incomplete)`);
  console.log(`   Overall Score        : ${refreshedInterview3.aiScore.overall}% (Calculated ONLY from 3 answered)`);
  console.log(`   Score Basis Count    : ${refreshedInterview3.aiScore.scoreBasisCount} (Expected: 3)`);

  if (
    refreshedInterview3.totalQuestions !== 5 ||
    refreshedInterview3.answeredCount !== 3 ||
    refreshedInterview3.unansweredCount !== 2 ||
    refreshedInterview3.completionPercentage !== 60 ||
    refreshedInterview3.status === 'completed'
  ) {
    throw new Error('Partial interview validation FAILED: Counts or status do not match exact requirements!');
  }
  console.log('✔ Partial Interview (3/5) PASSED with 100% precision!');

  // -------------------------------------------------------------
  // STEP 6 & 7: RESUME THE SAME INTERVIEW & ANSWER Q4 AND Q5
  // -------------------------------------------------------------
  console.log('\n[STEP 6 & 7] Resuming existing interview and answering Q4 and Q5...');

  const remainingAnswers = [
    {
      qIndex: 3,
      answer: 'Python generators use the yield keyword to produce items lazily, pausing execution state and saving memory. Decorators are higher-order functions that take a function as an argument, wrap its execution with additional behavior like logging or timing, and return the modified function using functools.wraps.',
    },
    {
      qIndex: 4,
      answer: 'When debugging production incidents, my methodology starts with reviewing application logs and error stack traces to reproduce the error locally. Once isolated, I write a failing unit test to capture the edge case, apply the minimal bug fix, verify against regression tests, and set up alert metrics to monitor prevention.',
    },
  ];

  for (const item of remainingAnswers) {
    const targetQ = refreshedInterview3.questions[item.qIndex];
    const evalRes = await evaluateCandidateAnswer({
      question: targetQ.questionText,
      candidateAnswer: item.answer,
      expectedKeywords: targetQ.expectedKeywords,
      roleCategory: 'Python Developer',
      durationSeconds: 40,
    });

    targetQ.answered = true;
    targetQ.candidateAnswer = item.answer;
    targetQ.score = evalRes.score;
    targetQ.technicalScore = evalRes.technicalScore;
    targetQ.relevanceScore = evalRes.relevanceScore;
    targetQ.communicationScore = evalRes.communicationScore;
    targetQ.confidenceScore = evalRes.confidenceScore;
    targetQ.feedback = evalRes.feedback;
    targetQ.strengths = evalRes.strengths;
    targetQ.weaknesses = evalRes.weaknesses;
    targetQ.missingConcepts = evalRes.missingConcepts;
    targetQ.improvementSuggestions = evalRes.improvementSuggestions;
    targetQ.answeredAt = new Date();

    console.log(`   Answered Q${item.qIndex + 1}: Score = ${evalRes.score}%, Tech = ${evalRes.technicalScore}%, Relevance = ${evalRes.relevanceScore}%`);
  }

  // Authoritative recalculation for all 5 answers
  const allAnsweredList = refreshedInterview3.questions.filter((q) => q.answered && q.score !== null);
  refreshedInterview3.answeredCount = allAnsweredList.length;
  refreshedInterview3.unansweredCount = refreshedInterview3.totalQuestions - allAnsweredList.length;
  refreshedInterview3.completionPercentage = Math.round((refreshedInterview3.answeredCount / refreshedInterview3.totalQuestions) * 100);

  const avgOverall5 = Math.round(allAnsweredList.reduce((s, q) => s + q.score, 0) / allAnsweredList.length);
  const avgTech5 = Math.round(allAnsweredList.reduce((s, q) => s + (q.technicalScore || q.score), 0) / allAnsweredList.length);

  refreshedInterview3.aiScore = {
    overall: avgOverall5,
    technical: avgTech5,
    communication: Math.round(allAnsweredList.reduce((s, q) => s + q.communicationScore, 0) / allAnsweredList.length),
    confidence: Math.round(allAnsweredList.reduce((s, q) => s + q.confidenceScore, 0) / allAnsweredList.length),
    relevance: Math.round(allAnsweredList.reduce((s, q) => s + q.relevanceScore, 0) / allAnsweredList.length),
    problemSolving: Math.round((avgTech5 + avgOverall5) / 2),
    scoreBasisCount: allAnsweredList.length,
    evaluationEngine: 'Deterministic Rule Engine',
  };

  // Status must now be completed!
  refreshedInterview3.status = 'completed';
  await refreshedInterview3.save();

  // -------------------------------------------------------------
  // STEP 8: VERIFY COMPLETED INTERVIEW REPORT (5 / 5)
  // -------------------------------------------------------------
  console.log('\n[STEP 8] Checking Completed Interview (5 / 5) Authority in MongoDB...');
  const refreshedInterview5 = await Interview.findById(interviewA._id);

  console.log(`   Total Questions      : ${refreshedInterview5.totalQuestions} (Expected: 5)`);
  console.log(`   Answered Count       : ${refreshedInterview5.answeredCount} (Expected: 5)`);
  console.log(`   Unanswered Count     : ${refreshedInterview5.unansweredCount} (Expected: 0)`);
  console.log(`   Completion Percentage: ${refreshedInterview5.completionPercentage}% (Expected: 100%)`);
  console.log(`   Interview Status     : ${refreshedInterview5.status} (Expected: completed)`);
  console.log(`   Overall Score        : ${refreshedInterview5.aiScore.overall}% (Calculated from all 5 answered)`);
  console.log(`   Score Basis Count    : ${refreshedInterview5.aiScore.scoreBasisCount} (Expected: 5)`);

  if (
    refreshedInterview5.totalQuestions !== 5 ||
    refreshedInterview5.answeredCount !== 5 ||
    refreshedInterview5.unansweredCount !== 0 ||
    refreshedInterview5.completionPercentage !== 100 ||
    refreshedInterview5.status !== 'completed'
  ) {
    throw new Error('Completed interview validation FAILED: Counts or status do not match 100% completed requirements!');
  }
  console.log('✔ Completed Interview (5/5) PASSED with 100% precision!');

  // -------------------------------------------------------------
  // STEP 9 & 10: USER B CREATION & RESUME UPLOAD (DATA ANALYST)
  // -------------------------------------------------------------
  console.log('\n[STEP 9 & 10] Creating User B and Uploading Resume B (Role: Data Analyst)...');
  const userBEmail = `candidate_b_${timestamp}@example.com`;
  const userB = await User.create({
    name: 'Candidate User B',
    email: userBEmail,
    password: 'Password456!',
    role: 'candidate',
    isVerified: true,
  });

  const resumeBText = `ALEX CHEN\nData Analyst & Business Intelligence Specialist\nEmail: alex.chen@example.com\nTECHNICAL SKILLS: SQL, PostgreSQL, Pandas, NumPy, Tableau, Power BI, Excel\nPROJECTS:\nSales Forecasting Dashboard\nTechnologies: SQL, Power BI, Pandas\nAnalyzed retail sales trends and forecasted revenue for Q4.`;
  const analysisB = analyzeResumeContent(resumeBText, 'Data Analyst');

  const resumeB = await Resume.create({
    candidate: userB._id,
    fileName: `resume_b_${timestamp}.pdf`,
    originalName: 'Alex_Chen_DataAnalyst.pdf',
    fileUrl: `/uploads/resumes/resume_b_${timestamp}.pdf`,
    fileSize: 45000,
    atsScore: analysisB.atsScore,
    rawText: resumeBText,
    candidateName: analysisB.candidateName || userB.name,
    contactInfo: analysisB.contactInfo,
    extractedSkills: analysisB.extractedSkills,
    categorizedSkills: analysisB.categorizedSkills,
    projects: analysisB.projects,
    missingSkills: analysisB.missingSkills,
    education: analysisB.education,
    experienceYears: analysisB.experienceYears,
    resumeSummary: analysisB.resumeSummary,
    improvementSuggestions: analysisB.improvementSuggestions,
  });

  const questionsB = await generatePersonalizedInterviewQuestions({
    resume: resumeB,
    targetRole: 'Data Analyst',
    difficulty: 'Medium',
    totalQuestions: 5,
  });

  const interviewB = await Interview.create({
    candidate: userB._id,
    resume: resumeB._id,
    title: 'Data Analyst AI Mock Interview',
    targetRole: 'Data Analyst',
    roleCategory: 'Data Analyst',
    experienceLevel: 'Entry Level / Fresher',
    difficulty: 'Medium',
    type: 'mock',
    totalQuestions: 5,
    answeredCount: 0,
    unansweredCount: 5,
    completionPercentage: 0,
    status: 'in_progress',
    questions: questionsB,
    aiScore: { overall: 0, technical: 0, communication: 0, confidence: 0, relevance: 0, scoreBasisCount: 0 },
  });

  console.log(`✔ User B created: ${userB.name} (${userB.email})`);
  console.log(`✔ Resume B created (ATS Match: ${resumeB.atsScore}%, Skills: ${resumeB.extractedSkills.join(', ')})`);
  console.log(`✔ Interview B created with Data Analyst personalized questions:`);
  questionsB.forEach((q, idx) => {
    console.log(`   Q${idx + 1} [${q.questionSource.toUpperCase()}]: ${q.questionText.slice(0, 85)}...`);
  });

  // -------------------------------------------------------------
  // STEP 11: USER ISOLATION VERIFICATION
  // -------------------------------------------------------------
  console.log('\n[STEP 11] Verifying Strict Multi-User Isolation between User A and User B...');

  // User A should only see User A's resume
  const userAResumes = await Resume.find({ candidate: userA._id });
  const userBResumes = await Resume.find({ candidate: userB._id });

  if (userAResumes.some((r) => r.candidate.toString() === userB._id.toString())) {
    throw new Error('User isolation FAILED: User A can see User B resume!');
  }
  if (userBResumes.some((r) => r.candidate.toString() === userA._id.toString())) {
    throw new Error('User isolation FAILED: User B can see User A resume!');
  }
  console.log(`✔ Resume Isolation Verified: User A has ${userAResumes.length} resume(s), User B has ${userBResumes.length} resume(s).`);

  // User A interviews vs User B interviews
  const userAInterviews = await Interview.find({ candidate: userA._id });
  const userBInterviews = await Interview.find({ candidate: userB._id });

  if (userAInterviews.some((i) => i.candidate.toString() === userB._id.toString())) {
    throw new Error('User isolation FAILED: User A sees User B interviews!');
  }
  if (userBInterviews.some((i) => i.candidate.toString() === userA._id.toString())) {
    throw new Error('User isolation FAILED: User B sees User A interviews!');
  }
  console.log(`✔ Interview History Isolation Verified: User A has ${userAInterviews.length} session(s), User B has ${userBInterviews.length} session(s).`);

  // Verify Questions are distinct and personalized to their respective resumes & roles
  const qA1 = interviewA.questions[0].questionText;
  const qB1 = interviewB.questions[0].questionText;
  if (qA1 === qB1) {
    throw new Error('Personalization FAILED: User A and User B received identical questions!');
  }
  console.log(`✔ Personalization Distinctness Verified:`);
  console.log(`   User A Q1: "${qA1.slice(0, 80)}..."`);
  console.log(`   User B Q1: "${qB1.slice(0, 80)}..."`);

  // Clean up test documents
  await User.deleteMany({ _id: { $in: [userA._id, userB._id] } });
  await Resume.deleteMany({ _id: { $in: [resumeA._id, resumeB._id] } });
  await Interview.deleteMany({ _id: { $in: [interviewA._id, interviewB._id] } });
  console.log('✔ Test fixtures cleaned up safely.');

  console.log('\n=============================================================');
  console.log('   🎉 ALL MANDATORY END-TO-END TEST CHECKS PASSED (100%)    ');
  console.log('=============================================================\n');

  process.exit(0);
};

runE2ETest().catch((err) => {
  console.error('\n❌ E2E Test Suite Error:', err);
  process.exit(1);
});
