// =====================================================================
// SCORE GAUGE
// Ek semi-circle gauge (speedometer-style) — security score jaise
// tools mein commonly dikhta hai. SVG arc math se banaya hai (koi
// image/library nahi), animated fill ke saath.
// =====================================================================
import React from 'react';
import { motion } from 'framer-motion';

export default function ScoreGauge({ score, size = 180, label }) {
  const r = size / 2 - 14;
  const cx = size / 2;
  const cy = size / 2;

  const angleRad = (180 - (score / 100) * 180) * (Math.PI / 180);
  const endX = cx + r * Math.cos(angleRad);
  const endY = cy - r * Math.sin(angleRad);

  const color = score >= 75 ? '#059669' : score >= 40 ? '#D97706' : '#DC2626';

  return (
    <div style={{ width: size, textAlign: 'center' }}>
      <svg width={size} height={size / 2 + 20} viewBox={`0 0 ${size} ${size / 2 + 20}`}>
        {/* Background track — full semicircle */}
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none" stroke="#E2E8F0" strokeWidth="14" strokeLinecap="round"
        />
        {/* Value arc — animated */}
        <motion.path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${endX} ${endY}`}
          fill="none" stroke={color} strokeWidth="14" strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
        />
        <text x={cx} y={cy - 6} textAnchor="middle" fontSize="30" fontWeight="700" fontFamily="var(--font-mono)" fill="var(--ink)">
          {score}
        </text>
        <text x={cx} y={cy + 16} textAnchor="middle" fontSize="11" fill="var(--slate)">/ 100</text>
      </svg>
      {label && <div className="hint-text" style={{ marginTop: 0 }}>{label}</div>}
    </div>
  );
}
