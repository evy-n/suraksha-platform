// =====================================================================
// RAZORPAY UTILITY
// Yeh Razorpay ke REST API ko directly call karta hai (Node ke built-in
// "https" module se) — koi extra "razorpay" npm package ki zaroorat
// nahi. Isse dependency count kam rehta hai aur exactly pata chalta hai
// ki request/response mein kya ja-aa raha hai (beginner ke liye padhna
// aasan).
//
// Docs: https://razorpay.com/docs/api/orders/
// =====================================================================
const https = require('https');
const crypto = require('crypto');

const KEY_ID = process.env.RAZORPAY_KEY_ID;
const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET;

// Distinguishes "Razorpay definitely did not do the thing" from
// "we don't actually know what happened." This distinction is the
// whole point of the refund-safety fix below: a network timeout does
// NOT mean the refund failed — Razorpay may have processed it and the
// response was simply lost in transit. Treating every error the same
// way (assume failure, revert local state) risks a double-refund if
// the admin retries after what was actually a successful-but-
// unconfirmed call.
class RazorpayConfirmedError extends Error {
  constructor(message) {
    super(message);
    this.name = 'RazorpayConfirmedError';
    this.confirmed = true; // safe to assume the operation did NOT happen
  }
}
class RazorpayAmbiguousError extends Error {
  constructor(message) {
    super(message);
    this.name = 'RazorpayAmbiguousError';
    this.confirmed = false; // outcome unknown — do NOT assume failure
  }
}

function razorpayRequest(path, method, body) {
  return new Promise((resolve, reject) => {
    if (!KEY_ID || !KEY_SECRET) {
      // No request was ever sent — definitively nothing happened at Razorpay.
      return reject(new RazorpayConfirmedError('Razorpay keys are not configured in .env (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET).'));
    }

    const payload = body ? JSON.stringify(body) : null;
    const auth = Buffer.from(`${KEY_ID}:${KEY_SECRET}`).toString('base64');

    const req = https.request(
      {
        hostname: 'api.razorpay.com',
        path,
        method,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Basic ${auth}`,
          ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
        },
        timeout: 10000,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            try {
              resolve(JSON.parse(data));
            } catch (e) {
              // Razorpay said 2xx (request WAS accepted/processed) but
              // sent an unparseable body — the operation likely
              // happened; we just can't read the confirmation details.
              // Ambiguous about the details, but NOT about whether it
              // happened, so callers checking `.confirmed` on a
              // resolved promise don't need this distinction — only
              // rejections carry it. Resolve with a minimal object
              // rather than losing the "it succeeded" signal.
              resolve({ id: null, status: 'unknown', raw: data });
            }
            return;
          }

          let parsedError = null;
          try { parsedError = JSON.parse(data); } catch (e) { /* body wasn't JSON */ }

          if (res.statusCode >= 400 && res.statusCode < 500) {
            // Razorpay explicitly rejected the request (bad params,
            // invalid payment ID, already refunded, etc.) — this IS a
            // confirmed outcome: the operation definitely did not happen.
            reject(new RazorpayConfirmedError(parsedError?.error?.description || `Razorpay rejected the request (HTTP ${res.statusCode}).`));
          } else {
            // 5xx or anything else unexpected — Razorpay's own server
            // had a problem AFTER receiving our request. We cannot
            // tell from this alone whether the operation was applied
            // before the error occurred.
            reject(new RazorpayAmbiguousError(parsedError?.error?.description || `Razorpay server error (HTTP ${res.statusCode}) — outcome could not be confirmed.`));
          }
        });
      }
    );

    // Timeout and network-level errors happen with no response at all
    // — by definition we cannot know whether Razorpay received and
    // acted on the request before the connection dropped.
    req.on('timeout', () => { req.destroy(); reject(new RazorpayAmbiguousError('Razorpay request timed out — outcome could not be confirmed.')); });
    req.on('error', (err) => reject(new RazorpayAmbiguousError(`Network error contacting Razorpay: ${err.message}`)));
    if (payload) req.write(payload);
    req.end();
  });
}

// amountInPaise: Razorpay hamesha paise mein amount leta hai (₹999 = 99900)
async function createOrder(amountInPaise, receipt) {
  return razorpayRequest('/v1/orders', 'POST', {
    amount: amountInPaise,
    currency: 'INR',
    receipt,
  });
}

// Payment ke baad Razorpay checkout widget se 3 values milti hain:
// razorpay_order_id, razorpay_payment_id, razorpay_signature.
// Hume verify karna hai ki yeh signature genuinely Razorpay ne banaya
// hai (HMAC SHA256, key_secret se) — warna koi bhi fake "payment
// successful" bol ke free mein plan activate kar sakta hai.
function verifySignature(orderId, paymentId, signature) {
  if (!KEY_SECRET) return false;
  const expected = crypto
    .createHmac('sha256', KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return timingSafeEqualHex(expected, signature);
}

// WEBHOOK signature verification — separate secret from KEY_SECRET
// (Razorpay dashboard → Webhooks → its own signing secret), computed
// over the raw request body (not the parsed/re-serialized JSON, which
// can differ byte-for-byte from what Razorpay actually signed).
function verifyWebhookSignature(rawBody, signature) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !signature || !rawBody) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  return timingSafeEqualHex(expected, signature);
}

// Constant-time comparison so signature checking doesn't leak timing
// information about how many leading characters matched (defense in
// depth — HMAC forgery is already computationally infeasible, but this
// costs nothing and is the standard-practice way to compare secrets).
function timingSafeEqualHex(expectedHex, providedHex) {
  if (typeof providedHex !== 'string' || providedHex.length !== expectedHex.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(expectedHex, 'hex'), Buffer.from(providedHex, 'hex'));
  } catch (e) {
    return false; // providedHex wasn't valid hex of the right length
  }
}

// Admin panel se refund issue karne ke liye — real Razorpay refund API
async function refundPayment(razorpayPaymentId, amountInPaise) {
  return razorpayRequest(`/v1/payments/${razorpayPaymentId}/refund`, 'POST', {
    amount: amountInPaise,
  });
}

module.exports = { createOrder, verifySignature, verifyWebhookSignature, refundPayment, RazorpayConfirmedError, RazorpayAmbiguousError };
