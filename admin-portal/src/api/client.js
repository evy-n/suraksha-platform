// =====================================================================
// API CLIENT (Admin Portal)
// Yeh HAMESHA /api/admin/* pe hit karega — user-portal ke client.js se
// alag token (suraksha_admin_token) use karta hai. Dono clients kabhi
// ek doosre ka token use nahi karte — yehi asli "separation" hai.
// =====================================================================
import axios from 'axios';

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

const apiClient = axios.create({
  baseURL: `${BASE_URL}/api/admin`,
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('suraksha_admin_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('suraksha_admin_token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default apiClient;
