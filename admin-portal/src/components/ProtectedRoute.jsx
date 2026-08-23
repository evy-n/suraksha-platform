// =====================================================================
// PROTECTED ROUTE (Admin Portal)
// =====================================================================
import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAdminAuth } from '../context/AdminAuthContext';

export default function ProtectedRoute({ children }) {
  const { admin, loading } = useAdminAuth();

  if (loading) return <div className="page-center">Loading...</div>;
  if (!admin) return <Navigate to="/login" replace />;

  return children;
}
