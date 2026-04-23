import { prisma } from "../prisma.js";

/**
 * In-app notification to Buyer + Admin (tenant) when an appraisal is submitted or resubmitted.
 */
export const notifyAppraisalSubmitted = async (
  tenantId: string,
  appraisalId: string,
  vehicleSummary: string,
  isResubmission: boolean
) => {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { designated_buyer_id: true },
  });

  const title = isResubmission ? "Appraisal Resubmitted" : "New Appraisal Submitted";
  const body = `${vehicleSummary} has been ${isResubmission ? "resubmitted" : "submitted"} for review.`;

  const notifications: { tenant_id?: string; buyer_id?: string; title: string; body: string }[] = [
    { tenant_id: tenantId, title, body },
  ];

  if (tenant?.designated_buyer_id) {
    notifications.push({ buyer_id: tenant.designated_buyer_id, title, body });
  }

  await prisma.notification.createMany({ data: notifications });
};

/**
 * In-app notification to originating Staff when Buyer requests edits.
 */
export const notifyEditRequested = async (
  staffId: string,
  vehicleSummary: string,
  note: string
) => {
  await prisma.notification.create({
    data: {
      staff_id: staffId,
      title: "Edit Requested on Appraisal",
      body: `The Buyer has requested edits on ${vehicleSummary}: "${note}"`,
    },
  });
};

/**
 * In-app notification to originating Staff when appraisal is finalized.
 */
export const notifyAppraisalFinalized = async (
  staffId: string,
  vehicleSummary: string
) => {
  await prisma.notification.create({
    data: {
      staff_id: staffId,
      title: "Appraisal Finalized",
      body: `${vehicleSummary} has been finalized with a price.`,
    },
  });
};
