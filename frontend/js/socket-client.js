/**
 * Real-time Socket.io Client for Live Notifications & Room Events
 */

let socket = null;

const initUserSocket = () => {
  if (typeof io === 'undefined') return;

  const user = Auth.getUser();
  if (!user) return;

  const token = Auth.getToken();
  socket = io({
    auth: { token },
  });

  socket.on('connect', () => {
    // console.log('[Socket] Connected to real-time server with id:', socket.id);
    socket.emit('join-user-channel', user.id || user._id);
  });

  // Real-time notification receiver
  socket.on('notification:new', (notif) => {
    showToast(`<strong>${notif.title}</strong><br>${notif.message}`, notif.type || 'info', 6000);

    // Update unread badge counter in topbar
    const badgeEl = document.getElementById('notification-unread-count');
    if (badgeEl) {
      const current = parseInt(badgeEl.textContent || '0', 10);
      badgeEl.textContent = current + 1;
      badgeEl.classList.remove('d-none');
    }

    // Prepend to notification menu if open
    const menuEl = document.getElementById('notification-dropdown-list');
    if (menuEl) {
      const item = document.createElement('a');
      item.href = notif.link || '#';
      item.className = 'notification-item unread';
      item.innerHTML = `
        <div class="d-flex justify-content-between align-items-center mb-1">
          <strong class="text-white font-sm">${notif.title}</strong>
          <span class="badge badge-glass-cyan" style="font-size:0.7rem;">Just now</span>
        </div>
        <p class="mb-0 text-muted" style="font-size:0.82rem;">${notif.message}</p>
      `;
      menuEl.prepend(item);
    }
  });

  return socket;
};

// Auto initialize on dashboard pages
document.addEventListener('DOMContentLoaded', () => {
  if (Auth.getToken()) {
    initUserSocket();
  }
});
