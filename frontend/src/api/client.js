const API_BASE_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
const SESSION_KEY = 'fieldwork.session';

export const readSession = () => {
  try {
    const stored = JSON.parse(localStorage.getItem(SESSION_KEY));
    return stored?.token && stored?.user ? stored : null;
  } catch {
    return null;
  }
};

export const saveSession = (session) => {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
};

export const clearSession = () => {
  localStorage.removeItem(SESSION_KEY);
};

async function request(path, { method = 'GET', body } = {}) {
  const session = readSession();
  const headers = { Accept: 'application/json' };
  const isFormData = body instanceof FormData;

  if (body !== undefined && !isFormData) headers['Content-Type'] = 'application/json';
  if (session?.token) headers.Authorization = `Bearer ${session.token}`;

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      ...(body !== undefined ? { body: isFormData ? body : JSON.stringify(body) } : {}),
    });
  } catch {
    throw new Error('Unable to reach the API. Check the server and API URL, then try again.');
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && session?.token) {
      clearSession();
      window.dispatchEvent(new Event('session-expired'));
    }
    throw new Error(payload.message || `Request failed (${response.status})`);
  }

  return payload;
}

export const api = {
  register: (details) => request('/auth/register', { method: 'POST', body: details }),
  login: (details) => request('/auth/login', { method: 'POST', body: details }),
  tasks: {
    list: () => request('/tasks'),
    create: (task) => request('/tasks', { method: 'POST', body: task }),
    update: (id, task) => request(`/tasks/${encodeURIComponent(id)}`, { method: 'PUT', body: task }),
    setStatus: (id, status) => request(`/tasks/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: { status } }),
    remove: (id) => request(`/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },
};