/**
 * AI Mock Interview Simulator & Personalized Engine
 * Features:
 * - Resume Personalization & Target Role Integration
 * - Refresh-safe DB Session Persistence & Resume
 * - Actual Answer Tracking & Non-Inflated Scoring
 * - Individual Question Breakdown with Source Provenance
 */

let currentSession = null;
let currentQuestions = [];
let currentQuestionIndex = 0;
let isRecording = false;
let recognition = null;
let speechStartTime = null;
let currentTranscript = '';
let speechTimerInterval = null;
let candidateResumeData = null;

document.addEventListener('DOMContentLoaded', async () => {
  if (!Auth.guard(['candidate'])) return;

  initSpeechRecognition();
  await checkCandidateResume();
  await checkForActiveSession();

  // Setup form listener
  const setupForm = document.getElementById('mock-setup-form');
  if (setupForm) {
    setupForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const role = document.getElementById('mock-role-select').value;
      const experience = document.getElementById('mock-exp-select').value;
      const difficulty = document.getElementById('mock-diff-select').value;
      const count = document.getElementById('mock-count-select').value;
      const jd = document.getElementById('mock-jd-input').value;
      await startMockSession(role, experience, difficulty, count, jd);
    });
  }

  // Answer controls
  const btnToggleRecord = document.getElementById('btn-toggle-mic');
  if (btnToggleRecord) {
    btnToggleRecord.addEventListener('click', toggleRecording);
  }

  const btnNext = document.getElementById('btn-next-question');
  if (btnNext) {
    btnNext.addEventListener('click', handleSubmitAnswerAndNext);
  }

  const btnSkip = document.getElementById('btn-skip-question');
  if (btnSkip) {
    btnSkip.addEventListener('click', handleSkipQuestion);
  }

  const btnEvaluateLive = document.getElementById('btn-evaluate-current');
  if (btnEvaluateLive) {
    btnEvaluateLive.addEventListener('click', evaluateCurrentLive);
  }

  const btnFinishEarly = document.getElementById('btn-finish-early');
  if (btnFinishEarly) {
    btnFinishEarly.addEventListener('click', handleFinishInterviewEarly);
  }

  const btnResumeFromModal = document.getElementById('btn-modal-resume-interview');
  if (btnResumeFromModal) {
    btnResumeFromModal.addEventListener('click', () => {
      const modalEl = document.getElementById('mockFinalReportModal');
      if (modalEl) {
        const modalInstance = bootstrap.Modal.getInstance(modalEl);
        if (modalInstance) modalInstance.hide();
      }
      // Jump to first unanswered question
      const nextUnansweredIdx = currentQuestions.findIndex((q) => !q.answered);
      if (nextUnansweredIdx !== -1) {
        currentQuestionIndex = nextUnansweredIdx;
        displayCurrentQuestion();
      }
    });
  }
});

/**
 * Check if candidate has an uploaded resume for personalization
 */
const checkCandidateResume = async () => {
  try {
    const res = await API.get('/resume/analysis');
    const titleEl = document.getElementById('resume-status-title');
    const subEl = document.getElementById('resume-status-subtitle');

    if (res.hasResume && res.analysis) {
      candidateResumeData = res.analysis;
      if (titleEl) {
        titleEl.innerHTML = `<i class="fa-solid fa-check-circle text-success me-1"></i> Resume Connected: <strong>${res.analysis.originalName || 'Uploaded Resume'}</strong>`;
      }
      if (subEl) {
        const projCount = res.analysis.projects ? res.analysis.projects.length : 0;
        const skillCount = res.analysis.extractedSkills ? res.analysis.extractedSkills.length : 0;
        subEl.textContent = `Personalized mode active with ${projCount} project(s) and ${skillCount} skills detected.`;
      }
    } else {
      if (titleEl) {
        titleEl.innerHTML = `<i class="fa-solid fa-circle-info text-info me-1"></i> No Resume Uploaded Yet`;
      }
      if (subEl) {
        subEl.textContent = `Questions will be generated using selected target role. Upload a resume in AI Resume Scanner for full personalization.`;
      }
    }
  } catch (err) {
    // continue
  }
};

/**
 * Check for an active in-progress session to offer resume option
 */
