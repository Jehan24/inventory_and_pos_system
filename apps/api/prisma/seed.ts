/* Seed: first admin, default settings row, sample discount codes. Run: npm run prisma:seed */
import { DiscountKind, PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const username = (process.env.SEED_ADMIN_USERNAME ?? 'admin').toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD ?? 'Admin@12345';
  if (process.env.NODE_ENV === 'production' && password === 'Admin@12345') {
    throw new Error('Set SEED_ADMIN_PASSWORD to a non-default value in production');
  }

  const existing = await prisma.user.findUnique({ where: { username } });
  if (!existing) {
    await prisma.user.create({
      data: {
        username,
        fullName: 'Store Owner',
        role: Role.ADMIN,
        passwordHash: await bcrypt.hash(password, 10),
        mustChangePassword: true,
      },
    });
    console.log(`Created admin "${username}" (must change password at first login)`);
  } else {
    console.log(`Admin "${username}" already exists — skipped`);
  }

  await prisma.setting.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });

  const codes = [
    { code: 'WELCOME5', description: '5% off', kind: DiscountKind.PERCENT, value: 5 },
    { code: 'SAVE20', description: 'PHP 20 off', kind: DiscountKind.FIXED, value: 20 },
  ];
  for (const c of codes) {
    await prisma.discountCode.upsert({ where: { code: c.code }, update: {}, create: c });
  }
  for (const name of ['Beverages', 'Canned Goods', 'Snacks', 'Instant Noodles', 'Household', 'Personal Care']) {
    await prisma.category.upsert({ where: { name }, update: {}, create: { name } });
  }
  console.log('Seed complete');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
