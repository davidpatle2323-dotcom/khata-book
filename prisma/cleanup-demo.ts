import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const DEMO_EMAIL = "owner@guptakirana.in";

async function main() {
  const confirmed = process.argv.includes("--confirm");

  const demoUser = await prisma.user.findUnique({
    where: { email: DEMO_EMAIL },
    select: {
      id: true,
      email: true,
      name: true,
      ownedBusinesses: { select: { id: true, name: true } },
    },
  });

  if (!demoUser) {
    console.log(`No demo user found for ${DEMO_EMAIL}. Nothing to remove.`);
    return;
  }

  const businessIds = demoUser.ownedBusinesses.map((b) => b.id);

  console.log("Demo account located:");
  console.log(`  User: ${demoUser.name} (${demoUser.email})`);
  console.log(`  Businesses: ${demoUser.ownedBusinesses.map((b) => b.name).join(", ") || "none"}`);

  if (!confirmed) {
    console.log("\nDry run only. Re-run with --confirm to permanently delete ONLY this demo account and its data:");
    console.log("  npx tsx prisma/cleanup-demo.ts --confirm");
    return;
  }

  await prisma.$transaction(async (tx) => {
    if (businessIds.length > 0) {
      await tx.auditLog.deleteMany({ where: { businessId: { in: businessIds } } });
      await tx.transaction.deleteMany({ where: { businessId: { in: businessIds } } });
      await tx.party.deleteMany({ where: { businessId: { in: businessIds } } });
      await tx.businessMember.deleteMany({ where: { businessId: { in: businessIds } } });
      await tx.business.deleteMany({ where: { id: { in: businessIds } } });
    }

    await tx.auditLog.deleteMany({ where: { performedBy: demoUser.id } });
    await tx.businessMember.deleteMany({ where: { userId: demoUser.id } });
    await tx.user.delete({ where: { id: demoUser.id } });
  });

  console.log("Demo account and all associated demo records deleted cleanly.");
}

main()
  .catch((err) => {
    console.error("Cleanup failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
