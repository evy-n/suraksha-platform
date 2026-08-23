// =====================================================================
// API CLIENT
// Yeh ek pre-configured Axios instance hai jo HAMESHA backend ke
// /api/user/* routes pe hi hit karega — kabhi galti se /api/admin/*
// pe nahi jayega. Token bhi yahi automatically attach karta hai.
// =====================================================================
import axios from 'axios';

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

const apiClient = axios.create({
  baseURL: `${BASE_URL}/api/user`,
});

// Har request ke saath agar token localStorage mein hai, to usko
// Authorization header mein automatically attach kar do
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('suraksha_user_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Agar backend 401 (token expired/invalid) bheje, to user ko login
// page pe wapas bhej do
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('suraksha_user_token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default apiClient;
