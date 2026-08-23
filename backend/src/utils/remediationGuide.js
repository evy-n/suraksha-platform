// =====================================================================
// REMEDIATION GUIDE
// Har check ke liye "exactly yeh karo fix karne ke liye" — sirf
// "problem hai" batana kaafi nahi, MSME owner (jo technical nahi hai)
// ko exact next-step chahiye. Yeh sabse zyada value-add hai bina kisi
// naye scanning technology ke.
// =====================================================================

const REMEDIATION = {
  'HTTPS Enforced': 'Apne hosting provider se ek free SSL certificate lo (jaise Let\'s Encrypt) aur HTTP se HTTPS pe redirect set karo. Zyadatar hosting panels (cPanel, Hostinger, GoDaddy) mein yeh 1-click option hota hai.',
  'HSTS Header': 'Apne server config (nginx/Apache) mein yeh header add karo: `Strict-Transport-Security: max-age=31536000; includeSubDomains`. Agar WordPress use karte ho, "HTTP Headers" plugin se bhi ho sakta hai.',
  'Content-Security-Policy': 'Ek basic CSP header add karo: `Content-Security-Policy: default-src \'self\'`. Isse start karo, phir jo external scripts/fonts use karte ho unhe allow-list mein add karo.',
  'Clickjacking Protection': 'Server config mein yeh header add karo: `X-Frame-Options: SAMEORIGIN`. Yeh attackers ko tumhari site ko invisible iframe mein embed karne se rokta hai.',
  'MIME-Sniffing Protection': 'Yeh header add karo: `X-Content-Type-Options: nosniff`. Zyadatar modern hosting/CDN providers (Cloudflare) mein yeh ek toggle se on ho jata hai.',
  'SSL Certificate': 'Apne SSL certificate ko renew karo — agar auto-renewal on nahi hai (jaise Let\'s Encrypt ka certbot), use turant enable karo taaki dobara expire na ho.',
  'Exposed Sensitive Files': 'Apne server/hosting config mein `.env`, `.git`, aur backup files ko web-accessible directory se bahar rakho, ya `.htaccess`/nginx rules se unhe explicitly block karo.',
  'SPF Record (Email)': 'Apne domain provider (GoDaddy/Namecheap/etc.) ke DNS settings mein ek TXT record add karo: `v=spf1 include:_spf.yourmailprovider.com ~all` — apne email provider ki exact SPF value unki documentation mein milegi.',
  'DMARC Record (Email)': 'DNS mein `_dmarc` subdomain pe ek TXT record add karo: `v=DMARC1; p=quarantine; rua=mailto:you@yourdomain.com` — yeh tumhe batayega bhi jab koi tumhare domain se fake email bhejne ki koshish kare.',
  'Open Port Scan': 'Apne server/hosting provider ke firewall settings mein in ports ko public internet se block karo, sirf zaroori IPs ko allow karo.',
  'TLS Version': 'Server config mein TLS 1.0/1.1 ko explicitly disable karo, sirf TLS 1.2 aur 1.3 allow karo. Nginx mein: `ssl_protocols TLSv1.2 TLSv1.3;`',
  'Cookie Security Flags': 'Apne application code mein cookies set karte waqt `Secure`, `HttpOnly`, aur `SameSite=Strict` (ya Lax) flags add karo.',
  'Server Version Disclosure': 'Server config mein version-disclosure off karo — nginx mein `server_tokens off;`, Apache mein `ServerTokens Prod`.',
  'Known CVE Lookup': 'Apne server software (nginx/Apache/PHP/etc.) ko latest stable version pe update karo — purane versions mein known, publicly-documented vulnerabilities hoti hain.',
  'Expanded Exposed Files': 'In files ko public web root se hatao ya access-block karo — inme se kuch mein passwords/API keys ho sakti hain.',
  'Directory Listing': 'Server config mein directory listing off karo — nginx mein `autoindex off;`, Apache mein `Options -Indexes`.',
  'Subdomain Exposure': 'In subdomains ko review karo — agar internal/admin tools hain, unhe VPN ya IP-whitelist ke peeche rakho.',
  'Blocklist / Reputation': 'Sabse pehle root cause fix karo (malware/spam script hata do agar hai), phir blocklist provider ki website pe jaake delisting request submit karo.',
  'WAF Detection': 'Cloudflare ka free plan (cloudflare.com) enable karo apne domain pe — DNS change se hota hai, koi code change nahi chahiye.',
};

function getRemediation(checkName) {
  return REMEDIATION[checkName] || null;
}

module.exports = { getRemediation };
