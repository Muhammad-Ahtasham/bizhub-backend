import type { Request, Response } from "express";
import * as appraisalService from "../services/appraisal.service.js";
import * as offerService from "../services/offer.service.js";
import * as purchaseService from "../services/purchase.service.js";
import { CreateOfferSchema, CreateRevisionSchema, CreatePurchaseSchema } from "../validation/schemas.js";

export const getSectorAppraisals = async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.id;
    const appraisals = await appraisalService.findMany(
      { tenant_id: tenantId },
      { limit: 50, skip: 0 }
    );
    res.status(200).json(appraisals);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const getAppraisalById = async (req: Request, res: Response) => {
  try {
    const appraisal = await appraisalService.findById(req.params.id as string);
    if (!appraisal) return res.status(404).json({ error: "Appraisal not found" });
    res.status(200).json(appraisal);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const createOffer = async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.id;
    const data = CreateOfferSchema.parse(req.body);
    const offer = await offerService.createOffer(req.params.id as string, tenantId, "tenant", data);
    res.status(201).json(offer);
  } catch (error: any) {
    res.status(400).json({ error: error.message || error.errors });
  }
};

export const reviseOffer = async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.id;
    const data = CreateRevisionSchema.parse(req.body);
    const result = await offerService.reviseOffer(req.params.id as string, tenantId, "tenant", data);
    res.status(201).json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message || error.errors });
  }
};

export const createPurchase = async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.id;
    const data = CreatePurchaseSchema.parse(req.body);
    const purchase = await purchaseService.createPurchase(req.params.id as string, tenantId, "tenant", data);
    res.status(201).json(purchase);
  } catch (error: any) {
    if (error.message.includes("Conflict:")) {
      return res.status(409).json({ error: error.message });
    }
    if (error.message.includes("blocked")) {
      return res.status(403).json({ error: error.message });
    }
    res.status(400).json({ error: error.message || error.errors });
  }
};

export const getTenantOffers = async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.id;
    const offers = await offerService.getTenantOffers(tenantId);
    res.status(200).json(offers);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const getTenantOfferById = async (req: Request, res: Response) => {
  try {
    const { prisma } = await import("../prisma.js");
    const offer = await prisma.appraisalOffer.findUnique({
      where: { id: req.params.id as string },
      include: { revisions: true, car_appraisal: true }
    });
    if (!offer) return res.status(404).json({ error: "Offer not found" });
    res.status(200).json(offer);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const getTenantPurchases = async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.id;
    const purchases = await purchaseService.getTenantPurchases(tenantId);
    res.status(200).json(purchases);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const getTenantPurchaseById = async (req: Request, res: Response) => {
  try {
    const purchase = await purchaseService.getPurchaseById(req.params.id as string);
    if (!purchase) return res.status(404).json({ error: "Purchase not found" });
    res.status(200).json(purchase);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};