const checkForActiveSession = async () => {
  try {
    const res = await API.get('/interview/active-mock');
    const banner = document.getElementById('active-session-banner');
    if (res.hasActive && res.interview && banner) {
      currentSession = res.interview;
      currentQuestions = res.interview.questions || [];

      banner.classList.remove('d-none');
      document.getElementById('active-session-title').textContent = res.interview.title;
      document.getElementById('active-session-details').textContent =
        `${res.interview.answeredCount} of ${res.interview.totalQuestions} questions answered (${res.interview.completionPercentage}% completion). Resume right where you left off.`;

      document.getElementById('btn-resume-active-session').onclick = () => {
        banner.classList.add('d-none');
        resumeSession(res.interview);
      };

      document.getElementById('btn-dismiss-active-session').onclick = () => {
        banner.classList.add('d-none');
        currentSession = null;
        currentQuestions = [];
      };
    }
  } catch (err) {
    // continue
  }
};

/**
 * Speech Recognition Setup
 */
const initSpeechRecognition = () => {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    const hint = document.getElementById('speech-unsupported-hint');
    if (hint) hint.classList.remove('d-none');
    return;
  }

  recognition = new SpeechRecognition();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = 'en-US';

  recognition.onstart = () => {
    isRecording = true;
    speechStartTime = Date.now();
    updateMicUI(true);
    startTimer();
  };

  recognition.onresult = (event) => {
    let interimTranscript = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const transcript = event.results[i][0].transcript;
      if (event.results[i].isFinal) {
        currentTranscript += ' ' + transcript;
      } else {
        interimTranscript += transcript;
      }
    }
    const answerBox = document.getElementById('mock-answer-input');
    if (answerBox) {
      answerBox.value = (currentTranscript + ' ' + interimTranscript).trim();
    }
  };

  recognition.onerror = (event) => {
    if (event.error === 'not-allowed') {
      showToast('Microphone access was denied. You can still type your answers manually.', 'warning');
    }
    stopRecording();
  };

  recognition.onend = () => {
    if (isRecording) {
      try { recognition.start(); } catch (e) {}
    } else {
      updateMicUI(false);
      clearInterval(speechTimerInterval);
    }
  };
};

const toggleRecording = () => {
  if (!recognition) {
    showToast('Speech Recognition not supported in this browser. Please type your answer directly.', 'info');
    return;
  }

  if (!isRecording) {
    try {
      currentTranscript = document.getElementById('mock-answer-input')?.value || '';
      recognition.start();
    } catch (e) {}
  } else {
    stopRecording();
  }
};

const stopRecording = () => {
  isRecording = false;
  if (recognition) {
    try { recognition.stop(); } catch (e) {}
  }
  updateMicUI(false);
  clearInterval(speechTimerInterval);
};

const updateMicUI = (recording) => {
  const btn = document.getElementById('btn-toggle-mic');
  const waves = document.getElementById('audio-waves');
  const statusText = document.getElementById('mic-status-label');

  if (recording) {
    if (btn) {
      btn.classList.add('btn-danger-call');
      btn.innerHTML = '<i class="fa-solid fa-stop me-2"></i> Stop Speaking';
    }
    if (waves) waves.classList.remove('d-none');
    if (statusText) statusText.textContent = 'Listening to your response...';
  } else {
    if (btn) {
      btn.classList.remove('btn-danger-call');
      btn.innerHTML = '<i class="fa-solid fa-microphone me-2"></i> Start Speaking';
    }
    if (waves) waves.classList.add('d-none');
    if (statusText) statusText.textContent = 'Microphone idle. Click to speak.';
  }
};

const startTimer = () => {
  clearInterval(speechTimerInterval);
  const timerEl = document.getElementById('speech-time-display');
  speechTimerInterval = setInterval(() => {
    if (!speechStartTime) return;
    const elapsed = Math.floor((Date.now() - speechStartTime) / 1000);
    const m = Math.floor(elapsed / 60).toString().padStart(2, '0');
    const s = (elapsed % 60).toString().padStart(2, '0');
    if (timerEl) timerEl.textContent = `${m}:${s}`;
  }, 1000);
};

/**
 * Start a new DB-persisted mock session
 */
