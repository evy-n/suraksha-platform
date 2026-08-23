// =====================================================================
// STORAGE ABSTRACTION (Phase 10)
// A small interface so evidence/file storage isn't hard-wired to one
// backend. Two adapters:
//   - LOCAL (default, used in dev/this environment): writes to disk
//     OUTSIDE any statically-served directory (never under /public),
//     so a file is only reachable through an authenticated controller
//     route that explicitly reads it back via getObject() — never a
//     guessable direct URL.
//   - PRODUCTION: swap this file's exports for a real object-storage
//     adapter (S3/GCS/Azure Blob) behind the SAME putObject/getObject/
//     deleteObject/getSignedDownloadUrl interface. Not implemented
//     here — this environment has no network access to configure or
//     test a real cloud storage account. See PRODUCTION ADAPTER notes
//     at the bottom of this file for what that swap looks like.
// =====================================================================
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const STORAGE_ROOT = process.env.EVIDENCE_STORAGE_PATH || path.join(__dirname, '..', '..', 'storage', 'evidence');

function ensureDir() {
  fs.mkdirSync(STORAGE_ROOT, { recursive: true });
}

function sanitizeFileName(name) {
  // Strip anything except a safe character set, then also collapse any
  // ".." sequences that survive (e.g. "..txt" would otherwise keep its
  // dots, since "." itself is an allowed character) — not because a
  // lone ".." can escape STORAGE_ROOT here (there's no "/" left in the
  // result for it to traverse against, since "/" is stripped by the
  // same regex), but so a suggested filename can never even superficially
  // resemble a traversal attempt for anyone reading stored keys later.
  return String(name || 'file').replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.\.+/g, '_').slice(0, 100);
}

// Prevents path traversal: a storage key must be a bare filename with
// no directory components. path.basename() strips any path prefix —
// if that changes the string at all, the input tried to reference
// something outside STORAGE_ROOT (e.g. "../../etc/passwd") and is
// rejected outright rather than silently "fixed."
function sanitizeKey(key) {
  const base = path.basename(String(key || ''));
  if (!base || base !== key || base.includes('..')) {
    throw new Error('Invalid storage key.');
  }
  return base;
}

async function putObject(buffer, suggestedName) {
  ensureDir();
  const key = `${crypto.randomUUID()}-${sanitizeFileName(suggestedName)}`;
  fs.writeFileSync(path.join(STORAGE_ROOT, key), buffer);
  return key;
}

async function getObject(key) {
  const safeKey = sanitizeKey(key);
  return fs.readFileSync(path.join(STORAGE_ROOT, safeKey));
}

async function deleteObject(key) {
  const safeKey = sanitizeKey(key);
  const p = path.join(STORAGE_ROOT, safeKey);
  if (fs.existsSync(p)) fs.unlinkSync(p);
}

// The LOCAL adapter has no real "signed URL" concept (no separate
// object-storage service to sign a request against) — access control
// is instead enforced by requiring every download to go through an
// authenticated, tenant-checked controller route that calls
// getObject() itself. This function exists so callers have a single
// interface regardless of adapter; it returns a same-origin API path,
// not a standalone signed URL, and is intentionally NOT
// production-safe as "the" access control — the controller route
// behind it is what actually enforces authorization.
function getSignedDownloadUrl(evidenceVersionId) {
  return `/api/user/evidence/versions/${evidenceVersionId}/download`;
}

module.exports = { putObject, getObject, deleteObject, getSignedDownloadUrl, STORAGE_ROOT };

// =====================================================================
// PRODUCTION ADAPTER (not implemented — documented for the next step)
// Swap the four exports above for calls to a real object store, e.g.:
//   putObject(buffer, name)   -> s3.putObject({ Bucket, Key, Body: buffer })
//   getObject(key)            -> s3.getObject({ Bucket, Key }).Body
//   deleteObject(key)         -> s3.deleteObject({ Bucket, Key })
//   getSignedDownloadUrl(key) -> s3.getSignedUrl('getObject', { Bucket, Key, Expires: 300 })
// Requires: an AWS/GCS/Azure account + credentials (external
// infrastructure this sandbox cannot create or test), and the
// respective SDK package (network access to install, also unavailable
// here). Until that's configured, EVIDENCE_STORAGE_PATH controls where
// local files land — point it at a persistent volume in production if
// you deploy with the local adapter as an interim step, but a real
// object store is strongly preferred for actual production use.
// =====================================================================
