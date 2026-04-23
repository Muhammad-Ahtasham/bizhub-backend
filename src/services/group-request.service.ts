import { prisma } from "../prisma.js";
import * as chatGroupService from "./chat-group.service.js";

export const createRequest = async (data: {
  tenant_id: string;
  requested_by: string;
  proposed_name: string;
  purpose?: string | undefined;
  requested_members: string[];
}) => {
  return prisma.groupRequest.create({
    data: {
      tenant_id: data.tenant_id,
      requested_by: data.requested_by,
      proposed_name: data.proposed_name,
      purpose: data.purpose ?? null,
      requested_members: data.requested_members,
      status: "PENDING",
    },
  });
};

export const findRequestsByTenant = async (
  tenantId: string,
  status?: string
) => {
  const where: any = { tenant_id: tenantId };
  if (status) where.status = status;
  return prisma.groupRequest.findMany({
    where,
    orderBy: { created_at: "desc" },
  });
};

export const findRequestById = async (id: string) => {
  return prisma.groupRequest.findUnique({ where: { id } });
};

export const findMyRequests = async (tenantId: string, staffId: string) => {
  return prisma.groupRequest.findMany({
    where: { tenant_id: tenantId, requested_by: staffId },
    orderBy: { created_at: "desc" },
  });
};

export const approveRequest = async (
  requestId: string,
  reviewedBy: string,
  reviewNote: string | undefined,
  groupName: string,
  tenantId: string,
  members: Array<{ user_id: string; user_role: string }>
) => {
  const updated = await prisma.groupRequest.update({
    where: { id: requestId },
    data: {
      status: "APPROVED",
      reviewed_by: reviewedBy,
      review_note: reviewNote ?? null,
    },
  });

  const group = await chatGroupService.createGroup({
    tenant_id: tenantId,
    name: groupName,
    created_by: reviewedBy,
    created_by_role: "tenant",
    is_approved: true,
    members,
  });

  return { request: updated, group };
};

export const rejectRequest = async (
  requestId: string,
  reviewedBy: string,
  reviewNote?: string
) => {
  return prisma.groupRequest.update({
    where: { id: requestId },
    data: {
      status: "REJECTED",
      reviewed_by: reviewedBy,
      review_note: reviewNote ?? null,
    },
  });
};
