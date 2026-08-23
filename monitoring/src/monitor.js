// =====================================================================
// MONITORING SERVICE
// Yeh EK ALAG process/app hai — apna khud ka package.json, apna port,
// apna server. Iska kaam sirf itna hai: har 30 seconds mein backend
// ke /api/public/health endpoint ko ping karna, result store karna,
// aur ek simple status page + JSON API serve karna.
//
// Isko "monitoring alag rakhna" wali requirement isi liye poori karta
// hai — agar backend crash bhi ho jaye, yeh service khud alive rehke
// batayegi "backend down hai" (kyunki yeh khud backend pe depend nahi
// karti chalne ke liye, sirf health-check karne ke liye).
//
// Production mein isko ek alag server/container pe deploy karna chahiye.
// =====================================================================
const express = require('express');
const axios = require('axios');

const PORT = process.env.MONITOR_PORT || 5000;
const BACKEND_HEALTH_URL = process.env.BACKEND_HEALTH_URL || 'http://localhost:4000/api/public/health';
const CHECK_INTERVAL_MS = 30 * 1000; // 30 seconds
const MAX_HISTORY = 100; // sirf last 100 checks yaad rakhte hain (memory ke liye)

const app = express();

// In-memory history — production mein isko ek proper time-series DB
// (jaise Prometheus/InfluxDB) mein replace karna chahiye, abhi ke liye
// yeh simple aur beginner-friendly hai
let history = [];
let currentStatus = 'UNKNOWN';

async function checkBackendHealth() {
  const checkTime = new Date().toISOString();
  const start = Date.now();

  try {
    const res = await axios.get(BACKEND_HEALTH_URL, { timeout: 5000 });
    const responseTimeMs = Date.now() - start;

    currentStatus = res.status === 200 ? 'UP' : 'DEGRADED';
    history.push({ time: checkTime, status: currentStatus, responseTimeMs });
    console.log(`[Monitor] ${checkTime} — Backend is ${currentStatus} (${responseTimeMs}ms)`);
  } catch (err) {
    currentStatus = 'DOWN';
    history.push({ time: checkTime, status: 'DOWN', responseTimeMs: null, error: err.message });
    console.log(`[Monitor] ${checkTime} — Backend is DOWN (${err.message})`);
  }

  if (history.length > MAX_HISTORY) {
    history = history.slice(history.length - MAX_HISTORY);
  }
}

// Turant ek check karo start hote hi, phir har 30 sec mein
checkBackendHealth();
setInterval(checkBackendHealth, CHECK_INTERVAL_MS);

// ---- API: current status + history (JSON) ----
app.get('/api/status', (req, res) => {
  const upCount = history.filter((h) => h.status === 'UP').length;
  const uptimePercent = history.length === 0 ? 100 : Math.round((upCount / history.length) * 100);

  res.json({
    currentStatus,
    uptimePercent,
    lastChecked: history[history.length - 1]?.time || null,
    history: history.slice(-20), // recent 20 checks
  });
});

// ---- Simple HTML status page ----
app.use(express.static(__dirname + '/public'));

app.listen(PORT, () => {
  console.log(`\n📡 SuRaksha Monitoring Service running on http://localhost:${PORT}`);
  console.log(`   Status page: http://localhost:${PORT}`);
  console.log(`   Status API:  http://localhost:${PORT}/api/status`);
  console.log(`   Watching:    ${BACKEND_HEALTH_URL}\n`);
});
