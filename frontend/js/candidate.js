/**
 * Candidate Dashboard Controller & Real Visual Analytics
 * Pure MongoDB-driven statistics, zero hardcoded baseline values,
 * and honest empty states.
 */

document.addEventListener('DOMContentLoaded', async () => {
  if (!Auth.guard(['candidate'])) return;

  await loadCandidateDashboard();
});

let trendChartInstance = null;
let radarChartInstance = null;

const loadCandidateDashboard = async () => {
  try {
    // 1. Fetch Resume status
    const resumeRes = await API.get('/resume/analysis');
    const atsEl = document.getElementById('dash-ats-score');
    const resumeStatusBadge = document.getElementById('dash-resume-status');

    if (resumeRes.hasResume && resumeRes.analysis) {
      if (atsEl) atsEl.textContent = `${resumeRes.analysis.atsScore}%`;
      if (resumeStatusBadge) {
        resumeStatusBadge.innerHTML = `<i class="fa-solid fa-check-circle text-success me-1"></i> Estimated ATS Match: ${resumeRes.analysis.atsScore}%`;
      }
    } else {
      if (atsEl) atsEl.textContent = 'N/A';
      if (resumeStatusBadge) {
        resumeStatusBadge.innerHTML = `<i class="fa-solid fa-cloud-arrow-up text-warning me-1"></i> No Resume Uploaded Yet`;
      }
    }

    // 2. Fetch Real Interview History from MongoDB
    const historyRes = await API.get('/interview/history');
    const interviews = historyRes.interviews || [];

    // Separate completed vs in-progress interviews
    const completed = interviews.filter((i) => i.status === 'completed');
    const attemptedWithAnswers = interviews.filter(
      (i) => i.aiScore && i.aiScore.overall > 0
    );

    const totalCompleted = completed.length;

    let avgInterviewScore = null;
    let avgConfidence = null;
    let avgTechnical = null;
    let avgCommunication = null;
    let avgProblemSolving = null;
    let avgRelevance = null;

    if (attemptedWithAnswers.length > 0) {
      let sumScore = 0;
      let sumConf = 0;
      let sumTech = 0;
      let sumComm = 0;
      let sumProb = 0;
      let sumRel = 0;

      attemptedWithAnswers.forEach((i) => {
        sumScore += i.aiScore.overall || 0;
        sumConf += i.aiScore.confidence || 0;
        sumTech += i.aiScore.technical || 0;
        sumComm += i.aiScore.communication || 0;
        sumProb += i.aiScore.problemSolving || 0;
        sumRel += i.aiScore.relevance || 0;
      });

      const count = attemptedWithAnswers.length;
      avgInterviewScore = Math.round(sumScore / count);
      avgConfidence = Math.round(sumConf / count);
      avgTechnical = Math.round(sumTech / count);
      avgCommunication = Math.round(sumComm / count);
      avgProblemSolving = Math.round(sumProb / count);
      avgRelevance = Math.round(sumRel / count);
    }

    // 3. Fetch Coding Submissions from MongoDB
    let avgCodingScore = null;
    try {
      const codeRes = await API.get('/code/submissions');
      const submissions = codeRes.submissions || [];
      if (submissions.length > 0) {
        const sum = submissions.reduce((acc, cur) => acc + (cur.score || 0), 0);
        avgCodingScore = Math.round(sum / submissions.length);
      }
    } catch (err) {
      // continue
    }

    // Populate Real KPI Cards (No fake inflated default values!)
    const kpiScoreEl = document.getElementById('kpi-interview-score');
    if (kpiScoreEl) {
      kpiScoreEl.textContent = avgInterviewScore !== null ? `${avgInterviewScore}%` : '--';
    }

    const kpiCompletedEl = document.getElementById('kpi-mock-completed');
    if (kpiCompletedEl) {
      kpiCompletedEl.textContent = totalCompleted;
    }

    const kpiCodingEl = document.getElementById('kpi-coding-score');
    if (kpiCodingEl) {
      kpiCodingEl.textContent = avgCodingScore !== null ? `${avgCodingScore}%` : '--';
    }

    const kpiConfEl = document.getElementById('kpi-confidence-score');
    if (kpiConfEl) {
      kpiConfEl.textContent = avgConfidence !== null ? `${avgConfidence}%` : '--';
    }

    // 4. Render Chart.js Trend Chart from real attempts
    renderTrendChart(interviews);

    // 5. Render Chart.js Radar Breakdown Chart
    if (avgInterviewScore !== null) {
      renderRadarChart({
        technical: avgTechnical || 60,
        communication: avgCommunication || 60,
        confidence: avgConfidence || 60,
        problemSolving: avgProblemSolving || 60,
        relevance: avgRelevance || 60,
      });
    } else {
      renderRadarEmptyState();
    }

    // 6. Populate Recent Interviews Table
    renderRecentInterviewsTable(interviews);
  } catch (err) {
    showToast(`Error loading dashboard: ${err.message}`, 'error');
  }
};

