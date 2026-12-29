import { Prisma, PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_PROD_SEED !== "true"
  ) {
    console.error(
      "Refusing to run demo seed in production. Set ALLOW_PROD_SEED=true only if intentional."
    );
    process.exit(1);
  }

  const email = "owner@guptakirana.in";
  const passwordHash = await bcrypt.hash("Khata@2026", 12);

  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      name: "Suresh Gupta",
      email,
      phone: "+919876543210",
      passwordHash,
      role: "OWNER",
      preferredLanguage: "EN",
    },
  });

  let business = await prisma.business.findFirst({
    where: { ownerId: user.id, name: "Gupta Kirana & General Store" },
  });

  if (!business) {
    business = await prisma.business.create({
      data: {
        ownerId: user.id,
        name: "Gupta Kirana & General Store",
        phone: "+919876543210",
        upiId: "guptakirana@okicici",
        gstin: "27AABCU9603R1ZM",
        currency: "INR",
        address: "Shop No. 14, Main Market Road, Pune, Maharashtra 411001",
      },
    });
  }

  const partyFixtures = [
    {
      name: "Rajesh Sharma",
      phone: "+919811111111",
      type: "CUSTOMER" as const,
      notes: "Monthly household groceries",
      txs: [
        { type: "GAVE" as const, amount: "2450.00", mode: "CASH" as const, note: "Ration bill", billNumber: "INV-101", daysAgo: 12 },
        { type: "GOT" as const, amount: "1000.00", mode: "UPI" as const, note: "Part payment via GPay", billNumber: null, daysAgo: 5 },
        { type: "GAVE" as const, amount: "820.50", mode: "CASH" as const, note: "Oil & spices", billNumber: "INV-118", daysAgo: 1 },
      ],
    },
    {
      name: "Priya Verma",
      phone: "+919822222222",
      type: "CUSTOMER" as const,
      notes: "Regular bakery items",
      txs: [
        { type: "GAVE" as const, amount: "1500.00", mode: "CASH" as const, note: "Dry fruits pack", billNumber: "INV-105", daysAgo: 8 },
        { type: "GOT" as const, amount: "1500.00", mode: "UPI" as const, note: "Full settlement", billNumber: null, daysAgo: 2 },
      ],
    },
    {
      name: "Shree Laxmi Wholesale",
      phone: "+919833333333",
      type: "SUPPLIER" as const,
      notes: "Atta, rice & dal distributor",
      txs: [
        { type: "GOT" as const, amount: "18500.00", mode: "BANK" as const, note: "Stock credit received", billNumber: "WS-882", daysAgo: 10 },
        { type: "GAVE" as const, amount: "8000.00", mode: "BANK" as const, note: "NEFT partial payment", billNumber: null, daysAgo: 3 },
      ],
    },
    {
      name: "Amit Patel",
      phone: "+919844444444",
      type: "CUSTOMER" as const,
      notes: "Tea stall owner",
      txs: [
        { type: "GAVE" as const, amount: "3200.00", mode: "CASH" as const, note: "Milk & sugar crate", billNumber: "INV-112", daysAgo: 4 },
      ],
    },
  ];

  for (const fixture of partyFixtures) {
    let party = await prisma.party.findFirst({
      where: { businessId: business.id, name: fixture.name },
    });

    if (!party) {
      party = await prisma.party.create({
        data: {
          businessId: business.id,
          name: fixture.name,
          phone: fixture.phone,
          type: fixture.type,
          notes: fixture.notes,
        },
      });

      for (const txItem of fixture.txs) {
        const txDate = new Date();
        txDate.setDate(txDate.getDate() - txItem.daysAgo);

        const created = await prisma.transaction.create({
          data: {
            businessId: business.id,
            partyId: party.id,
            type: txItem.type,
            amount: new Prisma.Decimal(txItem.amount),
            paymentMode: txItem.mode,
            note: txItem.note,
            billNumber: txItem.billNumber,
            transactionDate: txDate,
            createdBy: user.id,
          },
        });

        await prisma.auditLog.create({
          data: {
            businessId: business.id,
            entityType: "TRANSACTION",
            entityId: created.id,
            action: "CREATE",
            newValue: {
              partyName: party.name,
              type: txItem.type,
              amount: txItem.amount,
              paymentMode: txItem.mode,
            },
            ipAddress: "127.0.0.1",
            userAgent: "prisma-seed",
            performedBy: user.id,
          },
        });
      }
    }
  }

  console.log("Seed complete.");
  console.log("Demo login -> Email: owner@guptakirana.in | Password: Khata@2026");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
