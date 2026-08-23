// =====================================================================
// APP.JSX — ROUTING
// Yeh file define karti hai ki kaunsa URL kaunsa page dikhaega.
//
// Do zones hain:
//   1. PUBLIC (no login needed): Home, Pricing, Compliance Checker, Login, Signup
//   2. PROTECTED (ProtectedRoute ke andar): Dashboard, Checklist, Billing, etc.
// =====================================================================
import React from 'react';
import { Routes, Route } from 'react-router-dom';

// Public / Marketing pages
import Home from './pages/Home';
import PricingPublic from './pages/PricingPublic';
import ComplianceChecker from './pages/ComplianceChecker';
import Login from './pages/Login';
import Signup from './pages/Signup';
import AuthCallback from './pages/AuthCallback';
import OnboardingSetup from './pages/OnboardingSetup';

// Protected / App pages
import Onboarding from './pages/Onboarding';
import Dashboard from './pages/Dashboard';
import Checklist from './pages/Checklist';
import DocumentGenerator from './pages/DocumentGenerator';
import WidgetBuilder from './pages/WidgetBuilder';
import DataRights from './pages/DataRights';
import CompanySettings from './pages/CompanySettings';
import BreachReports from './pages/BreachReports';
import SecurityScanner from './pages/SecurityScanner';
import Billing from './pages/Billing';
import NotificationSettings from './pages/NotificationSettings';
import DPOChat from './pages/DPOChat';
import DataMapping from './pages/DataMapping';
import TeamManagement from './pages/TeamManagement';
import SupportTickets from './pages/SupportTickets';
import TrainingCenter from './pages/TrainingCenter';
import VendorQuestionnaire from './pages/VendorQuestionnaire';
import Profile from './pages/Profile';

import ProtectedRoute from './components/ProtectedRoute';

export default function App() {
  return (
    <Routes>
      {/* ---- PUBLIC MARKETING PAGES ---- */}
      <Route path="/" element={<Home />} />
      <Route path="/pricing" element={<PricingPublic />} />
      <Route path="/compliance-checker" element={<ComplianceChecker />} />
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route path="/onboarding-setup" element={<OnboardingSetup />} />

      {/* ---- PROTECTED APP PAGES ---- */}
      <Route path="/onboarding" element={
        <ProtectedRoute><Onboarding /></ProtectedRoute>
      } />
      <Route path="/dashboard" element={
        <ProtectedRoute><Dashboard /></ProtectedRoute>
      } />
      <Route path="/checklist" element={
        <ProtectedRoute><Checklist /></ProtectedRoute>
      } />
      <Route path="/documents" element={
        <ProtectedRoute><DocumentGenerator /></ProtectedRoute>
      } />
      <Route path="/widget" element={
        <ProtectedRoute><WidgetBuilder /></ProtectedRoute>
      } />
      <Route path="/data-rights" element={
        <ProtectedRoute><DataRights /></ProtectedRoute>
      } />
      <Route path="/breach-reports" element={
        <ProtectedRoute><BreachReports /></ProtectedRoute>
      } />
      <Route path="/security-scan" element={
        <ProtectedRoute><SecurityScanner /></ProtectedRoute>
      } />
      <Route path="/billing" element={
        <ProtectedRoute><Billing /></ProtectedRoute>
      } />
      <Route path="/notification-settings" element={
        <ProtectedRoute><NotificationSettings /></ProtectedRoute>
      } />
      <Route path="/dpo-chat" element={
        <ProtectedRoute><DPOChat /></ProtectedRoute>
      } />
      <Route path="/data-mapping" element={
        <ProtectedRoute><DataMapping /></ProtectedRoute>
      } />
      <Route path="/team" element={
        <ProtectedRoute><TeamManagement /></ProtectedRoute>
      } />
      <Route path="/support" element={
        <ProtectedRoute><SupportTickets /></ProtectedRoute>
      } />
      <Route path="/training" element={
        <ProtectedRoute><TrainingCenter /></ProtectedRoute>
      } />
      <Route path="/vendor-questionnaire" element={
        <ProtectedRoute><VendorQuestionnaire /></ProtectedRoute>
      } />
      <Route path="/settings" element={
        <ProtectedRoute><CompanySettings /></ProtectedRoute>
      } />
      <Route path="/profile" element={
        <ProtectedRoute><Profile /></ProtectedRoute>
      } />

      <Route path="*" element={<div className="page-center">404 — Page not found</div>} />
    </Routes>
  );
}
