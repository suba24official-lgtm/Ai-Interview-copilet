/**
 * Admin Dashboard & System Control Center
 */

document.addEventListener('DOMContentLoaded', async () => {
  if (!Auth.guard(['admin'])) return;

  await loadAdminStats();
  await loadRecruiterApprovals();
  await loadUsersList();
  await loadSystemLogs();
});

let userGrowthChartInstance = null;

const loadAdminStats = async () => {
  try {
    const res = await API.get('/admin/stats');
    const stats = res.stats;

    const totalUsersEl = document.getElementById('kpi-admin-total-users');
    if (totalUsersEl) totalUsersEl.textContent = stats.users.total;

    const recruitersEl = document.getElementById('kpi-admin-recruiters');
    if (recruitersEl) recruitersEl.textContent = stats.users.recruiters;

    const pendingEl = document.getElementById('kpi-admin-pending-recruiters');
    if (pendingEl) pendingEl.textContent = stats.users.pendingRecruiters;

    const interviewsEl = document.getElementById('kpi-admin-interviews');
    if (interviewsEl) interviewsEl.textContent = stats.interviews.total;

    // Render User Growth Chart
    renderAdminGrowthChart(stats.growthChart);
  } catch (err) {
    showToast(`Failed to load admin metrics: ${err.message}`, 'error');
  }
};

const renderAdminGrowthChart = (chartData) => {
  const ctx = document.getElementById('adminGrowthChart');
  if (!ctx || !chartData) return;

  if (userGrowthChartInstance) userGrowthChartInstance.destroy();

  userGrowthChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: chartData.labels,
      datasets: [
        {
          label: 'Platform Candidates',
          data: chartData.candidateGrowth,
          borderColor: '#38bdf8',
          backgroundColor: 'rgba(56, 189, 248, 0.1)',
          fill: true,
          tension: 0.35,
          borderWidth: 2,
        },
        {
          label: 'Interviews Conducted',
          data: chartData.interviewGrowth,
          borderColor: '#a855f7',
          backgroundColor: 'rgba(168, 85, 247, 0.1)',
          fill: true,
          tension: 0.35,
          borderWidth: 2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: '#9ca3af' } },
      },
      scales: {
        x: { grid: { color: 'rgba(255, 255, 255, 0.05)' }, ticks: { color: '#9ca3af' } },
        y: { grid: { color: 'rgba(255, 255, 255, 0.05)' }, ticks: { color: '#9ca3af' }, beginAtZero: true },
      },
    },
  });
};

const loadRecruiterApprovals = async () => {
  const tableBody = document.getElementById('recruiter-approvals-table-body');
  if (!tableBody) return;

  try {
    const res = await API.get('/admin/users?role=recruiter');
    const recruiters = res.users || [];
    const pending = recruiters.filter((r) => !r.isApproved);

    const pendingBadge = document.getElementById('pending-approval-badge-count');
    if (pendingBadge) pendingBadge.textContent = pending.length;

    if (pending.length === 0) {
      tableBody.innerHTML = `
        <tr>
          <td colspan="5" class="text-center py-4 text-muted">
            <i class="fa-solid fa-circle-check text-success fa-lg me-2"></i> All recruiter applications have been reviewed.
          </td>
        </tr>
      `;
      return;
    }

    tableBody.innerHTML = pending.map((r) => `
      <tr>
        <td>
          <div class="fw-semibold text-white">${r.name}</div>
          <small class="text-muted">${r.email}</small>
        </td>
        <td><span class="badge badge-glass-purple">Recruiter</span></td>
        <td>${new Date(r.createdAt).toLocaleDateString()}</td>
        <td><span class="badge badge-glass-cyan">Awaiting Approval</span></td>
        <td>
          <div class="btn-group btn-group-sm">
            <button class="btn btn-copilot-accent" onclick="approveRecruiterAccount('${r._id}', true)">
              <i class="fa-solid fa-check me-1"></i> Approve
            </button>
            <button class="btn btn-copilot-secondary text-danger" onclick="approveRecruiterAccount('${r._id}', false)">
              <i class="fa-solid fa-xmark me-1"></i> Reject
            </button>
          </div>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    showToast(`Error fetching recruiter approvals: ${err.message}`, 'error');
  }
};

const approveRecruiterAccount = async (id, approved) => {
  try {
    const res = await API.put(`/admin/recruiter/${id}/approve`, { approved });
    showToast(res.message || 'Recruiter status updated.', 'success');
    await loadRecruiterApprovals();
    await loadAdminStats();
  } catch (err) {
    showToast(err.message, 'error');
  }
};

const loadUsersList = async () => {
  const tableBody = document.getElementById('admin-users-table-body');
  if (!tableBody) return;

  try {
    const roleFilter = document.getElementById('admin-role-filter')?.value || 'all';
    const search = document.getElementById('admin-user-search')?.value || '';

    const res = await API.get(`/admin/users?role=${roleFilter}&search=${encodeURIComponent(search)}`);
    const users = res.users || [];

    tableBody.innerHTML = users.map((u) => {
      const roleBadge = u.role === 'admin' ? 'badge-glass-purple' : u.role === 'recruiter' ? 'badge-glass-cyan' : 'badge-glass-success';
      const statusBadge = u.isActive ? 'badge-glass-success' : 'badge bg-danger';

      return `
        <tr>
          <td>
            <div class="fw-semibold text-white">${u.name}</div>
            <small class="text-muted">${u.email}</small>
          </td>
          <td><span class="badge ${roleBadge}">${u.role.toUpperCase()}</span></td>
          <td><span class="badge ${statusBadge}">${u.isActive ? 'ACTIVE' : 'DEACTIVATED'}</span></td>
          <td><small class="text-muted">${u.lastLogin ? new Date(u.lastLogin).toLocaleDateString() : 'Never'}</small></td>
          <td>
            <button class="btn btn-sm btn-copilot-secondary" onclick="toggleUserActiveState('${u._id}')">
              <i class="fa-solid ${u.isActive ? 'fa-ban text-warning' : 'fa-check text-success'} me-1"></i>
              ${u.isActive ? 'Suspend' : 'Activate'}
            </button>
          </td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    showToast(err.message, 'error');
  }
};

const toggleUserActiveState = async (id) => {
  try {
    const res = await API.put(`/admin/users/${id}/toggle-status`);
    showToast(res.message, 'success');
    await loadUsersList();
  } catch (err) {
    showToast(err.message, 'error');
  }
};

const loadSystemLogs = async () => {
  const container = document.getElementById('admin-audit-logs-list');
  if (!container) return;

  try {
    const res = await API.get('/admin/logs?limit=15');
    const logs = res.logs || [];

    if (logs.length === 0) {
      container.innerHTML = `<p class="text-muted text-center py-3">No activity logs recorded yet.</p>`;
      return;
    }

    container.innerHTML = logs.map((log) => `
      <div class="p-2 mb-2 rounded border border-secondary border-opacity-25 d-flex justify-content-between align-items-center" style="background:rgba(255,255,255,0.02);">
        <div>
          <span class="badge badge-glass-cyan me-2 font-monospace">${log.action}</span>
          <span class="text-white font-sm">${log.details || 'Action performed'}</span>
          <div class="text-muted" style="font-size:0.75rem;">By: ${log.user?.email || 'System'} (${log.role})</div>
        </div>
        <div class="text-muted font-monospace" style="font-size:0.75rem;">
          ${new Date(log.timestamp).toLocaleTimeString()}
        </div>
      </div>
    `).join('');
  } catch (err) {
    // console.warn('Could not fetch activity logs:', err.message);
  }
};
