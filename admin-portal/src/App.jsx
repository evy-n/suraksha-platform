// =====================================================================
// APP.JSX — ROUTING (Admin Portal)
// =====================================================================
import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';

import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Companies from './pages/Companies';
import CompanyDetail from './pages/CompanyDetail';
import DPOChat from './pages/DPOChat';
import AdminBilling from './pages/AdminBilling';
import AuditLogs from './pages/AuditLogs';
import AdminSupportTickets from './pages/AdminSupportTickets';
import ProtectedRoute from './components/ProtectedRoute';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<Login />} />

      <Route path="/dashboard" element={
        <ProtectedRoute><Dashboard /></ProtectedRoute>
      } />
      <Route path="/companies" element={
        <ProtectedRoute><Companies /></ProtectedRoute>
      } />
      <Route path="/companies/:id" element={
        <ProtectedRoute><CompanyDetail /></ProtectedRoute>
      } />
      <Route path="/dpo-chat" element={
        <ProtectedRoute><DPOChat /></ProtectedRoute>
      } />
      <Route path="/billing" element={
        <ProtectedRoute><AdminBilling /></ProtectedRoute>
      } />
      <Route path="/audit-logs" element={
        <ProtectedRoute><AuditLogs /></ProtectedRoute>
      } />
      <Route path="/support-tickets" element={
        <ProtectedRoute><AdminSupportTickets /></ProtectedRoute>
      } />

      <Route path="*" element={<div className="page-center">404 — Page not found</div>} />
    </Routes>
  );
}
