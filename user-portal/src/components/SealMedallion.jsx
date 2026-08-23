// =====================================================================
// SEAL MEDALLION — v2, simplified to match new hexagon brand mark
// =====================================================================
// Pehle yeh ek ornate, continuously-spinning 3D coin tha — alag visual
// language jo naye minimal hexagon logo se match nahi karta tha, aur
// user ko flashy/gimmicky laga. Ab yeh sirf brand mark (hexagon) ka
// bada, static version hai — same visual identity jo Navbar mein hai,
// consistent branding. Koi continuous spin/float nahi — sirf ek baar
// entrance animation (jo isko use karne wala component khud control
// karta hai, jaise Home.jsx mein already hai).
// =====================================================================
import React from 'react';
import { BRAND } from '../config/brand';

export default function SealMedallion({ size = 220 }) {
  return (
    <div className="brand-mark-display" style={{ width: size, height: size }}>
      <div className="brand-mark-glow" style={{ width: size * 1.4, height: size * 1.4 }} />
      <img src={BRAND.logo.svg} alt={BRAND.name} width={size} height={size} style={{ position: 'relative', zIndex: 1 }} />
    </div>
  );
}
