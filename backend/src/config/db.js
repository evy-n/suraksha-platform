// =====================================================================
// DATABASE CONNECTION
// Yeh file ek hi Prisma Client instance banati hai jo poori app mein
// reuse hota hai. Har controller isko yahan se import karega — alag-alag
// jagah "new PrismaClient()" nahi likhna (isse connection leak hota hai).
// =====================================================================
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

module.exports = prisma;
