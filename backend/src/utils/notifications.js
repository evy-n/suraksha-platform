// =====================================================================
// NOTIFICATIONS UTILITY
// Real SendGrid (email) aur Gupshup (WhatsApp) REST APIs ko call karta
// hai — koi extra npm package nahi, seedha "https" module se.
//
// IMPORTANT: Agar .env mein keys nahi hain (jaisa local dev mein hoga
// jab tak tum khud SendGrid/Gupshup account nahi banate), yeh functions
// silently console.log kar dete hain instead of crash karne ke — taaki
// local development mein baaki app kaam karta rahe bina notification
// keys ke bhi.
// =====================================================================
const https = require('https');

const SENDGRID_API_KEY = process.env.SENDGRID_API_KEY;
const FROM_EMAIL = process.env.FROM_EMAIL || 'notifications@suraksha.app';
const WHATSAPP_API_KEY = process.env.WHATSAPP_API_KEY;
const GUPSHUP_SOURCE_NUMBER = process.env.GUPSHUP_SOURCE_NUMBER;

function httpsPostJson(hostname, path, headers, bodyObj) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(bodyObj);
    const req = https.request(
      {
        hostname,
        path,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload), ...headers },
        timeout: 10000,
      },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => resolve({ statusCode: res.statusCode, body: data }));
      }
    );
    req.on('timeout', () => { req.destroy(); reject(new Error('Request timed out')); });
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

// ---- EMAIL (via SendGrid) ----
async function sendEmail(to, subject, htmlContent) {
  if (!SENDGRID_API_KEY) {
    console.log(`[Notifications] (No SENDGRID_API_KEY configured) Would send email to ${to}: "${subject}"`);
    return { sent: false, reason: 'not_configured' };
  }

  try {
    const result = await httpsPostJson(
      'api.sendgrid.com',
      '/v3/mail/send',
      { Authorization: `Bearer ${SENDGRID_API_KEY}` },
      {
        personalizations: [{ to: [{ email: to }] }],
        from: { email: FROM_EMAIL },
        subject,
        content: [{ type: 'text/html', value: htmlContent }],
      }
    );
    return { sent: result.statusCode >= 200 && result.statusCode < 300, statusCode: result.statusCode };
  } catch (err) {
    console.error('[Notifications] Email send failed:', err.message);
    return { sent: false, reason: err.message };
  }
}

// ---- WHATSAPP (via Gupshup) ----
async function sendWhatsApp(toPhoneNumber, message) {
  if (!WHATSAPP_API_KEY || !toPhoneNumber) {
    console.log(`[Notifications] (No WHATSAPP_API_KEY or phone number) Would send WhatsApp to ${toPhoneNumber}: "${message}"`);
    return { sent: false, reason: 'not_configured' };
  }

  try {
    const result = await httpsPostJson(
      'api.gupshup.io',
      '/wa/api/v1/msg',
      { apikey: WHATSAPP_API_KEY, 'Content-Type': 'application/x-www-form-urlencoded' },
      { channel: 'whatsapp', source: GUPSHUP_SOURCE_NUMBER, destination: toPhoneNumber, message: JSON.stringify({ type: 'text', text: message }) }
    );
    return { sent: result.statusCode >= 200 && result.statusCode < 300, statusCode: result.statusCode };
  } catch (err) {
    console.error('[Notifications] WhatsApp send failed:', err.message);
    return { sent: false, reason: err.message };
  }
}

// ---- HELPER: dono channels pe bhejo (user ki preference respect karke) ----
async function notifyUser(user, subject, message) {
  const results = {};
  if (user.emailOptIn) {
    results.email = await sendEmail(user.email, subject, `<p>${message}</p>`);
  }
  if (user.whatsappOptIn && user.whatsappNumber) {
    results.whatsapp = await sendWhatsApp(user.whatsappNumber, `${subject}\n\n${message}`);
  }
  return results;
}

module.exports = { sendEmail, sendWhatsApp, notifyUser };
