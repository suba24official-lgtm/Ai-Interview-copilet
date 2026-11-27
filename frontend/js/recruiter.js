/**
 * Recruiter Dashboard & AI Candidate Ranking Controller
 */

document.addEventListener('DOMContentLoaded', async () => {
  if (!Auth.guard(['recruiter', 'admin'])) return;

  await loadRecruiterDashboard();
  await loadCandidateRankings();
});

let funnelChartInstance = null;

const loadRecruiterDashboard = async () => {
  try {
    const res = await API.get('/recruiter/dashboard');
    const stats = res.stats;

    // Populate KPIs
    const openEl = document.getElementById('kpi-recruiter-open');
    if (openEl) openEl.textContent = stats.openInterviews;

    const candEl = document.getElementById('kpi-recruiter-candidates');
    if (candEl) candEl.textContent = stats.totalCandidates;

    const shortEl = document.getElementById('kpi-recruiter-shortlisted');
    if (shortEl) shortEl.textContent = stats.shortlistedCount;

    const hiringProgressEl = document.getElementById('kpi-recruiter-progress');
    if (hiringProgressEl) {
      const progressPercent = stats.totalCandidates > 0 ? Math.round((stats.shortlistedCount / stats.totalCandidates) * 100) : 40;
      hiringProgressEl.textContent = `${progressPercent}%`;
    }

    // Render Funnel Chart
    renderFunnelChart(stats.funnelData);

    // Render Scheduled Interviews
    renderScheduledInterviews(stats.scheduledInterviews || []);
  } catch (err) {
    showToast(`Failed to load recruiter stats: ${err.message}`, 'error');
  }
};

const renderScheduledInterviews = (interviews) => {
  const tableBody = document.getElementById('recruiter-interviews-table-body');
  if (!tableBody) return;

  if (!interviews || interviews.length === 0) {
    tableBody.innerHTML = `
      <tr>
        <td colspan="5" class="text-center py-4 text-muted">
          No scheduled live interviews found. You can enter a Room ID above to start or join an interview.
        </td>
      </tr>
    `;
    return;
  }

  tableBody.innerHTML = interviews.map((item) => {
    const candidateName = item.candidate?.name || 'Unassigned Candidate';
    const candidateEmail = item.candidate?.email || '';
    const dateFormatted = new Date(item.scheduledDate || item.createdAt).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    return `
      <tr>
        <td>
          <div class="fw-semibold text-white">${item.title}</div>
          <small class="text-muted">${item.roleCategory || 'Technical Interview'} (${item.durationMinutes || 45} mins)</small>
        </td>
        <td>
          <div class="text-white">${candidateName}</div>
          <small class="text-muted">${candidateEmail}</small>
        </td>
        <td>
          <span class="badge badge-glass-cyan font-monospace">${item.roomId}</span>
        </td>
        <td>
          <span class="badge ${item.status === 'ongoing' ? 'badge-glass-success' : 'badge-glass-purple'}">
            ${item.status.toUpperCase()}
          </span>
        </td>
        <td>
          <a href="/pages/live-interview.html?room=${item.roomId}" class="btn btn-sm btn-copilot-primary">
            <i class="fa-solid fa-video me-1"></i> Join Live Room
          </a>
          <a href="/pages/interview-report.html?id=${item._id}" class="btn btn-sm btn-copilot-secondary ms-1">
            <i class="fa-solid fa-file-lines me-1"></i> Report
          </a>
        </td>
      </tr>
    `;
  }).join('');
};

const quickJoinRoom = () => {
  const input = document.getElementById('quick-join-room-input');
  const roomId = input ? input.value.trim() : '';
  if (!roomId) {
    showToast('Please enter an Interview Room ID.', 'warning');
    return;
  }
  window.location.href = `/pages/live-interview.html?room=${encodeURIComponent(roomId)}`;
};

const renderFunnelChart = (funnelData) => {
  const ctx = document.getElementById('hiringFunnelChart');
  if (!ctx || !funnelData) return;

  if (funnelChartInstance) funnelChartInstance.destroy();

  funnelChartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: funnelData.labels,
      datasets: [
        {
          label: 'Candidate Volume',
          data: funnelData.data,
          backgroundColor: [
            'rgba(56, 189, 248, 0.4)',
            'rgba(99, 102, 241, 0.45)',
            'rgba(124, 58, 237, 0.5)',
            'rgba(168, 85, 247, 0.6)',
            'rgba(16, 185, 129, 0.65)',
            'rgba(245, 158, 11, 0.7)',
          ],
          borderColor: ['#38bdf8', '#6366f1', '#7c3aed', '#a855f7', '#10b981', '#f59e0b'],
          borderWidth: 1.5,
          borderRadius: 8,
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
        x: {
          grid: { display: false },
          ticks: { color: '#9ca3af', font: { size: 11 } },
        },
        y: {
          grid: { color: 'rgba(255, 255, 255, 0.05)' },
          ticks: { color: '#9ca3af' },
          beginAtZero: true,
        },
      },
    },
  });
};

