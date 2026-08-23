// =====================================================================
// FREE COMPLIANCE CHECKER (Lead-gen tool)
// Path: /compliance-checker
// Yeh koi backend call nahi karta — client-side hi ek rough score
// calculate karta hai based on answers. Iska purpose lead-gen hai:
// score dekhne ke baad log signup karne ke liye motivated hote hain.
// =====================================================================
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import PublicNavbar from '../components/PublicNavbar';

const QUESTIONS = [
  { id: 'q1', text: 'Kya aapki website pe cookie/consent banner hai?', points: 20 },
  { id: 'q2', text: 'Kya aapke paas ek likhi hui Privacy Policy hai?', points: 20 },
  { id: 'q3', text: 'Kya aap jaante hain aapka data kaha store hota hai?', points: 15 },
  { id: 'q4', text: 'Kya aapke paas ek breach-response plan hai?', points: 15 },
  { id: 'q5', text: 'Kya aapke employees security training le chuke hain?', points: 15 },
  { id: 'q6', text: 'Kya aapki website HTTPS pe hai?', points: 15 },
];

export default function ComplianceChecker() {
  const [answers, setAnswers] = useState({});
  const [showResult, setShowResult] = useState(false);

  function toggleAnswer(id) {
    setAnswers((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function calculateScore() {
    return QUESTIONS.reduce((sum, q) => sum + (answers[q.id] ? q.points : 0), 0);
  }

  const score = calculateScore();

  function scoreColor() {
    if (score >= 70) return '#16A34A';
    if (score >= 40) return '#D97706';
    return '#DC2626';
  }

  return (
    <>
      <PublicNavbar />
      <div className="page-container">
        <h1>Free DPDPA Compliance Check</h1>
        <p style={{ color: '#6B7280' }}>2 minute mein pata karein aapka business kitna compliant hai.</p>

        {!showResult ? (
          <div className="card">
            {QUESTIONS.map((q) => (
              <label key={q.id} className="checklist-item">
                <input type="checkbox" checked={!!answers[q.id]} onChange={() => toggleAnswer(q.id)} />
                <span>{q.text}</span>
              </label>
            ))}
            <button className="btn-primary" onClick={() => setShowResult(true)}>See My Score →</button>
          </div>
        ) : (
          <div className="card" style={{ textAlign: 'center' }}>
            <h2>Your Rough Compliance Score</h2>
            <div style={{ fontSize: 56, fontWeight: 800, color: scoreColor() }}>{score}%</div>
            <p style={{ color: '#6B7280' }}>
              {score >= 70
                ? 'Achha score hai! Par DPDPA Phase 2 deadline (13 Nov 2026) se pehle poora audit zaroor karein.'
                : 'Aapka business abhi kaafi exposed hai — penalty ₹250 crore tak ja sakta hai. Turant action lena zaroori hai.'}
            </p>
            <Link to="/signup" className="btn-primary btn-hero">Get My Full Compliance Plan →</Link>
          </div>
        )}
      </div>
    </>
  );
}
