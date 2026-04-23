import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { PrismaClient } from "../src/generated/prisma/client.js";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("🌱 Seeding database...");

  // Create a default sector for testing (using valid UUID format)
  const defaultSector = await prisma.sector.upsert({
    where: { id: "a0000000-0000-4000-8000-000000000001" },
    update: {},
    create: {
      id: "a0000000-0000-4000-8000-000000000001",
      name: "Default Sector",
      base_price: 99.99,
    },
  });

  console.log(`✅ Created default sector: ${defaultSector.name} (ID: ${defaultSector.id})`);

  // Create a few more sample sectors (using valid UUID format)
  const sectors = [
    { id: "a1111111-1111-4111-8111-111111111111", name: "Automotive", base_price: 149.99 },
    { id: "a2222222-2222-4222-8222-222222222222", name: "Technology", base_price: 199.99 },
    { id: "a3333333-3333-4333-8333-333333333333", name: "Healthcare", base_price: 179.99 },
    { id: "a4444444-4444-4444-8444-444444444444", name: "Finance", base_price: 249.99 },
  ];

  for (const sector of sectors) {
    await prisma.sector.upsert({
      where: { id: sector.id },
      update: {},
      create: sector,
    });
    console.log(`✅ Created sector: ${sector.name}`);
  }

  console.log("🎉 Seeding completed successfully!");
}

main()
  .catch((e) => {
    console.error("❌ Seeding failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });