// =====================================================================
// COMPLIANCE SCORE RING
// Ek simple circular progress indicator — Dashboard pe compliance %
// dikhane ke liye. Pure SVG hai, koi extra library nahi chahiye.
// =====================================================================
import React from 'react';

export default function ComplianceScoreRing({ percent }) {
  const radius = 70;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percent / 100) * circumference;

  let color = '#DC2626'; // red
  if (percent >= 75) color = '#16A34A'; // green
  else if (percent >= 40) color = '#D97706'; // amber

  return (
    <svg width="180" height="180" viewBox="0 0 180 180">
      <circle cx="90" cy="90" r={radius} fill="none" stroke="#E5E7EB" strokeWidth="14" />
      <circle
        cx="90"
        cy="90"
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth="14"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        strokeLinecap="round"
        transform="rotate(-90 90 90)"
      />
      <text x="90" y="98" textAnchor="middle" fontSize="32" fontWeight="bold" fill="#111827">
        {percent}%
      </text>
    </svg>
  );
}
