import { prisma } from "../prisma.js";

/**
 * Staff group requests: only active staff or buyers belonging to this tenant.
 */
export async function assertUserIdsAreStaffOrBuyerInTenant(
  tenantId: string,
  userIds: string[]
): Promise<void> {
  const unique = [...new Set(userIds)];
  if (unique.length !== userIds.length) {
    throw new Error("Duplicate member IDs are not allowed.");
  }
  if (unique.length === 0) return;

  const [staffRows, buyerRows] = await Promise.all([
    prisma.staff.findMany({
      where: { tenant_id: tenantId, id: { in: unique }, is_active: true },
      select: { id: true },
    }),
    prisma.buyer.findMany({
      where: { tenant_id: tenantId, id: { in: unique } },
      select: { id: true },
    }),
  ]);

  const allowed = new Set([...staffRows.map((s) => s.id), ...buyerRows.map((b) => b.id)]);
  for (const id of unique) {
    if (!allowed.has(id)) {
      throw new Error(
        `Invalid requested member: ${id} is not an active staff member or buyer for this company.`
      );
    }
  }
}

/**
 * Map stored UUIDs to correct chat member roles for group creation.
 */
export async function resolveStaffOrBuyerRolesForTenant(
  tenantId: string,
  userIds: string[]
): Promise<Array<{ user_id: string; user_role: "staff" | "buyer" }>> {
  await assertUserIdsAreStaffOrBuyerInTenant(tenantId, userIds);

  if (userIds.length === 0) return [];

  const unique = [...new Set(userIds)];
  const [staffRows, buyerRows] = await Promise.all([
    prisma.staff.findMany({
      where: { tenant_id: tenantId, id: { in: unique }, is_active: true },
      select: { id: true },
    }),
    prisma.buyer.findMany({
      where: { tenant_id: tenantId, id: { in: unique } },
      select: { id: true },
    }),
  ]);

  const staffSet = new Set(staffRows.map((s) => s.id));
  const buyerSet = new Set(buyerRows.map((b) => b.id));

  return userIds.map((id) => {
    if (staffSet.has(id)) return { user_id: id, user_role: "staff" as const };
    return { user_id: id, user_role: "buyer" as const };
  });
}

/**
 * Validates group member payloads: tenant admin, active staff, or buyer — all for this tenant.
 */
export async function assertChatMembersBelongToTenant(
  tenantId: string,
  members: Array<{ user_id: string; user_role: string }>
): Promise<void> {
  const seen = new Set<string>();
  for (const m of members) {
    if (seen.has(m.user_id)) {
      throw new Error("Duplicate member IDs are not allowed.");
    }
    seen.add(m.user_id);
    if (!["tenant", "staff", "buyer"].includes(m.user_role)) {
      throw new Error(`Invalid user_role for member: ${m.user_role}.`);
    }
  }

  const tenantMembers = members.filter((m) => m.user_role === "tenant");
  for (const m of tenantMembers) {
    if (m.user_id !== tenantId) {
      throw new Error("Invalid tenant member: user_id must be the company admin for this tenant.");
    }
  }
  const tenantIdsToVerify = [...new Set(tenantMembers.map((m) => m.user_id))];
  if (tenantIdsToVerify.length > 0) {
    const found = await prisma.tenant.findMany({
      where: { id: { in: tenantIdsToVerify } },
      select: { id: true },
    });
    if (found.length !== tenantIdsToVerify.length) {
      throw new Error("Invalid tenant member.");
    }
  }

  const staffIds = members.filter((m) => m.user_role === "staff").map((m) => m.user_id);
  if (staffIds.length > 0) {
    const found = await prisma.staff.findMany({
      where: { tenant_id: tenantId, id: { in: staffIds }, is_active: true },
      select: { id: true },
    });
    const foundSet = new Set(found.map((s) => s.id));
    for (const id of staffIds) {
      if (!foundSet.has(id)) {
        const asBuyer = await prisma.buyer.findFirst({
          where: { id, tenant_id: tenantId },
          select: { id: true },
        });
        if (asBuyer) {
          throw new Error(
            `user_role does not match this user: ${id} is a buyer for this company, not staff. Use user_role "buyer".`
          );
        }
        throw new Error(`Invalid staff member: ${id} is not an active staff user for this company.`);
      }
    }
  }

  const buyerIds = members.filter((m) => m.user_role === "buyer").map((m) => m.user_id);
  if (buyerIds.length > 0) {
    const found = await prisma.buyer.findMany({
      where: { tenant_id: tenantId, id: { in: buyerIds } },
      select: { id: true },
    });
    const foundSet = new Set(found.map((b) => b.id));
    for (const id of buyerIds) {
      if (!foundSet.has(id)) {
        const asStaff = await prisma.staff.findFirst({
          where: { id, tenant_id: tenantId, is_active: true },
          select: { id: true },
        });
        if (asStaff) {
          throw new Error(
            `user_role does not match this user: ${id} is staff for this company, not a buyer. Use user_role "staff".`
          );
        }
        throw new Error(`Invalid buyer member: ${id} is not a buyer for this company.`);
      }
    }
  }
}

/**
 * Ensures that if a Buyer is adding members, they only add:
 * 1. The Tenant Admin (the company they belong to)
 * 2. Staff members currently assigned to them
 */
export async function assertBuyerCanAddMembers(
  tenantId: string,
  buyerId: string,
  members: Array<{ user_id: string; user_role: string }>
): Promise<void> {
  const assignedStaff = await prisma.buyerStaffAssignment.findMany({
    where: { buyer_id: buyerId },
    select: { staff_id: true }
  });
  const assignedStaffIds = new Set(assignedStaff.map(s => s.staff_id));

  for (const m of members) {
    if (m.user_role === "buyer") {
      throw new Error("As a buyer, you cannot add other buyers to a group.");
    }
    if (m.user_role === "tenant") {
      if (m.user_id !== tenantId) {
        throw new Error("You can only add the admin of your own company.");
      }
    }
    if (m.user_role === "staff") {
      if (!assignedStaffIds.has(m.user_id)) {
        throw new Error(`You can only add staff members assigned to you. Staff ID ${m.user_id} is not assigned to you.`);
      }
    }
  }
}

