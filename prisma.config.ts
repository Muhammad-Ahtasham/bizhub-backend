import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    ...(typeof process.env.DATABASE_URL === "string"
      ? { url: process.env.DATABASE_URL }
      : {}),
  },
});
