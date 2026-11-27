/**
 * HR Dashboard & Scheduling Controller
 */

document.addEventListener('DOMContentLoaded', async () => {
  if (!Auth.guard(['hr', 'admin'])) return;

  await loadHRDashboard();

  // Schedule Interview Form listener
  const scheduleForm = document.getElementById('hr-schedule-form');
  if (scheduleForm) {
    scheduleForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = scheduleForm.querySelector('button[type="submit"]');

      const title = document.getElementById('sched-title').value.trim();
      const roleCategory = document.getElementById('sched-role').value;
      const candidateEmail = document.getElementById('sched-candidate-email').value.trim();
      const recruiterEmail = document.getElementById('sched-recruiter-email').value.trim();
      const scheduledDate = document.getElementById('sched-datetime').value;
      const durationMinutes = parseInt(document.getElementById('sched-duration').value || '45', 10);

      try {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-2"></i> Scheduling...';

        const res = await API.post('/hr/schedule', {
          title,
          roleCategory,
          candidateEmail,
          recruiterEmail,
          scheduledDate,
          durationMinutes,
        });

        showToast('Interview scheduled! Invitations and WebRTC room links dispatched.', 'success');
        scheduleForm.reset();

        const modalEl = document.getElementById('scheduleInterviewModal');
        const modal = bootstrap.Modal.getInstance(modalEl);
        if (modal) modal.hide();

        await loadHRDashboard();
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<i class="fa-solid fa-calendar-check me-2"></i> Confirm Schedule';
      }
    });
  }
});

const loadHRDashboard = async () => {
  try {
    const res = await API.get('/hr/dashboard');
    const stats = res.stats;

    // Populate KPIs
    const todayEl = document.getElementById('kpi-hr-today');
    if (todayEl) todayEl.textContent = stats.todaysCount;

    const pendingEl = document.getElementById('kpi-hr-pending');
    if (pendingEl) pendingEl.textContent = stats.pendingCount;

    const completedEl = document.getElementById('kpi-hr-completed');
    if (completedEl) completedEl.textContent = stats.completedCount;

    // Render Today's Interviews List
    const todayContainer = document.getElementById('hr-today-interviews-list');
    if (todayContainer) {
      if (!stats.todaysInterviews || stats.todaysInterviews.length === 0) {
        todayContainer.innerHTML = `
          <div class="empty-state py-4 text-center">
            <i class="fa-solid fa-calendar-day fa-2x text-muted mb-2"></i>
            <p class="text-muted mb-0">No interviews scheduled for today yet.</p>
          </div>
        `;
      } else {
        todayContainer.innerHTML = stats.todaysInterviews.map((item) => `
          <div class="p-3 mb-2 rounded glass-card d-flex justify-content-between align-items-center">
            <div>
              <div class="fw-semibold text-white">${item.title}</div>
              <small class="text-muted">
                Candidate: ${item.candidate?.name || item.candidate?.email || 'N/A'} | 
                Recruiter: ${item.recruiter?.name || 'Unassigned'}
              </small>
            </div>
            <div class="d-flex align-items-center gap-2">
              <span class="badge ${item.status === 'completed' ? 'badge-glass-success' : 'badge-glass-cyan'}">
                ${item.status.toUpperCase()}
              </span>
              <a href="/pages/live-interview.html?room=${item.roomId}" class="btn btn-sm btn-copilot-primary">
                <i class="fa-solid fa-video me-1"></i> Room
              </a>
            </div>
          </div>
        `).join('');
      }
    }

    // Render Upcoming Calendar Table
    const calendarTableBody = document.getElementById('hr-calendar-table-body');
    if (calendarTableBody) {
      if (!stats.upcomingCalendar || stats.upcomingCalendar.length === 0) {
        calendarTableBody.innerHTML = `
          <tr>
            <td colspan="6" class="text-center py-4 text-muted">
              No upcoming interview sessions found in the 7-day outlook.
            </td>
          </tr>
        `;
      } else {
        calendarTableBody.innerHTML = stats.upcomingCalendar.map((item) => {
          const dateStr = new Date(item.scheduledDate).toLocaleString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          });

          return `
            <tr>
              <td>
                <div class="fw-semibold text-white">${item.title}</div>
                <small class="text-muted">${item.roleCategory}</small>
              </td>
              <td>${item.candidate ? item.candidate.name : 'Unknown Candidate'}</td>
              <td>${item.recruiter ? item.recruiter.name : '<span class="text-muted">Self / Mock</span>'}</td>
              <td><span class="badge badge-glass-cyan font-monospace">${dateStr}</span></td>
              <td>
                <span class="badge ${item.attendance?.candidateJoined ? 'badge-glass-success' : 'badge-glass-purple'}">
                  ${item.attendance?.candidateJoined ? 'Attended' : 'Awaiting'}
                </span>
              </td>
              <td>
                <a href="/pages/live-interview.html?room=${item.roomId}" class="btn btn-sm btn-copilot-secondary">
                  <i class="fa-solid fa-arrow-up-right-from-square me-1"></i> Join
                </a>
              </td>
            </tr>
          `;
        }).join('');
      }
    }
  } catch (err) {
    showToast(`Error loading HR dashboard: ${err.message}`, 'error');
  }
};
