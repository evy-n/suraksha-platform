// =====================================================================
// ONBOARDING PAGE
// Path: /onboarding
// Signup ke turant baad dikhta hai — welcome message + seedha dashboard
// pe bhej deta hai. Ab celebratory moment mein small rotating seal hai
// (emoji ki jagah), motion ke saath scale-in.
// =====================================================================
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import SealMedallion from '../components/SealMedallion';

export default function Onboarding() {
  const navigate = useNavigate();
  const { company } = useAuth();

  return (
    <div className="page-center" style={{ flexDirection: 'column', gap: 28 }}>
      <motion.div
        initial={{ opacity: 0, scale: 0.7 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      >
        <SealMedallion size={130} />
      </motion.div>

      <motion.div
        className="onboarding-card"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
      >
        <h1>Welcome to SuRaksha{company ? `, ${company.name}` : ''}!</h1>
        <p>
          Humne tumhare business type ke hisaab se ek starting compliance checklist
          bana di hai. Ab tum step-by-step usse complete karke apna DPDPA compliance
          score badha sakte ho.
        </p>
        <button className="btn-primary" onClick={() => navigate('/dashboard')}>
          Go to Dashboard →
        </button>
      </motion.div>
    </div>
  );
}
