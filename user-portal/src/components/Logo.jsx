// =====================================================================
// LOGO — v3, asset-based
// Ab yeh direct "src/assets/logo.svg" file se load hota hai — poora
// visual asset ek jagah hai (BRAND.logo.svg se, dekho config/brand.js).
// Future mein logo badalna ho, bas assets/logo.svg replace karo, yeh
// component khud-ba-khud naya logo use karega.
// =====================================================================
import React from 'react';
import { BRAND } from '../config/brand';

export default function Logo({ size = 32, withWordmark = false }) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
      <img src={BRAND.logo.svg} alt={BRAND.name} width={size} height={size} />
      {withWordmark && <span className="sr-wordmark">{BRAND.name}</span>}
    </div>
  );
}
