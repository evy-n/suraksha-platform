// =====================================================================
// TRAINING CONTENT
// Yeh 5 modules ka real, original educational content hai — video
// hosting infra nahi hai abhi, isliye text-based 5-minute lessons hain.
// Seed script (prisma/seed.js) inhe database mein daalta hai.
// =====================================================================

const TRAINING_MODULES = [
  {
    title: 'Spotting Phishing Emails',
    category: 'PHISHING',
    durationMinutes: 5,
    content: `Phishing emails aise emails hote hain jo asli company (bank, courier, government) se aane ka dikhava karte hain, par unka maksad tumhara password ya paisa churana hota hai.

**Kaise pehchano:**
- Sender ka email address dhyan se dekho — "support@sbi-bank.in" aur "support@sbibank-secure.info" alag hain, dusra fake ho sakta hai
- Urgency wale messages se saavdhan raho: "Your account will be blocked in 24 hours!"
- Kisi bhi link pe click karne se pehle mouse hover karo — actual URL neeche dikhega, agar mismatch lage to click mat karo
- Attachments jo unexpected hon (jaise ".exe" ya ".zip" files) kabhi mat kholo

**Agar shaq ho:**
1. Company ko unke official website/app se seedha contact karo, email ke link se nahi
2. IT/Compliance team ko turant batao
3. Email ko delete mat karo — usse forward karke report karo, phir delete karo`,
  },
  {
    title: 'Password Hygiene Basics',
    category: 'PASSWORDS',
    durationMinutes: 4,
    content: `Kamzor passwords sabse common wajah hain data breaches ki.

**Zaroori rules:**
- Har account ka password alag hona chahiye — agar ek jagah leak ho, baaki accounts safe rahenge
- Minimum 12 characters, mix of uppercase/lowercase/numbers/symbols
- "Password123" ya company ka naam jaise obvious passwords kabhi mat use karo
- Jaha bhi possible ho, Two-Factor Authentication (2FA) on karo — yeh password chori hone ke baad bhi protection deta hai

**Password Manager use karo:**
Yaad rakhna mushkil hai 20 alag-alag strong passwords — isliye ek trusted password manager (jaise Bitwarden, 1Password) use karo. Yeh sab passwords securely store karta hai, tumhe sirf ek "master password" yaad rakhna padta hai.

**Kabhi mat karo:**
- Password kisi ko phone/email/chat pe mat batao (koi legitimate company kabhi password nahi maangti)
- Password sticky note pe likh ke screen pe mat chipkao
- Same password personal aur work accounts dono mein mat use karo`,
  },
  {
    title: 'Handling Customer Data Safely',
    category: 'DATA_HANDLING',
    durationMinutes: 6,
    content: `Jab tum customer ka data (naam, phone, email, payment info) handle karte ho, tumhari responsibility hai use surakshit rakhna — yeh sirf "IT ka kaam" nahi hai.

**Basic principles:**
- Sirf utna hi data collect/access karo jitna kaam ke liye zaroori hai — "just in case" extra data mat rakho
- Customer data ko personal email/WhatsApp pe forward mat karo, sirf company ke approved systems use karo
- Spreadsheets mein customer data export karte waqt soch lo — kya yeh zaroori hai, aur file kaha save ho rahi hai
- Laptop/phone lock karo jab bhi desk chhodo, chahe 2 minute ke liye hi ho

**Third-party tools:**
Agar customer data kisi naye tool/app mein daalna hai (jaise ek naya CRM ya marketing tool), pehle apne manager/compliance team se check karo — kyun ki har naya tool ek naya risk point hai.

**Data delete requests:**
Agar koi customer bole "mera data delete karo," yeh DPDPA ke under unka legal right hai. Isse ignore mat karo — turant apne Data Rights Requests system mein log karo.`,
  },
  {
    title: 'Physical & Office Security',
    category: 'PHYSICAL_SECURITY',
    durationMinutes: 4,
    content: `Security sirf online nahi hoti — physical office security bhi utni hi important hai.

**Office mein:**
- Visitors ko akele mat chhodo sensitive areas (server room, finance desk) mein
- Confidential documents ko desk pe khula mat chhodo — "clean desk policy" follow karo
- Laptop/documents ghar le jaate waqt extra saavdhan raho, especially public transport mein

**Devices:**
- Company laptop/phone kisi aur (family member bhi) ko use karne mat do
- Lost/stolen device turant IT team ko report karo — jitni jaldi report hoga, utna kam damage hoga
- USB drives jo tumhe pata nahi kaha se aayi, unhe kabhi company laptop mein mat lagao (malware ka common source hai)

**Remote work:**
- Public WiFi (cafe, airport) pe company data access karte waqt VPN use karo agar available hai
- Ghar se kaam karte waqt bhi screen lock karo jab break lo`,
  },
  {
    title: 'What To Do If Something Goes Wrong',
    category: 'INCIDENT_RESPONSE',
    durationMinutes: 5,
    content: `Galti hona normal hai — par usse chhupana sabse badi galti hai. Jitni jaldi report hoga, utna kam damage hoga.

**Yeh sab report karne layak hai:**
- Tumne galti se ek phishing link pe click kar diya
- Tumhara laptop/phone kho gaya ya chori ho gaya
- Tumhe laga ki kisi ne tumhara account unauthorized access kiya
- Customer data galti se galat jagah bhej diya (jaise wrong email pe)
- Koi suspicious activity dekhi (jaise tumhara account kisi aur city se login dikha raha ho)

**Kya karna hai:**
1. **Panic mat karo, chhupao mat** — jitni der chhupaoge utna zyada risk badhega
2. Turant apne manager ya compliance/DPO team ko batao
3. Agar possible ho, jo bhi hua uska screenshot/detail note kar lo
4. Agar yeh ek genuine security incident hai, company ke Breach Response process ko follow karo — DPDPA ke under 72 ghante ke andar report karna mandatory hai

**Yaad rakho:** Company tumhe punish nahi karegi genuine mistake report karne ke liye. Punishment sirf tab hoti hai jab kisi ne jaanbujh kar chhupaya ho.`,
  },
];

module.exports = { TRAINING_MODULES };