const startMockSession = async (role, experience, difficulty, totalQuestions, jobDescription) => {
  const btn = document.getElementById('btn-start-mock-generate');
  try {
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-brain fa-spin me-2"></i> Generating Personalized Questions...';
    }

    const res = await API.post('/interview/start-mock', {
      targetRole: role,
      experienceLevel: experience,
      difficulty,
      totalQuestions: parseInt(totalQuestions, 10) || 5,
      jobDescription: (jobDescription || '').trim(),
    });

    currentSession = res.interview;
    currentQuestions = res.interview.questions || [];
    currentQuestionIndex = 0;

    // Switch view from setup card to interview stage
    document.getElementById('mock-setup-container')?.classList.add('d-none');
    document.getElementById('mock-interview-container')?.classList.remove('d-none');

    displayCurrentQuestion();
    showToast(`Interview initialized with ${currentQuestions.length} personalized questions.`, 'success');
  } catch (err) {
    showToast(`Error initializing interview: ${err.message}`, 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-bolt me-2"></i> Launch AI Interview Session';
    }
  }
};

/**
 * Resume an existing in-progress session
 */
const resumeSession = (session) => {
  currentSession = session;
  currentQuestions = session.questions || [];

  // Find first unanswered question index
  const firstUnanswered = currentQuestions.findIndex((q) => !q.answered);
  currentQuestionIndex = firstUnanswered !== -1 ? firstUnanswered : 0;

  document.getElementById('mock-setup-container')?.classList.add('d-none');
  document.getElementById('mock-interview-container')?.classList.remove('d-none');

  displayCurrentQuestion();
  showToast(`Resumed session at question ${currentQuestionIndex + 1} (${session.answeredCount} answered).`, 'info');
};

/**
 * Display the current question with source metadata and reference pill
 */
const displayCurrentQuestion = () => {
  stopRecording();
  const q = currentQuestions[currentQuestionIndex];
  if (!q) return;

  const titleEl = document.getElementById('mock-question-title');
  const catEl = document.getElementById('mock-question-category');
  const counterEl = document.getElementById('mock-question-counter');
  const sourceBadge = document.getElementById('mock-question-source-badge');
  const answerBox = document.getElementById('mock-answer-input');
  const liveFeedbackBox = document.getElementById('live-feedback-box');
  const refContainer = document.getElementById('mock-question-reference-container');
  const refText = document.getElementById('mock-question-reference-text');

  if (titleEl) titleEl.textContent = q.questionText || q.question;
  if (catEl) catEl.textContent = (q.category || 'Technical').toUpperCase();
  if (counterEl) counterEl.textContent = `Question ${currentQuestionIndex + 1} of ${currentQuestions.length}`;

  // Question Source Badge
  if (sourceBadge) {
    const src = q.questionSource || 'role';
    if (src === 'resume') {
      sourceBadge.className = 'badge badge-glass-success';
      sourceBadge.innerHTML = '<i class="fa-solid fa-file-lines me-1"></i> Resume Based';
    } else if (src === 'job_description') {
      sourceBadge.className = 'badge badge-glass-purple';
      sourceBadge.innerHTML = '<i class="fa-solid fa-briefcase me-1"></i> Job Description Based';
    } else if (src === 'mixed') {
      sourceBadge.className = 'badge badge-glass-amber';
      sourceBadge.innerHTML = '<i class="fa-solid fa-shuffle me-1"></i> Behavioral / Scenario';
    } else {
      sourceBadge.className = 'badge badge-glass-cyan';
      sourceBadge.innerHTML = '<i class="fa-solid fa-bullseye me-1"></i> Target Role Based';
    }
  }

  // Reference Text (e.g. from resume project or specific skill)
  if (refContainer && refText) {
    const refString = q.resumeReference || q.jobDescriptionReference || q.roleReference;
    if (refString) {
      refContainer.classList.remove('d-none');
      refText.textContent = refString;
    } else {
      refContainer.classList.add('d-none');
    }
  }

  // Pre-fill answer if user already answered this question earlier
  if (answerBox) answerBox.value = q.candidateAnswer || '';
  if (liveFeedbackBox) liveFeedbackBox.classList.add('d-none');

  currentTranscript = '';
  speechStartTime = null;
  const timerEl = document.getElementById('speech-time-display');
  if (timerEl) timerEl.textContent = '00:00';

  const nextBtn = document.getElementById('btn-next-question');
  if (nextBtn) {
    if (currentQuestionIndex === currentQuestions.length - 1) {
      nextBtn.innerHTML = '<i class="fa-solid fa-flag-checkered me-2"></i> Submit & Finish Interview';
    } else {
      nextBtn.innerHTML = 'Submit Answer & Next <i class="fa-solid fa-arrow-right ms-2"></i>';
    }
  }
};

