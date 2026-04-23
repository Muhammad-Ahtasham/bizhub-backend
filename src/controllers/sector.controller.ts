import type { Request, Response } from "express";
import * as sectorService from "../services/sector.service.js";
import { CreateSectorSchema } from "../validation/schemas.js";

export const createSector = async (req: Request, res: Response) => {
  try {
    const data = CreateSectorSchema.parse(req.body);
    const sector = await sectorService.createSector(data);
    res.status(201).json(sector);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const getSectors = async (req: Request, res: Response) => {
  try {
    const sectors = await sectorService.getSectors();
    res.status(200).json(sectors);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};