const loadCandidateRankings = async () => {
  const tableBody = document.getElementById('ranked-candidates-table-body');
  if (!tableBody) return;

  try {
    const res = await API.get('/recruiter/candidates');
    const candidates = res.candidates || [];

    if (candidates.length === 0) {
      tableBody.innerHTML = `
        <tr>
          <td colspan="6" class="text-center py-4 text-muted">
            No candidate applications available currently.
          </td>
        </tr>
      `;
      return;
    }

    tableBody.innerHTML = candidates.map((c, idx) => {
      const rankBadge = idx === 0 ? '🥇 #1' : idx === 1 ? '🥈 #2' : idx === 2 ? '🥉 #3' : `#${idx + 1}`;
      const compositeClass = c.compositeScore >= 80 ? 'text-success' : c.compositeScore >= 60 ? 'text-info' : 'text-warning';

      return `
        <tr>
          <td><span class="badge badge-glass-purple font-monospace">${rankBadge}</span></td>
          <td>
            <div class="d-flex align-items-center gap-2">
              <div class="avatar-circle" style="width:34px;height:34px;font-size:0.85rem;">
                ${c.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <div class="fw-semibold text-white">${c.name}</div>
                <small class="text-muted">${c.email}</small>
              </div>
            </div>
          </td>
          <td>
            <div class="d-flex flex-wrap gap-1" style="max-width:240px;">
              ${(c.skills.slice(0, 3) || ['Full Stack']).map((s) => `<span class="badge badge-glass-cyan" style="font-size:0.7rem;">${s}</span>`).join('')}
              ${c.skills.length > 3 ? `<span class="text-muted font-sm">+${c.skills.length - 3}</span>` : ''}
            </div>
          </td>
          <td>
            <div class="fw-bold fs-5 ${compositeClass}">${c.compositeScore}%</div>
            <small class="text-muted" style="font-size:0.75rem;">ATS: ${c.atsScore}% | Mock: ${c.interviewScore}%</small>
          </td>
          <td>
            ${
              c.hasResume
                ? `<a href="${c.resumeUrl}" target="_blank" class="btn btn-sm btn-copilot-secondary">
                    <i class="fa-solid fa-file-pdf text-danger me-1"></i> View Resume
                  </a>`
                : `<span class="badge bg-secondary">No Resume</span>`
            }
          </td>
          <td>
            <div class="btn-group btn-group-sm">
              <button class="btn btn-copilot-accent" onclick="openDecisionModal('${c.id}', '${c.name}', 'shortlisted')">
                <i class="fa-solid fa-user-check me-1"></i> Shortlist
              </button>
              <button class="btn btn-copilot-secondary" onclick="openDecisionModal('${c.id}', '${c.name}', 'rejected')">
                <i class="fa-solid fa-user-xmark me-1"></i> Reject
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    showToast(`Failed to load candidates: ${err.message}`, 'error');
  }
};

let activeCandidateId = null;
let activeDecision = null;

const openDecisionModal = (candId, candName, decision) => {
  activeCandidateId = candId;
  activeDecision = decision;

  const modalEl = document.getElementById('recruiterDecisionModal');
  const titleEl = document.getElementById('decisionModalCandidateName');
  const decisionTypeEl = document.getElementById('decisionTypeDisplay');

  if (titleEl) titleEl.textContent = candName;
  if (decisionTypeEl) {
    decisionTypeEl.textContent = decision.toUpperCase();
    decisionTypeEl.className = decision === 'shortlisted' ? 'badge badge-glass-success' : 'badge badge-glass-purple';
  }

  const modal = new bootstrap.Modal(modalEl);
  modal.show();
};

const submitDecision = async () => {
  const notes = document.getElementById('decisionNotesInput')?.value || '';
  const btn = document.getElementById('btn-submit-decision');

  try {
    if (btn) btn.disabled = true;
    const res = await API.post('/recruiter/decision', {
      candidateId: activeCandidateId,
      decision: activeDecision,
      notes,
    });

    showToast(res.message || 'Status updated!', 'success');
    const modalEl = document.getElementById('recruiterDecisionModal');
    const modal = bootstrap.Modal.getInstance(modalEl);
    if (modal) modal.hide();

    await loadRecruiterDashboard();
    await loadCandidateRankings();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
};
