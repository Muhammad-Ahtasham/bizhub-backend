import type { Request, Response } from "express";
import * as offerService from "../services/offer.service.js";
import { UpdateOfferStatusSchema } from "../validation/schemas.js";

export const updateOfferStatus = async (req: Request, res: Response) => {
  try {
    const data = UpdateOfferStatusSchema.parse(req.body);
    const updated = await offerService.updateOfferStatus(req.params.id as string, data);
    res.status(200).json(updated);
  } catch (error: any) {
    res.status(400).json({ error: error.message || error.errors });
  }
};
