// =====================================================================
// NOTIFICATION SETTINGS CONTROLLER
// "Notification Settings" screen — user apna email/WhatsApp preference
// aur WhatsApp number set kar sakta hai.
// =====================================================================
const prisma = require('../../config/db');

// GET /api/user/notifications/settings
async function getSettings(req, res, next) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: { emailOptIn: true, whatsappOptIn: true, whatsappNumber: true },
    });
    res.json({ settings: user });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/user/notifications/settings — Body: { emailOptIn?, whatsappOptIn?, whatsappNumber? }
async function updateSettings(req, res, next) {
  try {
    const { emailOptIn, whatsappOptIn, whatsappNumber } = req.body;

    const user = await prisma.user.update({
      where: { id: req.user.userId },
      data: {
        ...(typeof emailOptIn === 'boolean' && { emailOptIn }),
        ...(typeof whatsappOptIn === 'boolean' && { whatsappOptIn }),
        ...(whatsappNumber !== undefined && { whatsappNumber }),
      },
      select: { emailOptIn: true, whatsappOptIn: true, whatsappNumber: true },
    });

    res.json({ settings: user });
  } catch (err) {
    next(err);
  }
}

module.exports = { getSettings, updateSettings };
