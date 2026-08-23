// =====================================================================
// AUTH CONTEXT (User Portal)
// Yeh poori app mein "kaun login hai" wali state manage karta hai.
// Koi bhi component useAuth() call karke pata laga sakta hai user
// logged-in hai ya nahi, aur uska data kya hai.
// =====================================================================
import React, { createContext, useContext, useState, useEffect } from 'react';
import apiClient from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [company, setCompany] = useState(null);
  const [loading, setLoading] = useState(true);

  // App load hote hi check karo: kya koi saved token hai jo abhi bhi valid hai?
  useEffect(() => {
    const token = localStorage.getItem('suraksha_user_token');
    if (!token) {
      setLoading(false);
      return;
    }
    apiClient
      .get('/auth/me')
      .then((res) => {
        setUser(res.data.user);
        setCompany(res.data.company);
      })
      .catch(() => {
        localStorage.removeItem('suraksha_user_token');
      })
      .finally(() => setLoading(false));
  }, []);

  function login(token, userData) {
    localStorage.setItem('suraksha_user_token', token);
    setUser(userData);
  }

  function logout() {
    localStorage.removeItem('suraksha_user_token');
    setUser(null);
    setCompany(null);
  }

  return (
    <AuthContext.Provider value={{ user, company, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// Custom hook — components isko import karke seedha user data access karenge
export function useAuth() {
  return useContext(AuthContext);
}
