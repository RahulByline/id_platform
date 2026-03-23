import axios from 'axios';

// Frontend uses direct code config (no frontend .env).
// Local dev should stay on '/api' so Vite proxy forwards to backend.
// Change to 'https://id-platform.legatolxp.online/api' when needed.
export const apiBaseURL = '/api';

const api = axios.create({
  baseURL: apiBaseURL,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

function clearAuthAndRedirect() {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  window.location.href = '/login';
}

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const original = err.config;
    if (err.response?.status === 401 && !original._retry) {
      if (original.url?.includes('/auth/refresh')) {
        clearAuthAndRedirect();
        return Promise.reject(err);
      }
      original._retry = true;
      const refresh = localStorage.getItem('refreshToken');
      if (refresh) {
        try {
          const { data } = await api.post('/auth/refresh', { refreshToken: refresh });
          localStorage.setItem('accessToken', data.accessToken);
          original.headers.Authorization = `Bearer ${data.accessToken}`;
          return api(original);
        } catch {
          clearAuthAndRedirect();
          return Promise.reject(err);
        }
      }
      clearAuthAndRedirect();
    }
    return Promise.reject(err);
  }
);

export default api;

/** Use for window.open download URLs - works with both local and hosted backend */
export function getDownloadUrl(path) {
  const base = apiBaseURL.replace(/\/$/, '');
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${base}${p}`;
}
