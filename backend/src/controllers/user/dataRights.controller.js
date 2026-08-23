// =====================================================================
// DATA RIGHTS REQUESTS CONTROLLER
// "Data Rights Requests Inbox" screen — jab company ka end-customer
// (jaise ek shopper ya patient) apna data delete/access karwana chahta
// hai, MSME owner yahan se track aur process karta hai.
// =====================================================================
const prisma = require('../../config/db');

// POST /api/user/data-rights — naya request log karna (owner manually enter karta hai)
async function createRequest(req, res, next) {
  try {
    const { customerEmail, requestType } = req.body;

    if (!customerEmail || !['ACCESS', 'DELETE', 'CORRECTION'].includes(requestType)) {
      return res.status(400).json({ error: 'customerEmail and a valid requestType are required.' });
    }

    const request = await prisma.dataRightsRequest.create({
      data: {
        companyId: req.user.companyId,
        customerEmail,
        requestType,
      },
    });

    res.status(201).json({ request });
  } catch (err) {
    next(err);
  }
}

// GET /api/user/data-rights
async function listRequests(req, res, next) {
  try {
    const requests = await prisma.dataRightsRequest.findMany({
      where: { companyId: req.user.companyId },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ requests });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/user/data-rights/:id  — Body: { status: "COMPLETED" | "REJECTED" }
async function updateRequest(req, res, next) {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const existing = await prisma.dataRightsRequest.findUnique({ where: { id } });
    if (!existing || existing.companyId !== req.user.companyId) {
      return res.status(404).json({ error: 'Request not found.' });
    }

    const updated = await prisma.dataRightsRequest.update({
      where: { id },
      data: { status, resolvedAt: new Date() },
    });

    res.json({ request: updated });
  } catch (err) {
    next(err);
  }
}

module.exports = { createRequest, listRequests, updateRequest };
