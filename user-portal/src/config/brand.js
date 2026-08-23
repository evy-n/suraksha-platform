// =====================================================================
// BRAND CONFIG
// Yeh file poore app ka "single source of truth" hai branding ke liye.
// Future mein agar logo/colors/animation change karni ho, YAHAN karo —
// baaki components isی se import karte hain, individually har jagah
// dhoondh ke change nahi karna padega.
//
// LOGO badalna ho: naya SVG "src/assets/logo.svg" mein daalo, phir
// (agar PNG chahiye) is command se regenerate karo:
//
//   node -e "const sharp=require('sharp');const fs=require('fs');
//   const svg=fs.readFileSync('src/assets/logo.svg');
//   [32,192,512].forEach(s=>sharp(svg).resize(s,s).png().toFile(`src/assets/logo-${s}.png`));"
//
// (sharp ko pehle "npm install sharp --save-dev" karna hoga agar
// tumhare local machine pe already nahi hai)
// =====================================================================
import logoSvg from '../assets/logo.svg';
import logo32 from '../assets/logo-32.png';
import logo192 from '../assets/logo-192.png';
import logo512 from '../assets/logo-512.png';

export const BRAND = {
  name: 'SuRaksha',

  logo: {
    svg: logoSvg,
    png32: logo32,
    png192: logo192,
    png512: logo512,
  },

  colors: {
    ink: '#0F172A',
    inkSoft: '#1E293B',
    primary: '#4F46E5',
    primaryDark: '#4338CA',
    primaryLight: '#EEF2FF',
    teal: '#059669',
    tealLight: '#ECFDF5',
    paper: '#F8FAFC',
    slate: '#475569',
    slateLight: '#94A3B8',
    coral: '#DC2626',
    coralLight: '#FEF2F2',
    amber: '#D97706',
    amberLight: '#FFFBEB',
    line: '#E2E8F0',
    // Chart-specific palette (recharts jaisi libraries ko literal hex
    // chahiye hota hai, CSS variables kaam nahi karte inke andar)
    chart: { primary: '#4F46E5', teal: '#059669', amber: '#D97706', coral: '#DC2626', grey: '#E2E8F0' },
  },

  // Motion — restrained/subtle rakha hai jaan-bujh kar (enterprise tool
  // hai, consumer/marketing gimmick nahi). Duration chhoti, koi bounce
  // nahi, minimal travel distance.
  motion: {
    easeOut: [0.22, 1, 0.36, 1],
    durationFast: 0.25,
    durationBase: 0.4,
    durationSlow: 0.6,
    entranceDistance: 8, // px — pehle 14-18px tha, ab subtle hai
  },
};
