import { prisma } from "../prisma.js";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import type { CreateInviteInput, BuyerSignupInput } from "../validation/schemas.js";
import { sendInviteEmail } from "../utils/mailer.js";

export const createInvite = async (tenantId: string, data: CreateInviteInput) => {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    include: { sector: true }
  });

  if (!tenant || !tenant.sector) {
    throw new Error("Tenant is not assigned to a sector.");
  }

  const existingBuyer = await prisma.buyer.findUnique({ where: { tenant_id: tenantId } });
  if (existingBuyer) {
    throw new Error(
      "This company already has a buyer account. Only one buyer per company is allowed; remove or replace the existing buyer before sending a new invite."
    );
  }

  // Generate secure 64-char hex token
  const token = crypto.randomBytes(32).toString("hex");
  
  const expiresAt = new Date();
  expiresAt.setHours(expiresAt.getHours() + 48); // Valid for 48 hours
  
  const invite = await prisma.buyerInvitation.upsert({
    where: {
      email_sector_id: {
        email: data.email,
        sector_id: tenant.sector.id
      }
    },
    update: {
      token, // new token
      expires_at: expiresAt,
      status: "PENDING",
      description: data.description || null,
      tenant_id: tenantId // update who sent it last
    },
    create: {
      email: data.email,
      description: data.description || null,
      tenant_id: tenantId,
      sector_id: tenant.sector.id,
      token,
      expires_at: expiresAt,
      status: "PENDING"
    }
  });

  // Because we are only testing the backend, this points directly to the API validation endpoint.
  // In production, you will change this to point to your frontend!
  const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
  const magicLink = `${frontendUrl}/invites/accept?token=${invite.token}`;
  
  // Running asynchronously to avoid blocking API
  sendInviteEmail({
    to: invite.email,
    magicLink,
    description: invite.description,
    senderName: tenant.name,
    sectorName: tenant.sector.name
  }).catch((e) => console.error("Could not send invite email:", e));

  return invite;
};

export const validateInvite = async (token: string) => {
  const invite = await prisma.buyerInvitation.findUnique({
    where: { token },
    include: { sector: true, tenant: true }
  });

  if (!invite) throw new Error("Invalid invitation token");
  if (invite.status !== "PENDING") throw new Error(`Invitation is ${invite.status}`);
  if (invite.expires_at < new Date()) {
    // Optionally flag as expired
    await prisma.buyerInvitation.update({ where: { id: invite.id }, data: { status: "EXPIRED" } });
    throw new Error("Invitation link has expired (48 hour limit)");
  }

  return invite;
};

export const consumeInvite = async (data: BuyerSignupInput) => {
  // First ensure the token is valid
  const invite = await validateInvite(data.token);

  // Security Guard: Pre-filled email cannot be tampered with
  if (data.email.toLowerCase() !== invite.email.toLowerCase()) {
    throw new Error("Registration email must match the invitation email.");
  }

  const existingForTenant = await prisma.buyer.findUnique({
    where: { tenant_id: invite.tenant_id },
  });
  if (existingForTenant) {
    throw new Error(
      "This company already has a buyer account. Only one buyer per company is allowed."
    );
  }

  // Use a transaction
  return prisma.$transaction(async (tx) => {
    await tx.buyerInvitation.update({
      where: { id: invite.id },
      data: { status: "ACCEPTED" }
    });

    // Hash the buyer's password securely
    const hashedPassword = bcrypt.hashSync(data.password, 10);

    const buyer = await tx.buyer.create({
      data: {
        full_name: data.full_name,
        email: data.email,
        password: hashedPassword,
        phone_number: data.phone_number || null,
        sector_id: invite.sector_id,
        tenant_id: invite.tenant_id
      }
    });

    await tx.tenant.update({
      where: { id: invite.tenant_id },
      data: { designated_buyer_id: buyer.id },
    });

    return buyer;
  });
};
