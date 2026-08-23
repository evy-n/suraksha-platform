// =====================================================================
// TRAINING CONTROLLER
// "Employee Training Center" screen — modules list karta hai (saare
// users ke liye same content), aur har user ka apna progress track
// karta hai.
// =====================================================================
const prisma = require('../../config/db');

// GET /api/user/training/modules — modules + current user ka completion status
async function listModules(req, res, next) {
  try {
    const modules = await prisma.trainingModule.findMany({ orderBy: { createdAt: 'asc' } });
    const progress = await prisma.trainingProgress.findMany({ where: { userId: req.user.userId } });

    const progressMap = {};
    progress.forEach((p) => { progressMap[p.moduleId] = p; });

    const result = modules.map((m) => ({
      ...m,
      completed: progressMap[m.id]?.completed || false,
      completedAt: progressMap[m.id]?.completedAt || null,
    }));

    res.json({ modules: result });
  } catch (err) {
    next(err);
  }
}

// POST /api/user/training/modules/:id/complete
async function markComplete(req, res, next) {
  try {
    const moduleExists = await prisma.trainingModule.findUnique({ where: { id: req.params.id } });
    if (!moduleExists) return res.status(404).json({ error: 'Training module not found.' });

    const progress = await prisma.trainingProgress.upsert({
      where: { userId_moduleId: { userId: req.user.userId, moduleId: req.params.id } },
      update: { completed: true, completedAt: new Date() },
      create: { userId: req.user.userId, moduleId: req.params.id, completed: true, completedAt: new Date() },
    });

    // Checklist ke saath integration — agar "employee security awareness
    // training" item pending hai, aur user ne saare modules complete kar
    // liye hain, use bhi COMPLETED kar do
    const allModules = await prisma.trainingModule.count();
    const completedByUser = await prisma.trainingProgress.count({
      where: { userId: req.user.userId, completed: true },
    });

    let checklistAutoCompleted = false;
    if (allModules > 0 && completedByUser >= allModules) {
      const checklistItem = await prisma.complianceItem.findFirst({
        where: {
          companyId: req.user.companyId,
          title: { contains: 'employee security awareness training' },
          status: 'PENDING',
        },
      });
      if (checklistItem) {
        await prisma.complianceItem.update({
          where: { id: checklistItem.id },
          data: { status: 'COMPLETED', completedAt: new Date() },
        });
        checklistAutoCompleted = true;
      }
    }

    res.json({ progress, checklistAutoCompleted });
  } catch (err) {
    next(err);
  }
}

module.exports = { listModules, markComplete };
