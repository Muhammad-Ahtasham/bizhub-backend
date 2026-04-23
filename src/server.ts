import "dotenv/config";
import express from "express";
import cors from "cors";
import { prisma } from "./prisma.js";

const app = express();
const port = Number(process.env.PORT) || 3000;

// Middleware
app.use(express.json({
  verify: (req: any, res, buf) => {
    req.rawBody = buf;
  }
}));

// CORS Configuration
const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(",") || ["http://localhost:3000", "http://localhost:3001"];
app.use(cors({
  origin: allowedOrigins,
  credentials: true,
  optionsSuccessStatus: 200,
}));

import apiRoutes from "./routes/index.js";
app.use("/api", apiRoutes);

// Database connection check with proper error handling
prisma
  .$queryRaw`SELECT 1`
  .then(() => {
    console.log("✓ Database connected successfully");
  })
  .catch((err: Error) => {
    console.error("✗ Database connection failed:", err.message);
    process.exit(1);
  });

app.listen(port, () => {
  console.log(`✓ Server running at http://localhost:${port}`);
});
