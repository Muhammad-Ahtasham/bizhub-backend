import { prisma } from "../prisma.js";
import bcrypt from "bcryptjs";
import { deleteS3Folder } from "../utils/s3.js";
import type { CreateTenantInput, PatchTenantMeInput } from "../validation/schemas.js";

export const createTenant = async (data: CreateTenantInput) => {
  // 1. Verify Sector Exists to prevent Foreign Key crash
  const sector = await prisma.sector.findUnique({
    where: { id: data.sector_id },
  });

  if (!sector) {
    throw new Error("Sector not found");
  }

  const hashedPassword = bcrypt.hashSync(data.password, 10);

  return prisma.tenant.create({
    data: {
      ...data,
      password: hashedPassword,
      phone_number: data.phone_number || null,
    },
  });
};

export const getTenants = async () => {
  return prisma.tenant.findMany();
};

export const getTenantById = async (id: string) => {
  return prisma.tenant.findUnique({
    where: { id },
  });
};

export const updateTenantProfile = async (id: string, data: PatchTenantMeInput & { profile_image?: string | null }) => {
  return prisma.tenant.update({
    where: { id },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.full_name !== undefined && { full_name: data.full_name }),
      ...(data.phone_number !== undefined && { phone_number: data.phone_number || null }),
      ...(data.profile_image !== undefined && { profile_image: data.profile_image }),
    },
  });
};

export const updateTenantSubscription = async (id: string, status: "active" | "trialling" | "expired") => {
  return prisma.tenant.update({
    where: { id },
    data: {
      subscription_status: status,
    },
  });
};

export const paySubscription = async (id: string, amount: number) => {
  const tenant = await prisma.tenant.findUnique({
    where: { id },
    include: { sector: true }
  });

  if (!tenant) throw new Error("Tenant not found");

  if (!tenant.sector) throw new Error("Tenant is not assigned a sector");
  const requiredAmount = Number(tenant.sector.base_price);
  if (amount < requiredAmount) {
    throw new Error(`Insufficient payment. Sector base price is ${requiredAmount}`);
  }

  return prisma.tenant.update({
    where: { id },
    data: {
      subscription_status: "active"
    }
  });
};

export const setDesignatedBuyer = async (tenantId: string, buyerId: string) => {
  const buyer = await prisma.buyer.findUnique({ where: { id: buyerId } });
  if (!buyer || buyer.tenant_id !== tenantId) {
    throw new Error("Buyer not found or does not belong to this tenant.");
  }
  return prisma.tenant.update({
    where: { id: tenantId },
    data: { designated_buyer_id: buyerId },
    include: { designatedBuyer: { select: { id: true, full_name: true, email: true } } },
  });
};

export const getDesignatedBuyer = async (tenantId: string) => {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { designatedBuyer: { select: { id: true, full_name: true, email: true, phone_number: true } } },
  });
  return tenant?.designatedBuyer ?? null;
};

export const deleteTenant = async (id: string) => {
  // 1. Delete S3 Assets (Must happen BEFORE or after DB delete, but since DB delete is cascade, we just need the ID)
  await deleteS3Folder(`tenants/${id}/`);

  // 2. Delete Tenant from DB (Prisma Cascade handles all related tables)
  return prisma.tenant.delete({
    where: { id },
  });
};
