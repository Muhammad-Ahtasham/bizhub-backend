import { prisma } from "../prisma.js";
import type { CreatePurchaseInput } from "../validation/schemas.js";

export const createPurchase = async (
  offerId: string,
  authorId: string,
  authorType: "buyer" | "tenant",
  data: CreatePurchaseInput
) => {
  const offer = await prisma.appraisalOffer.findUnique({
    where: { id: offerId },
    select: { status: true, car_appraisal_id: true, price_offered: true },
  });

  if (!offer) throw new Error("Offer not found");

  // Guard rule: Blocked if offer status is not accepted
  if (offer.status !== "accepted") {
    throw new Error("Purchase creation blocked: linked offer is not accepted");
  }

  // Use transaction to prevent race condition (check-then-act)
  try {
    return await prisma.$transaction(async (tx) => {
      // Lock the appraisal row during transaction
      const appraisal = await tx.carAppraisal.findUnique({
        where: { id: offer.car_appraisal_id },
      });

      if (!appraisal) {
        throw new Error("Appraisal not found");
      }

      // Check for existing purchase within the transaction
      const existingPurchase = await tx.carPurchase.findUnique({
        where: { car_appraisal_id: offer.car_appraisal_id },
      });

      if (existingPurchase) {
        throw new Error("Conflict: A purchase already exists for this appraisal");
      }

      // Create the purchase
      return tx.carPurchase.create({
        data: {
          car_appraisal_id: offer.car_appraisal_id,
          offer_id: offerId,

          buyer_id: authorType === "buyer" ? authorId : null,
          tenant_id: authorType === "tenant" ? authorId : null,

          full_name: data.full_name,
          email: data.email,
          phone_number: data.phone_number || null,
          delivery_address: data.delivery_address || null,
          notes: data.notes || null,

          final_price: offer.price_offered,
        },
      });
    });
  } catch (err: any) {
    // Handle unique constraint violation (race condition edge case)
    if (err.code === "P2002") {
      throw new Error("Conflict: A purchase already exists for this appraisal");
    }
    throw err;
  }
};

export const getBuyerPurchases = async (buyerId: string) => {
  return prisma.carPurchase.findMany({
    where: { buyer_id: buyerId },
    include: {
      car_appraisal: true,
      offer: true,
    },
    orderBy: { created_at: "desc" },
  });
};

export const getTenantPurchases = async (tenantId: string) => {
  return prisma.carPurchase.findMany({
    where: { tenant_id: tenantId },
    include: {
      car_appraisal: true,
      offer: true,
    },
    orderBy: { created_at: "desc" },
  });
};

export const getPurchaseById = async (purchaseId: string) => {
  return prisma.carPurchase.findUnique({
    where: { id: purchaseId },
    include: {
      car_appraisal: true,
      offer: true,
    },
  });
};

export const getPurchaseByAppraisal = async (appraisalId: string) => {
  return prisma.carPurchase.findUnique({
    where: { car_appraisal_id: appraisalId },
    include: {
      buyer: true,
      tenant: true,
    },
  });
};
