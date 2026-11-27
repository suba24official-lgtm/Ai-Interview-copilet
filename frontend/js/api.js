/**
 * Centralized API & Notification Client
 */

const API_BASE = '/api';

// Toast Notification Engine
const showToast = (message, type = 'info', duration = 4000) => {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `copilot-toast toast-${type}`;

  const iconMap = {
    success: 'fa-circle-check text-success',
    error: 'fa-circle-exclamation text-danger',
    warning: 'fa-triangle-exclamation text-warning',
    info: 'fa-circle-info text-info',
  };

  toast.innerHTML = `
    <i class="fa-solid ${iconMap[type] || iconMap.info} fa-lg"></i>
    <div style="flex: 1; font-size: 0.9rem; line-height: 1.4;">${message}</div>
    <button type="button" style="background:none;border:none;color:#9ca3af;cursor:pointer;padding:2px;" onclick="this.parentElement.remove()">
      <i class="fa-solid fa-xmark"></i>
    </button>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    setTimeout(() => toast.remove(), 250);
  }, duration);
};

// Unified Fetch Client
const request = async (endpoint, options = {}) => {
  const token = localStorage.getItem('copilot_token');
  const headers = {
    ...options.headers,
  };

  // Add Authorization Bearer header if token exists and not already provided
  if (token && !headers['Authorization']) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const url = `${API_BASE}${endpoint.startsWith('/') ? endpoint : '/' + endpoint}`;

  try {
    const res = await fetch(url, {
      ...options,
      headers,
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      if (res.status === 401 && !endpoint.includes('/auth/login') && !endpoint.includes('/auth/register')) {
        // Token expired or invalid
        localStorage.removeItem('copilot_token');
        localStorage.removeItem('copilot_user');
        window.location.href = '/pages/login.html?expired=true';
      }
      throw new Error(data.message || `Request failed with status ${res.status}`);
    }

    return data;
  } catch (err) {
    throw err;
  }
};

const API = {
  get: (endpoint) => request(endpoint, { method: 'GET' }),
  post: (endpoint, body) => request(endpoint, { method: 'POST', body: JSON.stringify(body) }),
  put: (endpoint, body) => request(endpoint, { method: 'PUT', body: JSON.stringify(body) }),
  delete: (endpoint) => request(endpoint, { method: 'DELETE' }),
  upload: (endpoint, formData) => request(endpoint, { method: 'POST', body: formData }),
};
