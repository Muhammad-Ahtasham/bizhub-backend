import { prisma } from "../prisma.js";
import type { CreateOfferInput, CreateRevisionInput, UpdateOfferStatusInput } from "../validation/schemas.js";

export const createOffer = async (
  appraisalId: string,
  authorId: string,
  authorType: "buyer" | "tenant",
  data: CreateOfferInput
) => {
  // Guard rule: Blocked if appraisal status is completed
  const appraisal = await prisma.carAppraisal.findUnique({
    where: { id: appraisalId },
    select: { status: true },
  });

  if (!appraisal) throw new Error("Appraisal not found");
  if (appraisal.status === "FINALIZED") {
    throw new Error("Cannot place offer: Appraisal is already finalized");
  }

  // Create the offer
  return prisma.appraisalOffer.create({
    data: {
      car_appraisal_id: appraisalId,
      buyer_id: authorType === "buyer" ? authorId : null,
      tenant_id: authorType === "tenant" ? authorId : null,
      staff_id: authorType === "tenant" && data.staff_id ? data.staff_id : null,
      price_offered: data.price_offered,
      status: "pending",
    },
  });
};

export const reviseOffer = async (
  offerId: string,
  authorId: string,
  authorType: "buyer" | "tenant",
  data: CreateRevisionInput
) => {
  const offer = await prisma.appraisalOffer.findUnique({
    where: { id: offerId },
    select: { status: true, buyer_id: true, tenant_id: true },
  });

  if (!offer) throw new Error("Offer not found");

  // Validate authorization - only buyer or tenant who owns the offer can revise
  const isAuthorized = 
    (authorType === "buyer" && offer.buyer_id === authorId) ||
    (authorType === "tenant" && offer.tenant_id === authorId);
  
  if (!isAuthorized) {
    throw new Error("Access denied: You do not have permission to revise this offer");
  }

  // Guard rule: Blocked if offer status is accepted or declined
  if (offer.status === "accepted" || offer.status === "declined") {
    throw new Error(`Cannot revise an offer that is already ${offer.status}`);
  }

  // Perform a transaction: Add revision record, and update the main offer's active price
  return prisma.$transaction(async (tx) => {
    const revision = await tx.offerRevision.create({
      data: {
        offer_id: offerId,
        price_offered: data.price_offered,
        note: data.note || null,
      },
    });

    const updatedOffer = await tx.appraisalOffer.update({
      where: { id: offerId },
      data: { price_offered: data.price_offered },
    });

    return { revision, updatedOffer };
  });
};

export const getOffersByAppraisal = async (appraisalId: string) => {
  return prisma.appraisalOffer.findMany({
    where: { car_appraisal_id: appraisalId },
    include: {
      buyer: true,
      tenant: true,
      staff: true,
      revisions: true,
    },
    orderBy: { created_at: "desc" },
  });
};

export const getBuyerOffers = async (buyerId: string) => {
  return prisma.appraisalOffer.findMany({
    where: { buyer_id: buyerId },
    include: {
      car_appraisal: true,
      revisions: true,
    },
    orderBy: { created_at: "desc" },
  });
};

export const getTenantOffers = async (tenantId: string) => {
  return prisma.appraisalOffer.findMany({
    where: { tenant_id: tenantId },
    include: {
      car_appraisal: true,
      revisions: true,
    },
    orderBy: { created_at: "desc" },
  });
};

export const updateOfferStatus = async (offerId: string, data: UpdateOfferStatusInput) => {
  const offer = await prisma.appraisalOffer.update({
    where: { id: offerId },
    data: { status: data.status },
    include: { car_appraisal: true }
  });

  if (data.status === "accepted" && offer.car_appraisal.status !== "FINALIZED") {
    await prisma.carAppraisal.update({
      where: { id: offer.car_appraisal_id },
      data: { status: "FINALIZED" }
    });
  }

  return offer;
};
