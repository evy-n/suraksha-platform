// =====================================================================
// DATA MAP CONTROLLER
// "Data Mapping Dashboard" screen — company declare karti hai ki kaunsa
// data collect hota hai, kaha se aata hai, kaha store hota hai, kis
// liye use hota hai, aur kisi third-party ko share hota hai ya nahi.
// =====================================================================
const prisma = require('../../config/db');

// POST /api/user/data-map
async function createEntry(req, res, next) {
  try {
    const { dataType, source, storageLocation, purpose, sharedWithThirdParty, thirdPartyName } = req.body;

    if (!dataType || !source || !storageLocation || !purpose) {
      return res.status(400).json({ error: 'dataType, source, storageLocation, and purpose are all required.' });
    }

    const entry = await prisma.dataMapEntry.create({
      data: {
        companyId: req.user.companyId,
        dataType,
        source,
        storageLocation,
        purpose,
        sharedWithThirdParty: !!sharedWithThirdParty,
        thirdPartyName: sharedWithThirdParty ? thirdPartyName : null,
      },
    });

    res.status(201).json({ entry });
  } catch (err) {
    next(err);
  }
}

// GET /api/user/data-map
async function listEntries(req, res, next) {
  try {
    const entries = await prisma.dataMapEntry.findMany({
      where: { companyId: req.user.companyId },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ entries });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/user/data-map/:id
async function deleteEntry(req, res, next) {
  try {
    const entry = await prisma.dataMapEntry.findUnique({ where: { id: req.params.id } });
    if (!entry || entry.companyId !== req.user.companyId) {
      return res.status(404).json({ error: 'Entry not found.' });
    }
    await prisma.dataMapEntry.delete({ where: { id: req.params.id } });
    res.json({ message: 'Deleted successfully.' });
  } catch (err) {
    next(err);
  }
}

module.exports = { createEntry, listEntries, deleteEntry };
