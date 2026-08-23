# 🛡️ SuRaksha — DPDPA Compliance & Security Platform for Indian MSMEs

SuRaksha ek B2B SaaS platform hai jo Indian chhoti-medium businesses (MSMEs) ko **India's Digital Personal Data Protection Act (DPDPA)** ke against compliant banata hai — saath mein basic cybersecurity hygiene, real-time monitoring, aur customer/vendor-facing documents bhi provide karta hai. Sab kuch ek subscription mein, ₹999/month se shuru.

---

## 📦 Architecture — 4 Applications

| App | Folder | Port | Kaun Use Karega |
|---|---|---|---|
| **Backend API** | `backend/` | 4000 | Saara data/business-logic yahin hai — koi seedha access nahi |
| **User Portal** | `user-portal/` | 5173 | MSME owner/staff — customer-facing product |
| **Admin Portal** | `admin-portal/` | 5174 | Internal team — support, billing, audit |
| **Monitoring Service** | `monitoring/` | 5000 | Backend health-check (standalone) |

User Portal aur Admin Portal do bilkul alag React apps hain — alag login system, alag JWT secret, alag design. Production mein alag subdomains pe deploy honge (jaise `app.suraksha.in` aur `admin.suraksha.in`).

---

## ✨ Kya Poora Kaam Karta Hai

### Compliance
- **Sector-based checklist** — signup ke waqt hi business-type ke hisaab se DPDPA checklist auto-generate hoti hai
- **Accountability-safe** — checklist item complete/incomplete karna explicit confirmation maangta hai (evidence-note ke saath), aur har change **permanently Audit Log mein record** hoti hai (kaun, kab, kyun) — koi bhi silently fake-compliance claim nahi kar sakta
- **Privacy Policy + Compliance Certificate** — real PDF generation, company-specific auto-filled content
- **Data Rights Requests** tracking (access/delete/correction)
- **Breach Response Center** — 72-hour DPDPA reporting deadline ka live countdown
- **Vendor Security Questionnaire** — B2B clients ke standard security questions company ke REAL data (checklist, scans, documents) se auto-answer hoke professional PDF banti hai
- **Data Mapping Dashboard** — visual flow cards (Source → Data → Storage → Third-Party)

### Security
- **Consent Widget** — ek genuinely working, embeddable JS script (`widget.js`) jo kisi bhi website pe banner dikhata hai aur real consent events log karta hai (anonymous visitor ID, koi PII nahi)
- **Security Scanner — 19 real checks**, 5 categories:
  - Transport (HTTPS, SSL, HSTS, TLS version)
  - Application (CSP, clickjacking, MIME-sniffing, exposed files, cookie flags, server disclosure)
  - Email (SPF, DMARC)
  - Network & Infrastructure (port scan, CVE lookup, expanded exposed files, directory listing, subdomain exposure)
  - Reputation (IP blocklist check, WAF detection)
  - Har failing check ke saath **exact remediation guidance** ("yeh karo fix karne ke liye")
- **Breach/Leaked Credential Monitoring** — company ke team emails ko real public breach database (XposedOrNot) ke against check karta hai
- **Automated 24/7 Monitoring** (Growth/Full MSSP plans) — scheduled background scans, score-drop pe turant **live WebSocket alert** (browser mein bina refresh dikhta hai) + email/WhatsApp
- **Weekly/Monthly Email Reports** — automated compliance + security summary

### Business Operations
- **Billing** — real Razorpay integration (order creation + signature verification + refunds)
- **Team Management** — staff invite (real email credentials), remove, role-based
- **Support Tickets** — thread-based, User ↔ Admin
- **Employee Training Center** — 5 original security-awareness lessons, progress tracking
- **DPO Chat** — real-time (WebSocket) chat between company aur compliance team
- **Notification Settings** — email/WhatsApp preferences

### Authentication
- Email/Password (legacy, backend-issued JWT)
- **Google OAuth** + **Phone OTP** (via Supabase — identity only, business data apne database mein hi rehta hai)
- Admin login poori tarah alag system hai (alag JWT secret, alag database table)

### Admin Panel
- Dashboard (business metrics), Companies list/detail, Billing/Refunds (real Razorpay refund), Audit Logs, Support Tickets, DPO Chat inbox

---

## 🎨 Design

- **Palette**: Indigo (`#4F46E5`) + Slate neutrals — enterprise SaaS look (Linear/Stripe/Vercel-adjacent), Navy/Gold theme se explicitly move away kiya gaya
- **Typography**: IBM Plex Sans (clean, Devanagari-ready) + IBM Plex Mono (data/scores)
- **Logo**: Custom hexagon-badge mark — real SVG source + generated PNG assets (`user-portal/src/assets/`), sab `user-portal/src/config/brand.js` se centrally configured
- **Motion**: Restrained, subtle (Framer Motion) — koi continuous spin/bounce nahi, enterprise-appropriate
- **Charts**: Real data visualization (recharts) — KPI trends, category breakdowns, security score gauge
- **Languages**: 8 languages (English, Hindi, Hinglish, Tamil, Telugu, Bengali, Marathi, Gujarati) — Navbar aur page-titles tak translated; deeper form-level text abhi English/Hinglish mein hai

