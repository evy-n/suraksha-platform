// =====================================================================
// PROTECTED ROUTE
// Iske andar jo bhi page wrap hoga, woh sirf tab dikhega jab user
// logged-in ho. Agar nahi hai, seedha /login pe bhej deta hai.
// =====================================================================
import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) return <div className="page-center">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;

  return children;
}
