import axios from 'axios';


const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  timeout: 10000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Automatically handle 401 errors
api.interceptors.response.use(
  (response) => response, 
  (error) => {
    const token = localStorage.getItem('token');
    const isAuthRoute = error.config?.url?.includes('/auth/');

    if (error.response?.status === 401 && token && !isAuthRoute) {

      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }

    return Promise.reject(error);
  }
);

export default api;
