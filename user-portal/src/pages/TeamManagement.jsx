// =====================================================================
// TEAM MANAGEMENT PAGE
// Path: /team
// Backend calls:
//   GET    /api/user/team
//   POST   /api/user/team/invite
//   DELETE /api/user/team/:userId
// =====================================================================
import React, { useEffect, useState } from 'react';
import apiClient from '../api/client';
import Navbar from '../components/Navbar';
import PageHeader from '../components/PageHeader';
import { useLanguage } from '../context/LanguageContext';
import { IconUsers } from '../components/icons';
import { useAuth } from '../context/AuthContext';

export default function TeamManagement() {
  const { t } = useLanguage();
  const [team, setTeam] = useState([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [inviting, setInviting] = useState(false);
  const [message, setMessage] = useState('');
  const { user } = useAuth();

  useEffect(() => {
    loadTeam();
  }, []);

  function loadTeam() {
    setLoading(true);
    apiClient.get('/team').then((res) => setTeam(res.data.team)).finally(() => setLoading(false));
  }

  async function handleInvite(e) {
    e.preventDefault();
    setInviting(true);
    setMessage('');
    try {
      const res = await apiClient.post('/team/invite', { name, email });
      setName('');
      setEmail('');
      loadTeam();
      setMessage(
        `✅ ${res.data.message}` +
        (res.data.devOnlyTempPassword ? ` (Dev mode — temp password: ${res.data.devOnlyTempPassword})` : '')
      );
    } catch (err) {
      setMessage('❌ ' + (err.response?.data?.error || 'Could not invite team member.'));
    } finally {
      setInviting(false);
    }
  }

  async function handleRemove(userId) {
    if (!window.confirm('Remove this team member? They will lose access immediately.')) return;
    setTeam((prev) => prev.filter((t) => t.id !== userId));
    try {
      await apiClient.delete(`/team/${userId}`);
    } catch (err) {
      loadTeam();
    }
  }

  const isOwner = user?.role === 'OWNER';

  return (
    <>
      <Navbar />
      <div className="page-container">
        <PageHeader icon={IconUsers} title={t('title_team')} description={t('desc_team')} />

        {isOwner && (
          <div className="card">
            <h3>Invite a Team Member</h3>
            <form onSubmit={handleInvite}>
              <label>Name</label>
              <input value={name} onChange={(e) => setName(e.target.value)} required />

              <label>Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />

              <button type="submit" className="btn-primary" disabled={inviting}>
                {inviting ? 'Inviting...' : 'Send Invite'}
              </button>
            </form>
            {message && <div className="info-box" style={{ marginTop: 16 }}>{message}</div>}
          </div>
        )}

        <div className="card">
          <h3>Your Team ({team.length})</h3>
          {loading ? (
            <p>Loading...</p>
          ) : (
            team.map((member) => (
              <div key={member.id} className="request-row">
                <div>
                  <b>{member.name}</b> — {member.email}
                  <div className="hint-text">{member.role} · Joined {new Date(member.createdAt).toLocaleDateString('en-IN')}</div>
                </div>
                {isOwner && member.role !== 'OWNER' && (
                  <button className="btn-secondary" onClick={() => handleRemove(member.id)}>Remove</button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </>
  );
}