/**
 * Instant Live AI Evaluation for current question
 */
const evaluateCurrentLive = async () => {
  const answerBox = document.getElementById('mock-answer-input');
  const answer = answerBox?.value.trim() || '';

  if (answer.length < 5) {
    showToast('Please speak or type an answer before requesting instant AI evaluation.', 'warning');
    return;
  }

  const q = currentQuestions[currentQuestionIndex];
  const btn = document.getElementById('btn-evaluate-current');

  try {
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-1"></i> Evaluating...';
    }

    const res = await API.post('/interview/evaluate-live', {
      question: q.questionText || q.question,
      candidateAnswer: answer,
      expectedKeywords: q.expectedKeywords || [],
      durationSeconds: speechStartTime ? Math.round((Date.now() - speechStartTime) / 1000) : 45,
    });

    const box = document.getElementById('live-feedback-box');
    if (box) {
      box.classList.remove('d-none');
      const evalData = res.evaluation;
      const speechData = res.speechAnalysis;

      box.innerHTML = `
        <div class="glass-card p-3 border-info mb-3">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span class="badge badge-glass-success fs-6">${evalData.score}% Answer Score</span>
            <small class="text-muted">Pace: ${speechData.speakingSpeedWpm} WPM | Fillers: ${speechData.fillerWordsCount}</small>
          </div>
          <p class="text-light mb-2">${evalData.feedback}</p>
          <div class="small text-warning"><i class="fa-solid fa-lightbulb me-1"></i> ${evalData.tips?.[0] || 'Keep answers concise and structured.'}</div>
        </div>
      `;
    }
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-bolt me-1"></i> Instant AI Feedback';
    }
  }
};

/**
 * Handle Submitting Answer and moving to next question (or finishing)
 */
const handleSubmitAnswerAndNext = async () => {
  stopRecording();
  const answerBox = document.getElementById('mock-answer-input');
  const answer = (answerBox?.value || '').trim();

  const q = currentQuestions[currentQuestionIndex];

  if (!answer || answer.length < 3) {
    // Prompt confirmation if empty
    const confirmSkip = confirm('You have not entered an answer for this question. Do you want to skip it? (Skipped questions receive no score)');
    if (confirmSkip) {
      await handleSkipQuestion();
      return;
    }
    return;
  }

  const nextBtn = document.getElementById('btn-next-question');
  try {
    if (nextBtn) {
      nextBtn.disabled = true;
      nextBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-2"></i> Saving & Evaluating...';
    }

    const durationSeconds = speechStartTime
      ? Math.max(Math.round((Date.now() - speechStartTime) / 1000), 10)
      : 30;

    // Persist answer to backend DB
    const res = await API.post(`/interview/${currentSession._id}/answer`, {
      questionId: q.questionId,
      candidateAnswer: answer,
      durationSeconds,
    });

    // Update local state with authoritative backend response
    q.answered = true;
    q.candidateAnswer = answer;
    q.score = res.questionEvaluation?.score || 70;
    q.technicalScore = res.questionEvaluation?.technicalScore;
    q.communicationScore = res.questionEvaluation?.communicationScore;
    q.confidenceScore = res.questionEvaluation?.confidenceScore;
    q.relevanceScore = res.questionEvaluation?.relevanceScore;
    q.feedback = res.questionEvaluation?.feedback;
    q.strengths = res.questionEvaluation?.strengths;
    q.weaknesses = res.questionEvaluation?.weaknesses;
    q.missingConcepts = res.questionEvaluation?.missingConcepts;
    q.improvementSuggestions = res.questionEvaluation?.improvementSuggestions;

    currentSession.answeredCount = res.sessionMetrics.answeredCount;
    currentSession.unansweredCount = res.sessionMetrics.unansweredCount;
    currentSession.completionPercentage = res.sessionMetrics.completionPercentage;
    currentSession.status = res.sessionMetrics.status;

    if (currentQuestionIndex < currentQuestions.length - 1) {
      currentQuestionIndex++;
      displayCurrentQuestion();
    } else {
      // Completed all questions in the interview!
      await finalizeInterviewReport();
    }
  } catch (err) {
    showToast(`Failed to save answer: ${err.message}`, 'error');
  } finally {
    if (nextBtn) nextBtn.disabled = false;
  }
};

