import { prisma } from "../prisma.js";
import type { CreateSectorInput } from "../validation/schemas.js";

export const createSector = async (data: CreateSectorInput) => {
  return prisma.sector.create({
    data,
  });
};

export const getSectors = async () => {
  return prisma.sector.findMany();
};
