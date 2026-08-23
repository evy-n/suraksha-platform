// =====================================================================
// ICON LIBRARY
// Ek consistent, hand-picked SVG icon set — emoji ki jagah. Sab icons
// same stroke-width/style follow karte hain taaki professional aur
// cohesive dikhein. color = "currentColor" se parent ka text-color
// inherit karte hain, isliye CSS se easily re-color ho sakte hain.
//
// Usage: <IconShield size={20} />
// =====================================================================
import React from 'react';

function base(props) {
  return {
    width: props.size || 20,
    height: props.size || 20,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    className: props.className, // taaki <IconX className="..."/> se CSS class apply ho sake
  };
}

export const IconShield = (p) => (
  <svg {...base(p)}><path d="M12 3l7 3v6c0 4.5-3 8-7 9-4-1-7-4.5-7-9V6l7-3z"/><path d="M9 12l2 2 4-4"/></svg>
);
export const IconChecklist = (p) => (
  <svg {...base(p)}><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 10l2 2 4-4M8 16h6"/></svg>
);
export const IconDocument = (p) => (
  <svg {...base(p)}><path d="M7 3h7l4 4v14a1 1 0 01-1 1H7a1 1 0 01-1-1V4a1 1 0 011-1z"/><path d="M14 3v4h4M9 13h6M9 17h6"/></svg>
);
export const IconCookie = (p) => (
  <svg {...base(p)}><circle cx="12" cy="12" r="8"/><circle cx="9" cy="10" r="1" fill="currentColor"/><circle cx="14" cy="9" r="1" fill="currentColor"/><circle cx="15" cy="14" r="1" fill="currentColor"/><circle cx="10" cy="15" r="1" fill="currentColor"/></svg>
);
export const IconUserShield = (p) => (
  <svg {...base(p)}><circle cx="9" cy="8" r="3"/><path d="M4 20c0-3.5 2.5-6 5-6s3.2.6 4 1.3"/><path d="M17 12l3.5 1.5v3c0 2-1.5 3.5-3.5 4-2-.5-3.5-2-3.5-4v-3L17 12z"/></svg>
);
export const IconAlertTriangle = (p) => (
  <svg {...base(p)}><path d="M12 4l9 16H3L12 4z"/><path d="M12 10v4M12 17h.01"/></svg>
);
export const IconRadar = (p) => (
  <svg {...base(p)}><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1" fill="currentColor"/><path d="M12 3v2M21 12h-2"/></svg>
);
export const IconMap = (p) => (
  <svg {...base(p)}><path d="M9 4L4 6v14l5-2 6 2 5-2V4l-5 2-6-2z"/><path d="M9 4v14M15 6v14"/></svg>
);
export const IconChat = (p) => (
  <svg {...base(p)}><path d="M4 5h16v11H8l-4 4V5z"/><path d="M8 9h8M8 12h5"/></svg>
);
export const IconCreditCard = (p) => (
  <svg {...base(p)}><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/></svg>
);
export const IconBell = (p) => (
  <svg {...base(p)}><path d="M6 10a6 6 0 0112 0c0 4 1.5 5.5 1.5 5.5H4.5S6 14 6 10z"/><path d="M10 18a2 2 0 004 0"/></svg>
);
export const IconUsers = (p) => (
  <svg {...base(p)}><circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14c2.5.3 4.5 2.3 4.5 6"/></svg>
);
export const IconHeadset = (p) => (
  <svg {...base(p)}><path d="M4 13a8 8 0 0116 0v4a2 2 0 01-2 2h-1v-6h3M4 17v-4h3v6H5a1 1 0 01-1-1z"/></svg>
);
export const IconGraduationCap = (p) => (
  <svg {...base(p)}><path d="M2 8l10-4 10 4-10 4-10-4z"/><path d="M6 10v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5M22 8v6"/></svg>
);
export const IconClipboardCheck = (p) => (
  <svg {...base(p)}><rect x="6" y="4" width="12" height="17" rx="1.5"/><path d="M9 3.5h6v2H9zM9.5 13l2 2 3.5-3.5"/></svg>
);
export const IconSettings = (p) => (
  <svg {...base(p)}><circle cx="12" cy="12" r="3"/><path d="M19.4 13.5a1.7 1.7 0 000-3l1-1.7-1.7-1.7-1.7 1a1.7 1.7 0 00-3 0l-1-1.7-1.7 1.7 1 1.7a1.7 1.7 0 000 3l-1 1.7 1.7 1.7 1.7-1a1.7 1.7 0 003 0l1 1.7 1.7-1.7z"/></svg>
);
export const IconGrid = (p) => (
  <svg {...base(p)}><rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/></svg>
);
export const IconLogout = (p) => (
  <svg {...base(p)}><path d="M9 4H5a1 1 0 00-1 1v14a1 1 0 001 1h4M16 17l5-5-5-5M21 12H9"/></svg>
);
export const IconArrowRight = (p) => (
  <svg {...base(p)}><path d="M5 12h14M13 6l6 6-6 6"/></svg>
);
export const IconCheck = (p) => (
  <svg {...base(p)}><path d="M5 12l5 5L19 8"/></svg>
);
export const IconBuilding = (p) => (
  <svg {...base(p)}><rect x="5" y="3" width="14" height="18" rx="1"/><path d="M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1M10 21v-4h4v4"/></svg>
);
export const IconChevronDown = (p) => (
  <svg {...base(p)}><path d="M6 9l6 6 6-6"/></svg>
);