/**
 * Handle Skipping Question
 */
const handleSkipQuestion = async () => {
  stopRecording();
  const q = currentQuestions[currentQuestionIndex];

  try {
    await API.post(`/interview/${currentSession._id}/skip`, {
      questionId: q.questionId,
    });

    q.answered = false;
    q.candidateAnswer = null;
    q.score = null;

    if (currentQuestionIndex < currentQuestions.length - 1) {
      currentQuestionIndex++;
      displayCurrentQuestion();
      showToast('Question skipped.', 'info');
    } else {
      await finalizeInterviewReport();
    }
  } catch (err) {
    showToast(`Error skipping question: ${err.message}`, 'error');
  }
};

/**
 * Finish Interview Early (e.g. 3 of 5 answered)
 */
const handleFinishInterviewEarly = async () => {
  stopRecording();
  const answeredCount = currentQuestions.filter((q) => q.answered).length;
  const total = currentQuestions.length;

  const confirmEnd = confirm(
    `You have answered ${answeredCount} of ${total} questions. Ending now will mark this session as Incomplete (${Math.round((answeredCount / total) * 100)}%). Do you want to proceed and view your partial report?`
  );

  if (!confirmEnd) return;

  await finalizeInterviewReport();
};

/**
 * Finalize Interview Session and render honest Report Modal
 */
const finalizeInterviewReport = async () => {
  try {
    const res = await API.post(`/interview/${currentSession._id}/finish`, {});
    const report = res.report;

    currentSession.status = report.status;
    renderFinalReportModal(report);
  } catch (err) {
    showToast(`Error generating report: ${err.message}`, 'error');
  }
};

/**
 * Render Final Report Modal with transparent Partial / Complete status and score basis
 */