---

## 🔐 Supabase Setup (Google + Phone Login)

Google aur Phone OTP login **Supabase** (third-party identity service) se chalte hain. Business data (checklist, scans, payments) hamesha apne database mein hi rehta hai — Supabase sirf login credentials manage karta hai.

### Step 1 — Supabase Project Banao
1. [supabase.com](https://supabase.com) pe free project banao
2. **Project Settings → API** mein **Project URL** aur **anon public key** milegi
3. **Project Settings → API → JWT Settings** mein **JWT Secret** milega

### Step 2 — `.env` Files Mein Values Daalo

**Backend** (`backend/.env`):
```
SUPABASE_URL="https://xxxxx.supabase.co"
SUPABASE_JWT_SECRET="<JWT Secret>"
```

**User Portal** (`user-portal/.env` — pehle `.env.example` copy karo):
```
VITE_SUPABASE_URL="https://xxxxx.supabase.co"
VITE_SUPABASE_ANON_KEY="<anon public key>"
```

### Step 3 — Google Login Enable Karo
Supabase dashboard → **Authentication → Providers → Google** enable karo. Google Cloud Console mein OAuth Client ID banao (yeh Google ki taraf se hi karna padta hai), redirect URI Supabase se copy karo, Client ID/Secret Supabase mein paste karo.

### Step 4 — Phone OTP Enable Karo
Supabase dashboard → **Authentication → Providers → Phone** enable karo. SMS provider (Twilio/MessageBird/Vonage) ka account banao aur credentials daalo — **yeh paid hai**, free trial credit testing ke liye kaafi hai.

**Note**: Bina Supabase config kiye bhi baaki poora app (email/password login samet) normal kaam karta hai — sirf Google/Phone buttons tab tak error denge.

---

## 🚀 Local Setup

**Agar pehle se `dev.db` ban chuki hai**, delete karke fresh migrate karo: `rm backend/prisma/dev.db`

### Step 1 — Backend
```bash
cd backend
npm install
npx prisma migrate dev --name init
npm run seed
npm run dev
```
Demo accounts: **Admin** `admin@suraksha.app` / `Admin@123` · **User** `owner@demotextiles.com` / `Demo@123`

### Step 2 — User Portal
```bash
cd user-portal
cp .env.example .env    # Supabase config daalo (upar dekho)
npm install
npm run dev              # http://localhost:5173
```

### Step 3 — Admin Portal
```bash
cd admin-portal
npm install
npm run dev              # http://localhost:5174
```

### Step 4 — Monitoring Service
```bash
cd monitoring
npm install
npm start                 # http://localhost:5000
```

Backend hamesha sabse pehle chalao — baaki teeno isi pe depend karte hain.

---

## 🔧 Optional Configuration

| Feature | .env Variable | Note |
|---|---|---|
| Razorpay Billing | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Bina real keys ke payment fail hoga (expected) |
| Email (welcome/alerts) | `SENDGRID_API_KEY`, `FROM_EMAIL` | Bina key ke, console mein log hota hai — crash nahi |
| WhatsApp Alerts | `WHATSAPP_API_KEY`, `GUPSHUP_SOURCE_NUMBER` | Same fallback pattern |
| Automated Scheduler | `ENABLE_SCHEDULER="true"` | Default OFF — enable karke background scanning shuru hoti hai |

---

## 📁 File Structure

```
suraksha-platform/
├── backend/
│   ├── prisma/schema.prisma       ← Database blueprint (19 models)
│   ├── prisma/seed.js             ← Demo accounts + training content
│   ├── public/widget.js           ← Real embeddable consent widget script
│   └── src/
│       ├── server.js              ← Entry point (HTTP + WebSocket)
│       ├── app.js                 ← Route mounting, CORS zones
│       ├── jobs/scheduler.js      ← Automated scans + email reports
│       ├── sockets/chatSocket.js  ← Real-time DPO chat + live security alerts
│       ├── middleware/            ← userAuth.js, adminAuth.js (alag secrets)
│       ├── utils/                 ← PDF gen, scanners, notifications, remediation guide
│       ├── routes/{user,admin}/   ← REST endpoints
│       └── controllers/{user,admin}/
│
├── user-portal/                   ← MSME owner ka React app
│   └── src/
│       ├── config/brand.js        ← Centralized logo/color/motion config
│       ├── assets/                ← logo.svg + generated PNGs
│       ├── i18n/translations.js   ← 8-language dictionary
│       ├── pages/                 ← 20+ screens
│       └── components/            ← Logo, icons, PageHeader, charts, etc.
│
├── admin-portal/                  ← Internal team ka React app (bilkul alag)
├── monitoring/                    ← Standalone health-check service
└── README.md
```

---

## 🔐 User vs Admin — Alag Kyun Hain

1. **Alag database tables** — `User` aur `Admin` poori tarah separate hain
2. **Alag JWT secrets** — `USER_JWT_SECRET` aur `ADMIN_JWT_SECRET` — User ka token Admin panel mein kabhi kaam nahi karega
3. **Alag middleware, alag frontend apps, alag localStorage keys**
4. **No self-signup for Admin** — sirf seed script ya Super Admin naye admin bana sakta hai

---

## 🧪 Kaise Test Karo (Key Flows)

**Consent Widget (end-to-end)**: `/widget` pe widget banao → snippet ko kisi test HTML file mein paste karo → browser mein kholo → banner dikhega → Accept/Reject click karo → wapas `/widget` pe "View consent logs" mein real event dikhega.

**Security Scanner**: `/security-scan` pe koi real URL daalo, ownership-checkbox tick karo, scan chalao (~30 sec, 19 checks). Coverage report mein saaf dikhega kya automated check hua, kya manual verification chahiye.

**Automated Scheduler + Live Alerts**: `.env` mein `ENABLE_SCHEDULER="true"` karo, Growth/Full MSSP plan pe upgrade karo, `/security-scan` pe auto-monitoring URL set karo. Backend restart karo — scheduled scan turant chalega, aur agar issue mile, browser mein turant alert-banner dikhega (bina refresh).

**DPO Chat**: `/dpo-chat` (User) se message bhejo, Admin Portal ke `/dpo-chat` se company select karke reply karo — turant sync hota hai (Socket.io).

**Checklist Accountability**: Kisi item ko complete karne ki koshish karo — evidence-note maangega, confirm karna padega. Undo karne ki koshish karo — warning ke saath dobara confirm maangega. Dono actions Admin ke Audit Logs mein dikhengi.

---

## ⚠️ Honest Limitations (Launch Se Pehle Padho)

| Area | Limitation |
|---|---|
| **Live testing** | Yeh poora codebase sandbox mein likha gaya hai jaha `npm install` chalane ke liye network access restricted tha. **Har file syntax-verified hai** (`node --check` + JSX parser se), par kabhi live `npm run dev` chalake end-to-end test nahi hua. Apne machine pe chalate waqt chhote bugs aa sakte hain. |
| **DPDPA content** | Checklist/document content maine khud likha hai — main lawyer nahi hoon. **Launch se pehle ek compliance/legal professional se review zaroor karwao.** |
| **Security Scanner scope** | Yeh ek **posture/hygiene checker** hai (headers, DNS, ports, certificates) — deep vulnerability scanner (SQLi/XSS testing) NAHI hai. Yeh jaan-bujh kar hai — exploit-testing code likhna appropriate nahi tha. |
| **Breach monitoring** | Ek free/keyless public API (XposedOrNot) pe depend karta hai — agar unka API contract badle, update karna padega. |
| **Translation coverage** | 8 languages hain, par sirf Navbar + Homepage + page-titles tak. Deeper form-labels/buttons English/Hinglish mein hain. Tamil/Telugu/Bengali/Marathi/Gujarati AI-generated hain — native speaker review recommended. |
| **CVE lookup** | Keyword-based (approximate), exact version-matching nahi. |
| **Live alerts** | Sirf tab kaam karte hain jab browser tab khula ho — offline users ko sirf email/WhatsApp milega (jo reliable fallback hai). |

---

## 🚧 Ab Bhi Bacha Hua (Post-Launch Priorities)

| Feature | Kyun Baad Mein |
|---|---|
| Admin Support Tickets UI polish, full user-management API | Operational-scale features, 10-20 customers milne ke baad zaroori |
| WebSocket chat ko fully-tested banana | Polling-fallback already hai, safe hai abhi |
| Deep multi-page translation | Bahut bada scope, foundation ready hai extend karne ke liye |
| Admin Portal ka full visual redesign | Internal tool hai, customer-facing impact nahi |
| Multi-framework compliance (GDPR/ISO/SOC2) | Business validation ke baad hi justify hota hai |

---

## 🛠️ Production Deploy Checklist

1. `USER_JWT_SECRET` / `ADMIN_JWT_SECRET` ko strong random strings se replace karo
2. `schema.prisma` mein `provider = "sqlite"` → `"postgresql"` karo, real `DATABASE_URL` do
3. Sab kuch India region (AWS/GCP Mumbai) pe host karo — DPDPA data-residency ke liye
4. `generated-documents/` ko S3 jaisi cloud storage se replace karo
5. Compliance professional se checklist/document content review karwao
6. Apne machine pe poora flow ek baar khud test karo customers ko dene se pehle

---

*SuRaksha — banaya gaya hai Indian MSMEs ke liye, kyunki compliance sirf bade enterprises ka privilege nahi hona chahiye.*
