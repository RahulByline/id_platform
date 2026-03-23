import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  // Create roles
  const roles = await Promise.all([
    prisma.role.upsert({
      where: { name: 'admin' },
      update: {},
      create: {
        name: 'admin',
        description: 'Full platform access',
      },
    }),
    prisma.role.upsert({
      where: { name: 'instructional_designer' },
      update: {},
      create: {
        name: 'instructional_designer',
        description: 'Create and manage instructional design projects',
      },
    }),
    prisma.role.upsert({
      where: { name: 'reviewer' },
      update: {},
      create: {
        name: 'reviewer',
        description: 'Review and approve project outputs',
      },
    }),
  ]);

  console.log('Roles seeded:', roles.map((r) => r.name));

  // Create demo organization
  const org = await prisma.organization.upsert({
    where: { id: 1 },
    update: {},
    create: {
      name: 'Demo Organization',
      industry: 'Education Technology',
      websiteUrl: 'https://example.com',
      description: 'Demo organization for testing',
    },
  });

  // Create admin user (password: Admin123!)
  const adminRole = await prisma.role.findUnique({ where: { name: 'admin' } });
  const passwordHash = await bcrypt.hash('Admin123!', 10);

  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@example.com' },
    update: {},
    create: {
      fullName: 'Admin User',
      email: 'admin@example.com',
      passwordHash,
      roleId: adminRole.id,
      organizationId: org.id,
      isActive: true,
    },
  });

  console.log('Admin user created:', adminUser.email);
  console.log('Default password: Admin123!');

  // Create designer user (password: Designer123!)
  const designerRole = await prisma.role.findUnique({
    where: { name: 'instructional_designer' },
  });
  const designerHash = await bcrypt.hash('Designer123!', 10);

  const designerUser = await prisma.user.upsert({
    where: { email: 'designer@example.com' },
    update: {},
    create: {
      fullName: 'Instructional Designer',
      email: 'designer@example.com',
      passwordHash: designerHash,
      roleId: designerRole.id,
      organizationId: org.id,
      isActive: true,
    },
  });

  console.log('Designer user created:', designerUser.email);
  console.log('Default password: Designer123!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
