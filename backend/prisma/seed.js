// =====================================================================
// SEED SCRIPT
// Yeh script database mein starting data daalta hai:
//   1. Ek Super Admin account (jisse tum Admin Portal mein login kar sako)
//   2. Ek demo company + user (jisse tum User Portal test kar sako)
//
// Run karne ka tareeka: npm run seed
// =====================================================================
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // ---- 1. Super Admin ----
  const adminPasswordHash = await bcrypt.hash('Admin@123', 10);
  const admin = await prisma.admin.upsert({
    where: { email: 'admin@suraksha.app' },
    update: {},
    create: {
      name: 'Super Admin',
      email: 'admin@suraksha.app',
      passwordHash: adminPasswordHash,
      role: 'SUPER_ADMIN',
    },
  });
  console.log(`✅ Admin created: ${admin.email} (password: Admin@123)`);

  // ---- 2. Demo Company + Owner User ----
  const existingCompany = await prisma.company.findFirst({ where: { name: 'Demo Textiles Pvt Ltd' } });
  if (!existingCompany) {
    const company = await prisma.company.create({
      data: { name: 'Demo Textiles Pvt Ltd', sector: 'manufacturing', size: '11-50' },
    });

    const userPasswordHash = await bcrypt.hash('Demo@123', 10);
    const user = await prisma.user.create({
      data: {
        name: 'Rohit Sharma',
        email: 'owner@demotextiles.com',
        phone: '9999999999',
        passwordHash: userPasswordHash,
        role: 'OWNER',
        companyId: company.id,
      },
    });

    const { getChecklistForSector } = require('../src/utils/complianceTemplates');
    const checklistItems = getChecklistForSector(company.sector);
    await prisma.complianceItem.createMany({
      data: checklistItems.map((item) => ({
        companyId: company.id,
        title: item.title,
        category: item.category,
      })),
    });

    await prisma.subscription.create({
      data: { companyId: company.id, planType: 'STARTER', status: 'ACTIVE' },
    });

    console.log(`✅ Demo company created: ${company.name}`);
    console.log(`✅ Demo user created: ${user.email} (password: Demo@123)`);
  } else {
    console.log('ℹ️  Demo company already exists, skipping.');
  }

  // ---- 3. Training Modules (global content, not company-specific) ----
  const { TRAINING_MODULES } = require('../src/utils/trainingContent');
  const existingModulesCount = await prisma.trainingModule.count();
  if (existingModulesCount === 0) {
    await prisma.trainingModule.createMany({ data: TRAINING_MODULES });
    console.log(`✅ ${TRAINING_MODULES.length} training modules seeded.`);
  } else {
    console.log('ℹ️  Training modules already exist, skipping.');
  }

  console.log('🌱 Seeding complete!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