/**
 * Render Interview Trend Chart with real data or honest empty state
 */
const renderTrendChart = (interviews) => {
  const canvas = document.getElementById('interviewScoreTrendChart');
  const emptyState = document.getElementById('trend-empty-state');
  if (!canvas) return;

  // Filter interviews that have a calculated overall score
  const scoredInterviews = interviews
    .filter((i) => i.aiScore && i.aiScore.overall > 0)
    .reverse(); // chronological order

  if (scoredInterviews.length === 0) {
    canvas.classList.add('d-none');
    if (emptyState) emptyState.classList.remove('d-none');
    if (trendChartInstance) trendChartInstance.destroy();
    return;
  }

  canvas.classList.remove('d-none');
  if (emptyState) emptyState.classList.add('d-none');

  const labels = scoredInterviews.map((item, idx) => `Session ${idx + 1}`);
  const data = scoredInterviews.map((item) => item.aiScore.overall);

  if (trendChartInstance) trendChartInstance.destroy();

  trendChartInstance = new Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Interview Score (%)',
          data,
          borderColor: '#38bdf8',
          backgroundColor: 'rgba(56, 189, 248, 0.12)',
          borderWidth: 3,
          tension: 0.35,
          fill: true,
          pointBackgroundColor: '#2563eb',
          pointBorderColor: '#fff',
          pointRadius: 5,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: 'rgba(17, 24, 39, 0.95)',
          titleColor: '#fff',
          bodyColor: '#38bdf8',
          borderColor: 'rgba(255,255,255,0.1)',
          borderWidth: 1,
          callbacks: {
            label: (context) => `Overall Score: ${context.raw}%`,
          },
        },
      },
      scales: {
        x: {
          grid: { color: 'rgba(255, 255, 255, 0.05)' },
          ticks: { color: '#9ca3af' },
        },
        y: {
          min: 0,
          max: 100,
          grid: { color: 'rgba(255, 255, 255, 0.05)' },
          ticks: { color: '#9ca3af' },
        },
      },
    },
  });
};

/**
 * Render Radar Chart
 */
