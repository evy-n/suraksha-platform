// =====================================================================
// SIDEBAR
// Admin panel ka navigation — user-portal ke top-navbar se alag,
// jaanbujh kar sidebar diya hai taaki visually bhi clear ho ki yeh
// ek bilkul alag application hai (internal tool feel).
// =====================================================================
import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAdminAuth } from '../context/AdminAuthContext';

export default function Sidebar() {
  const { admin, logout } = useAdminAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="sidebar">
      <div className="sidebar-brand">🛡️ SuRaksha <span className="admin-tag">ADMIN</span></div>
      <nav>
        <Link to="/dashboard">📊 Dashboard</Link>
        <Link to="/companies">🏢 Companies</Link>
        <Link to="/dpo-chat">💬 DPO Chat</Link>
        <Link to="/support-tickets">🎫 Support Tickets</Link>
        <Link to="/billing">💳 Billing</Link>
        <Link to="/audit-logs">📜 Audit Logs</Link>
      </nav>
      <div className="sidebar-footer">
        <div className="admin-info">{admin?.name} <br /><small>{admin?.role}</small></div>
        <button className="btn-secondary" onClick={handleLogout}>Logout</button>
      </div>
    </div>
  );
}