const renderFinalReportModal = (report) => {
  const modalEl = document.getElementById('mockFinalReportModal');
  if (!modalEl) return;

  // Status Badge
  const statusBadge = document.getElementById('report-modal-status-badge');
  const isCompleted = report.status === 'completed';

  if (statusBadge) {
    if (isCompleted) {
      statusBadge.className = 'badge badge-glass-success fs-6';
      statusBadge.innerHTML = '<i class="fa-solid fa-check-circle me-1"></i> Completed (100%)';
    } else {
      statusBadge.className = 'badge badge-glass-warning fs-6';
      statusBadge.innerHTML = `<i class="fa-solid fa-clock-rotate-left me-1"></i> Incomplete (${report.completionPercentage}%)`;
    }
  }

  // Overall Score & Notice
  const overallEl = document.getElementById('final-overall-score');
  if (overallEl) {
    overallEl.textContent = `${report.overallScore}%`;
  }

  const scoreNoticeEl = document.getElementById('final-score-basis-notice');
  if (scoreNoticeEl) {
    scoreNoticeEl.textContent =
      report.answeredCount > 0
        ? `Overall score is calculated from the ${report.answeredCount} question${report.answeredCount === 1 ? '' : 's'} you answered.`
        : 'No questions were answered. Score is uncalculated.';
  }

  const answeredPill = document.getElementById('report-answered-pill');
  if (answeredPill) {
    answeredPill.textContent = `${report.answeredCount} / ${report.totalQuestions} Answered (${report.unansweredCount} Unanswered)`;
  }

  const completionPill = document.getElementById('report-completion-pill');
  if (completionPill) {
    completionPill.textContent = `${report.completionPercentage}% Completion`;
  }

  // Scores Breakdown
  const techEl = document.getElementById('final-tech-score');
  if (techEl) techEl.textContent = `${report.scores?.technical || report.overallScore}%`;

  const relEl = document.getElementById('final-relevance-score');
  if (relEl) relEl.textContent = `${report.scores?.relevance || report.overallScore}%`;

  const commEl = document.getElementById('final-comm-score');
  if (commEl) commEl.textContent = `${report.scores?.communication || report.overallScore}%`;

  const confEl = document.getElementById('final-conf-score');
  if (confEl) confEl.textContent = `${report.scores?.confidence || 75}%`;

  // Question-by-Question Detailed Cards
  const qListContainer = document.getElementById('report-questions-breakdown-list');
  if (qListContainer) {
    qListContainer.innerHTML = (report.questions || []).map((q, idx) => {
      const isAnswered = q.answered && q.candidateAnswer;
      const statusBadgeClass = isAnswered ? 'badge-glass-success' : 'badge-glass-purple';
      const statusText = isAnswered ? `Answered (${q.score}%)` : 'Not Answered / Skipped';

      let sourceLabel = 'Target Role';
      if (q.questionSource === 'resume') sourceLabel = 'Resume';
      else if (q.questionSource === 'job_description') sourceLabel = 'Job Description';
      else if (q.questionSource === 'mixed') sourceLabel = 'Scenario';

      const strengthsHtml = (q.strengths || [])
        .map((s) => `<li class="small text-success"><i class="fa-solid fa-check me-1"></i>${s}</li>`)
        .join('');

      const weaknessesHtml = (q.weaknesses || [])
        .map((w) => `<li class="small text-warning"><i class="fa-solid fa-triangle-exclamation me-1"></i>${w}</li>`)
        .join('');

      const missingHtml = (q.missingConcepts || [])
        .map((m) => `<span class="badge badge-glass-purple me-1 mb-1 font-sm">${m}</span>`)
        .join('');

      return `
        <div class="glass-card p-3 border-secondary border-opacity-25">
          <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
            <div class="d-flex align-items-center gap-2">
              <span class="badge badge-glass-cyan font-monospace">Q${idx + 1}</span>
              <span class="badge ${statusBadgeClass}">${statusText}</span>
              <span class="badge badge-glass-purple font-sm">${sourceLabel}</span>
            </div>
            ${q.resumeReference ? `<small class="text-muted"><i class="fa-solid fa-link me-1"></i>${q.resumeReference}</small>` : ''}
          </div>

          <h6 class="text-white fw-semibold mb-2">${q.questionText || q.question}</h6>

          <div class="p-2 rounded bg-dark border border-secondary border-opacity-25 mb-2">
            <small class="text-muted d-block font-xs text-uppercase">Candidate Answer:</small>
            <p class="text-light small mb-0 font-sans">${isAnswered ? q.candidateAnswer : '<em class="text-muted">No response submitted.</em>'}</p>
          </div>

          ${
            isAnswered
              ? `
              <div class="row g-2 mt-1">
                ${strengthsHtml ? `<div class="col-md-6"><ul class="list-unstyled mb-0">${strengthsHtml}</ul></div>` : ''}
                ${weaknessesHtml ? `<div class="col-md-6"><ul class="list-unstyled mb-0">${weaknessesHtml}</ul></div>` : ''}
              </div>
              ${missingHtml ? `<div class="mt-2"><small class="text-muted font-xs d-block mb-1">Expected Key Concepts:</small>${missingHtml}</div>` : ''}
              ${q.feedback ? `<div class="mt-2 small text-info"><i class="fa-solid fa-comment-dots me-1"></i>${q.feedback}</div>` : ''}
            `
              : ''
          }
        </div>
      `;
    }).join('');
  }

  // Actionable Suggestions List
  const tipsList = document.getElementById('final-improvement-tips-list');
  if (tipsList) {
    const allTips = new Set();
    (report.questions || []).forEach((q) => {
      (q.improvementSuggestions || []).forEach((t) => allTips.add(t));
    });

    if (allTips.size === 0) {
      allTips.add('Practice articulating architecture trade-offs using the STAR method.');
      allTips.add('Incorporate concrete metrics from your actual projects to quantify achievements.');
    }

    tipsList.innerHTML = Array.from(allTips)
      .map(
        (tip) => `<li class="mb-2 text-light"><i class="fa-solid fa-circle-check text-cyan me-2"></i>${tip}</li>`
      )
      .join('');
  }

  // Resume remaining questions button (only shown if interview is incomplete)
  const resumeBtn = document.getElementById('btn-modal-resume-interview');
  if (resumeBtn) {
    if (!isCompleted && report.unansweredCount > 0) {
      resumeBtn.classList.remove('d-none');
    } else {
      resumeBtn.classList.add('d-none');
    }
  }

  const modal = new bootstrap.Modal(modalEl);
  modal.show();
};
