// =====================================================================
// FILE VALIDATION (Phase 10)
// Defense in depth for anything a user uploads as evidence: size cap,
// MIME allowlist, dangerous-extension blocklist, and a magic-byte
// check so a file can't just LIE about its MIME type (e.g. renaming an
// .exe to report.pdf and claiming application/pdf — the magic-byte
// check catches that the actual bytes don't start with %PDF).
//
// NOT implemented here (documented, not silently skipped):
//   - Real malware/antivirus scanning — needs an external scanning
//     service (ClamAV daemon, a cloud AV API) this sandbox has no way
//     to install or reach. `scanForMalware()` below is a clearly-
//     labeled no-op integration POINT, not a working scanner — see its
//     own comment.
// =====================================================================
const crypto = require('crypto');

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/csv',
]);

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const DANGEROUS_EXTENSIONS = new Set([
  'exe', 'sh', 'bat', 'cmd', 'com', 'scr', 'msi', 'dll', 'js', 'vbs', 'ps1', 'jar', 'app', 'apk',
]);

// Only checked for MIME types where a reliable, simple magic-byte
// signature exists. A type not listed here still passes MIME/size/
// extension checks — the magic-byte check is an ADDITIONAL layer, not
// the only one.
const MAGIC_BYTES = {
  'application/pdf': [0x25, 0x50, 0x44, 0x46], // "%PDF"
  'image/png': [0x89, 0x50, 0x4e, 0x47],
  'image/jpeg': [0xff, 0xd8, 0xff],
};

function validateFile({ buffer, mimeType, fileName, sizeBytes }) {
  const errors = [];

  if (!Number.isInteger(sizeBytes) || sizeBytes <= 0) {
    errors.push('File is empty or size could not be determined.');
  } else if (sizeBytes > MAX_FILE_SIZE_BYTES) {
    errors.push(`File exceeds the maximum allowed size of ${MAX_FILE_SIZE_BYTES} bytes.`);
  }

  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    errors.push(`MIME type "${mimeType}" is not in the allowed list.`);
  }

  const ext = String(fileName || '').split('.').pop().toLowerCase();
  if (DANGEROUS_EXTENSIONS.has(ext)) {
    errors.push(`File extension ".${ext}" is not allowed.`);
  }

  const magic = MAGIC_BYTES[mimeType];
  if (magic && buffer && buffer.length >= magic.length) {
    const header = Array.from(buffer.subarray(0, magic.length));
    const matches = magic.every((b, i) => header[i] === b);
    if (!matches) {
      errors.push('File content does not match its claimed MIME type (the file may be mislabeled or corrupted).');
    }
  }

  return { valid: errors.length === 0, errors };
}

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

// Documented no-op integration point — NOT a working malware scanner.
// Wire this to a real ClamAV daemon or a cloud AV API in production;
// calling it here without one would just fabricate a false sense of
// safety, which is worse than clearly not having the check.
async function scanForMalware(_buffer) {
  return { scanned: false, reason: 'No malware scanning service is configured in this environment.' };
}

module.exports = { validateFile, sha256, scanForMalware, ALLOWED_MIME_TYPES, MAX_FILE_SIZE_BYTES, DANGEROUS_EXTENSIONS };
