// =====================================================================
// ADMIN AUTH CONTEXT
// User Portal ke AuthContext jaisa hi pattern hai, par completely
// separate — apna state, apna token key (suraksha_admin_token),
// apna /auth/me endpoint (/api/admin/auth/me).
// =====================================================================
import React, { createContext, useContext, useState, useEffect } from 'react';
import apiClient from '../api/client';

const AdminAuthContext = createContext(null);

export function AdminAuthProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('suraksha_admin_token');
    if (!token) {
      setLoading(false);
      return;
    }
    apiClient
      .get('/auth/me')
      .then((res) => setAdmin(res.data.admin))
      .catch(() => localStorage.removeItem('suraksha_admin_token'))
      .finally(() => setLoading(false));
  }, []);

  function login(token, adminData) {
    localStorage.setItem('suraksha_admin_token', token);
    setAdmin(adminData);
  }

  function logout() {
    localStorage.removeItem('suraksha_admin_token');
    setAdmin(null);
  }

  return (
    <AdminAuthContext.Provider value={{ admin, loading, login, logout }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  return useContext(AdminAuthContext);
}
