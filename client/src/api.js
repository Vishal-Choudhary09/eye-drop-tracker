const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    ...options
  });

  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await res.json() : null;

  if (!res.ok) {
    const message = data?.error || `Request failed (${res.status})`;
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }

  return data;
}

export const api = {
  health: () => request('/api/health'),

  // Auth & Vault Security
  authStatus: () => request('/api/auth/status'),

  register: (payload) =>
    request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  login: (payload) =>
    request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  logout: (allDevices = false) =>
    request(`/api/auth/logout${allDevices ? '?all=true' : ''}`, {
      method: 'POST'
    }),

  changePassword: (payload) =>
    request('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  getSecurityStatus: () => request('/api/security/status'),

  downloadExport: async (encrypted = true) => {
    const res = await fetch(
      `${API_BASE}/api/security/export${encrypted ? '?encrypted=true' : ''}`,
      { credentials: 'include' }
    );
    if (!res.ok) throw new Error('Could not download backup.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = encrypted
      ? 'droptrack-encrypted-backup.json'
      : 'droptrack-backup.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  // Daily tracking
  getDaily: (dateKey) =>
    request(`/api/stats/daily?dateKey=${encodeURIComponent(dateKey)}`),

  getHistory: (days, endDate) =>
    request(
      `/api/stats/history?days=${encodeURIComponent(days)}&endDate=${encodeURIComponent(endDate)}`
    ),

  createMedication: (payload) =>
    request('/api/medications', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  updateMedication: (id, payload) =>
    request(`/api/medications/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    }),

  deleteMedication: (id, permanent = false) =>
    request(
      `/api/medications/${encodeURIComponent(id)}${permanent ? '?permanent=true' : ''}`,
      { method: 'DELETE' }
    ),

  logDrop: (payload) =>
    request('/api/entries', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  updateEntry: (id, payload) =>
    request(`/api/entries/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    }),

  deleteEntry: (id) =>
    request(`/api/entries/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    }),

  undoLastDrop: (medicationId, dateKey) =>
    request(
      `/api/entries/medication/${encodeURIComponent(medicationId)}/last?dateKey=${encodeURIComponent(
        dateKey
      )}`,
      { method: 'DELETE' }
    ),

  // Reminders
  getReminders: () => request('/api/reminders'),

  updateReminders: (payload) =>
    request('/api/reminders', {
      method: 'PUT',
      body: JSON.stringify(payload)
    }),

  testReminder: (payload) =>
    request('/api/reminders/test', {
      method: 'POST',
      body: JSON.stringify(payload || {})
    }),

  checkRemindersNow: () =>
    request('/api/reminders/check-now', {
      method: 'POST'
    }),

  sendDailyTrackNow: () =>
    request('/api/reminders/send-track', {
      method: 'POST'
    }),

  connectTelegramBot: (payload) =>
    request('/api/reminders/telegram/connect', {
      method: 'POST',
      body: JSON.stringify(payload || {})
    }),

  disconnectTelegramBot: () =>
    request('/api/reminders/telegram/disconnect', {
      method: 'POST'
    })
};
