import axios, { AxiosError } from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('pulse_access_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const original = error.config as typeof error.config & { _retry?: boolean };
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;
      const refreshToken = localStorage.getItem('pulse_refresh_token');
      if (refreshToken) {
        try {
          const { data } = await axios.post('/api/auth/refresh', { refresh_token: refreshToken });
          localStorage.setItem('pulse_access_token', data.data.access_token);
          localStorage.setItem('pulse_refresh_token', data.data.refresh_token);
          if (original.headers) original.headers['Authorization'] = `Bearer ${data.data.access_token}`;
          return api(original);
        } catch {
          localStorage.clear();
          window.location.href = '/';
        }
      }
    }
    return Promise.reject(error);
  }
);

export const superAdminApi = axios.create({
  baseURL: '/api/super-admin',
  timeout: 15000,
});

superAdminApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('pulse_sa_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

superAdminApi.interceptors.response.use(
  (res) => res,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('pulse_sa_token');
      window.location.href = '/super-admin/login';
    }
    return Promise.reject(error);
  }
);

export default api;
