import { prisma } from "../prisma.js";
import bcrypt from "bcryptjs";
import type { InviteStaffInput, UpdateStaffInput, StaffSignupInput } from "../validation/schemas.js";
import crypto from "crypto";

export const inviteStaff = async (tenantId: string, data: InviteStaffInput) => {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
  });

  if (!tenant) throw new Error("Tenant not found");

  const existingStaff = await prisma.staff.findUnique({
    where: { tenant_id_email: { tenant_id: tenantId, email: data.email } },
  });

  if (existingStaff) throw new Error("A staff member with this email already exists in your workspace.");

  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000); // 48 hours

  // Upsert safely updates pending invites to resend without creating duplicates
  const invite = await prisma.staffInvitation.upsert({
    where: { email_tenant_id: { email: data.email, tenant_id: tenantId } },
    update: {
      token,
      expires_at: expiresAt,
      status: "PENDING",
      accessible_features: data.accessible_features,
    },
    create: {
      email: data.email,
      token,
      tenant_id: tenantId,
      expires_at: expiresAt,
      accessible_features: data.accessible_features,
    },
  });

  return invite;
};

export const validateStaffInvite = async (token: string) => {
  const invite = await prisma.staffInvitation.findUnique({
    where: { token },
    include: { tenant: true }
  });

  if (!invite) throw new Error("Invalid invitation token");
  if (invite.status !== "PENDING") throw new Error(`Invitation is ${invite.status}`);
  if (invite.expires_at < new Date()) {
    await prisma.staffInvitation.update({ where: { id: invite.id }, data: { status: "EXPIRED" } });
    throw new Error("Invitation link has expired");
  }

  return invite;
};

export const registerStaffFromInvite = async (data: StaffSignupInput) => {
  const invite = await prisma.staffInvitation.findUnique({
    where: { token: data.token },
  });

  if (!invite) throw new Error("Invalid or expired invitation token.");
  if (invite.status !== "PENDING") throw new Error("This invitation has already been used or revoked.");
  if (new Date() > invite.expires_at) {
    await prisma.staffInvitation.update({ where: { id: invite.id }, data: { status: "EXPIRED" } });
    throw new Error("This invitation has expired. Contact your administrator.");
  }
  if (invite.email !== data.email) throw new Error("Provided email does not match the invitation.");

  const hashedPassword = bcrypt.hashSync(data.password, 10);

  const staff = await prisma.$transaction(async (tx) => {
    const newStaff = await tx.staff.create({
      data: {
        full_name: data.full_name,
        email: data.email,
        password: hashedPassword,
        phone_number: data.phone_number || null,
        accessible_features: invite.accessible_features,
        tenant_id: invite.tenant_id,
      },
    });

    await tx.staffInvitation.update({
      where: { id: invite.id },
      data: { status: "ACCEPTED" },
    });

    return newStaff;
  });

  return staff;
};

export const getStaffByTenant = async (tenantId: string) => {
  return prisma.staff.findMany({
    where: { tenant_id: tenantId },
  });
};

export const updateStaff = async (
  tenantId: string,
  staffId: string,
  data: UpdateStaffInput & { profile_image?: string | null }
) => {
  const existing = await prisma.staff.findUnique({
    where: { id: staffId, tenant_id: tenantId },
  });
  if (!existing) throw new Error("Staff member not found");

  const updateData: Record<string, unknown> = {};
  if (data.full_name !== undefined) updateData.full_name = data.full_name;
  if (data.email !== undefined) updateData.email = data.email;
  if (data.phone_number !== undefined) updateData.phone_number = data.phone_number || null;
  if (data.accessible_features_append !== undefined) {
    const merged = [
      ...new Set([...(existing.accessible_features ?? []), ...data.accessible_features_append]),
    ];
    updateData.accessible_features = merged;
  }
  if (data.accessible_features !== undefined) updateData.accessible_features = data.accessible_features;
  if (data.password !== undefined) {
    updateData.password = bcrypt.hashSync(data.password, 10);
  }
  if (data.profile_image !== undefined) updateData.profile_image = data.profile_image;

  if (Object.keys(updateData).length === 0) {
    return existing;
  }

  return prisma.staff.update({
    where: { id: staffId, tenant_id: tenantId },
    data: updateData as any,
  });
};

import { deleteFromS3 } from "../utils/s3.js";

// ... (other exports)

export const deleteStaff = async (tenantId: string, staffId: string) => {
  const staff = await prisma.staff.findUnique({
    where: { id: staffId, tenant_id: tenantId },
  });

  if (staff?.profile_image) {
    await deleteFromS3(staff.profile_image);
  }

  return prisma.staff.delete({
    where: { id: staffId, tenant_id: tenantId },
  });
};