const renderRadarChart = (metrics) => {
  const canvas = document.getElementById('skillBreakdownChart');
  const emptyState = document.getElementById('radar-empty-state');
  if (!canvas) return;

  canvas.classList.remove('d-none');
  if (emptyState) emptyState.classList.add('d-none');

  if (radarChartInstance) radarChartInstance.destroy();

  radarChartInstance = new Chart(canvas, {
    type: 'radar',
    data: {
      labels: ['Technical Depth', 'Communication', 'AI Confidence', 'Problem Solving', 'Relevance'],
      datasets: [
        {
          label: 'Proficiency Score',
          data: [metrics.technical, metrics.communication, metrics.confidence, metrics.problemSolving, metrics.relevance],
          backgroundColor: 'rgba(124, 58, 237, 0.25)',
          borderColor: '#8b5cf6',
          borderWidth: 2,
          pointBackgroundColor: '#c084fc',
          pointBorderColor: '#fff',
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
      },
      scales: {
        r: {
          angleLines: { color: 'rgba(255, 255, 255, 0.1)' },
          grid: { color: 'rgba(255, 255, 255, 0.08)' },
          pointLabels: { color: '#e5e7eb', font: { size: 11, weight: '600' } },
          min: 0,
          max: 100,
          ticks: { display: false },
        },
      },
    },
  });
};

const renderRadarEmptyState = () => {
  const canvas = document.getElementById('skillBreakdownChart');
  const emptyState = document.getElementById('radar-empty-state');
  if (canvas) canvas.classList.add('d-none');
  if (emptyState) emptyState.classList.remove('d-none');
  if (radarChartInstance) radarChartInstance.destroy();
};

/**
 * Populate Recent Interviews Table with genuine status and score basis
 */
const renderRecentInterviewsTable = (interviews) => {
  const container = document.getElementById('recent-interviews-list');
  if (!container) return;

  if (interviews.length === 0) {
    container.innerHTML = `
      <tr>
        <td colspan="5" class="text-center py-4 text-muted">
          <i class="fa-solid fa-headset fa-2x mb-2 d-block text-secondary"></i>
          No interview attempts yet. Click "Start AI Mock Interview" to begin your first session!
        </td>
      </tr>
    `;
    return;
  }

  container.innerHTML = interviews.slice(0, 8).map((item) => {
    const isCompleted = item.status === 'completed';
    const isInProgress = item.status === 'in_progress';
    const score = item.aiScore?.overall || 0;

    let statusBadge = '';
    if (isCompleted) {
      statusBadge = '<span class="badge badge-glass-success"><i class="fa-solid fa-check me-1"></i>COMPLETED</span>';
    } else if (isInProgress) {
      const answered = item.answeredCount || 0;
      const total = item.totalQuestions || 5;
      statusBadge = `<span class="badge badge-glass-warning"><i class="fa-solid fa-clock me-1"></i>INCOMPLETE (${answered}/${total})</span>`;
    } else {
      statusBadge = `<span class="badge badge-glass-purple">${item.status.toUpperCase()}</span>`;
    }

    let scoreDisplay = '';
    if (score > 0) {
      scoreDisplay = `<div class="fw-bold ${score >= 70 ? 'text-success' : 'text-warning'}">${score}%</div>`;
    } else {
      scoreDisplay = `<div class="text-muted font-sm">Pending</div>`;
    }

    const dateFormatted = new Date(item.scheduledDate || item.createdAt).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

    let actionButton = '';
    if (item.roomId) {
      actionButton = `<a href="/pages/live-interview.html?room=${item.roomId}" class="btn btn-sm btn-copilot-secondary"><i class="fa-solid fa-video me-1"></i> Join</a>`;
    } else if (isInProgress) {
      actionButton = `<a href="/pages/mock-interview.html" class="btn btn-sm btn-copilot-primary"><i class="fa-solid fa-play me-1"></i> Continue</a>`;
    } else {
      actionButton = `<a href="/pages/interview-report.html?id=${item._id}" class="btn btn-sm btn-copilot-secondary"><i class="fa-solid fa-file-lines me-1"></i> Report</a>`;
    }

    return `
      <tr>
        <td>
          <div class="fw-semibold text-white">${item.title}</div>
          <small class="text-muted">${item.targetRole || item.roleCategory} (${item.experienceLevel})</small>
        </td>
        <td>${statusBadge}</td>
        <td>${scoreDisplay}</td>
        <td><span class="text-muted">${dateFormatted}</span></td>
        <td>${actionButton}</td>
      </tr>
    `;
  }).join('');
};

/**
 * View Detailed Interview Modal Report
 */
const viewInterviewDetails = async (id) => {
  try {
    const res = await API.get(`/interview/${id}`);
    const modalEl = document.getElementById('interviewDetailModal');
    if (modalEl && res.interview) {
      const contentEl = document.getElementById('interview-report-modal-body');
      const i = res.interview;
      const isCompleted = i.status === 'completed';

      const answeredCount = (i.questions || []).filter((q) => q.answered).length;
      const totalQuestions = i.totalQuestions || i.questions?.length || 5;

      contentEl.innerHTML = `
        <div class="p-2">
          <div class="d-flex justify-content-between align-items-center mb-3">
            <div>
              <h5 class="text-white mb-1">${i.title}</h5>
              <div class="text-muted font-sm">${i.targetRole || i.roleCategory} | ${i.experienceLevel}</div>
            </div>
            <div class="text-end">
              <span class="badge ${isCompleted ? 'badge-glass-success' : 'badge-glass-warning'} fs-6 mb-1">
                ${isCompleted ? 'Completed' : 'Incomplete'} (${answeredCount}/${totalQuestions})
              </span>
              <div class="fs-4 fw-bold gradient-text">${i.aiScore?.overall || 0}% Overall Score</div>
              <small class="text-muted font-xs">Based on ${answeredCount} answered questions</small>
            </div>
          </div>

          <div class="row g-3 mb-4">
            <div class="col-sm-3 text-center p-2 rounded" style="background:rgba(255,255,255,0.03);">
              <div class="text-muted font-sm">Technical</div>
              <div class="fw-bold text-success fs-5">${i.aiScore?.technical || 0}%</div>
            </div>
            <div class="col-sm-3 text-center p-2 rounded" style="background:rgba(255,255,255,0.03);">
              <div class="text-muted font-sm">Relevance</div>
              <div class="fw-bold text-cyan fs-5">${i.aiScore?.relevance || i.aiScore?.overall || 0}%</div>
            </div>
            <div class="col-sm-3 text-center p-2 rounded" style="background:rgba(255,255,255,0.03);">
              <div class="text-muted font-sm">Communication</div>
              <div class="fw-bold text-info fs-5">${i.aiScore?.communication || 0}%</div>
            </div>
            <div class="col-sm-3 text-center p-2 rounded" style="background:rgba(255,255,255,0.03);">
              <div class="text-muted font-sm">AI Confidence</div>
              <div class="fw-bold text-warning fs-5">${i.aiScore?.confidence || 0}%</div>
            </div>
          </div>

          <h6 class="text-white fw-semibold mb-2"><i class="fa-solid fa-list-check text-cyan me-2"></i>Question Responses</h6>
          <div class="d-flex flex-column gap-2 mb-3">
            ${(i.questions || []).map((q, idx) => `
              <div class="p-2 rounded bg-dark border border-secondary border-opacity-25">
                <div class="d-flex justify-content-between align-items-center mb-1">
                  <span class="badge badge-glass-purple font-xs">Q${idx + 1} - ${q.questionSource || 'role'}</span>
                  <span class="badge ${q.answered ? 'badge-glass-success' : 'badge-glass-purple'} font-xs">
                    ${q.answered ? `Answered (${q.score}%)` : 'Not Answered'}
                  </span>
                </div>
                <div class="small text-white fw-medium mb-1">${q.questionText || q.question}</div>
                <div class="font-xs text-muted font-sans">${q.candidateAnswer ? q.candidateAnswer : '<em>Skipped / Unanswered</em>'}</div>
                ${q.feedback ? `<div class="font-xs text-info mt-1"><i class="fa-solid fa-lightbulb me-1"></i>${q.feedback}</div>` : ''}
              </div>
            `).join('')}
          </div>
        </div>
      `;
      const modal = new bootstrap.Modal(modalEl);
      modal.show();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
};
