// =====================================================================
// COMPLIANCE EVIDENCE CONTROLLER (Phase 9)
// Wires the ComplianceControl -> Evidence -> EvidenceVersion -> Review
// chain (see schema.prisma's "COMPLIANCE EVIDENCE ARCHITECTURE"
// comment) to real, tenant-isolated API endpoints. This is deliberately
// a MINIMAL but functional surface — create/list controls, attach
// evidence with an actual validated+stored file, list findings/risks —
// not a full UI-complete feature set. It exists to prove the
// architecture is real and usable end-to-end, not just schema.
//
// FILE UPLOAD FORMAT: accepts base64-encoded file content in the JSON
// body rather than multipart/form-data, because this environment has
// no multipart parser installed (multer needs npm install, which has
// no network access here). This is a real, working, but simplified
// approach — multipart is more efficient for large files and is the
// more typical production choice; swapping to it later is a routing-
// layer change, not an architecture change (evidence.controller.js's
// validation/storage calls stay the same either way).
// =====================================================================
const prisma = require('../../config/db');
const { putObject, getObject } = require('../../utils/storage');
const { validateFile, sha256 } = require('../../utils/fileValidation');

// POST /api/user/evidence/controls
// Body: { framework, controlRef, title, description? }
async function createControl(req, res, next) {
  try {
    const { framework, controlRef, title, description } = req.body;
    if (!framework || !controlRef || !title) {
      return res.status(400).json({ error: 'framework, controlRef, and title are required.' });
    }
    const control = await prisma.complianceControl.create({
      data: { companyId: req.user.companyId, framework, controlRef, title, description: description || null, ownerUserId: req.user.userId },
    });
    res.status(201).json({ control });
  } catch (err) {
    next(err);
  }
}

// GET /api/user/evidence/controls
async function listControls(req, res, next) {
  try {
    const controls = await prisma.complianceControl.findMany({
      where: { companyId: req.user.companyId },
      orderBy: { createdAt: 'desc' },
      include: { evidence: { include: { versions: true, reviews: true } }, findings: true },
    });
    res.json({ controls });
  } catch (err) {
    next(err);
  }
}

// POST /api/user/evidence/controls/:controlId/evidence
// Body: { type, description?, fileName?, mimeType?, fileBase64? }
// fileBase64 is optional — an Evidence record can also represent a
// non-file attestation (type: "ATTESTATION") with no file at all.
async function createEvidence(req, res, next) {
  try {
    const { controlId } = req.params;
    const { type, description, fileName, mimeType, fileBase64 } = req.body;

    if (!type) return res.status(400).json({ error: 'type is required (e.g. FILE, SCAN_RESULT, ATTESTATION, GENERATED_DOCUMENT).' });

    const control = await prisma.complianceControl.findUnique({ where: { id: controlId } });
    if (!control || control.companyId !== req.user.companyId) {
      return res.status(404).json({ error: 'Control not found.' });
    }

    // Validate BEFORE creating anything — an earlier version of this
    // function created the Evidence row first and only validated the
    // file afterward, which meant a rejected upload still left behind
    // an orphan Evidence record (SUBMITTED status, no actual file,
    // findable in listControls() forever). Validating first means a
    // rejected upload creates nothing at all.
    let buffer, sizeBytes;
    if (fileBase64) {
      buffer = Buffer.from(fileBase64, 'base64');
      sizeBytes = buffer.length;
      const validation = validateFile({ buffer, mimeType, fileName, sizeBytes });
      if (!validation.valid) {
        return res.status(400).json({ error: 'File failed validation.', details: validation.errors });
      }
    }

    const evidence = await prisma.evidence.create({
      data: { controlId, companyId: req.user.companyId, type, description: description || null, createdByUserId: req.user.userId },
    });

    if (fileBase64) {
      const storageKey = await putObject(buffer, fileName);
      await prisma.evidenceVersion.create({
        data: {
          evidenceId: evidence.id,
          version: 1,
          storageKey,
          fileName: fileName || null,
          mimeType: mimeType || null,
          sizeBytes,
          checksumSha256: sha256(buffer),
        },
      });
    }

    const full = await prisma.evidence.findUnique({ where: { id: evidence.id }, include: { versions: true } });
    res.status(201).json({ evidence: full });
  } catch (err) {
    next(err);
  }
}

// GET /api/user/evidence/versions/:evidenceVersionId/download
// Authenticated, tenant-checked download — this is what
// storage.getSignedDownloadUrl() points at for the local adapter (see
// storage.js's comment on why access control lives HERE, not in a
// standalone signed URL, for the local dev adapter).
async function downloadEvidenceVersion(req, res, next) {
  try {
    const version = await prisma.evidenceVersion.findUnique({
      where: { id: req.params.evidenceVersionId },
      include: { evidence: true },
    });
    if (!version || !version.storageKey) return res.status(404).json({ error: 'File not found.' });
    if (version.evidence.companyId !== req.user.companyId) return res.status(404).json({ error: 'File not found.' });

    const buffer = await getObject(version.storageKey);
    res.setHeader('Content-Type', version.mimeType || 'application/octet-stream');
    // Content-Disposition: attachment forces a download rather than
    // inline rendering — relevant if an uploaded "evidence" file were
    // ever HTML/SVG, which could otherwise execute in-browser as if it
    // were served from this origin.
    res.setHeader('Content-Disposition', `attachment; filename="${(version.fileName || 'evidence').replace(/"/g, '')}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

// GET /api/user/evidence/findings
async function listFindings(req, res, next) {
  try {
    const findings = await prisma.finding.findMany({
      where: { companyId: req.user.companyId },
      orderBy: { createdAt: 'desc' },
      include: { risk: true, remediations: true, control: true },
    });
    res.json({ findings });
  } catch (err) {
    next(err);
  }
}

module.exports = { createControl, listControls, createEvidence, downloadEvidenceVersion, listFindings };
