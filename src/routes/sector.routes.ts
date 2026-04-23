import { Router } from "express";
import * as sectorController from "../controllers/sector.controller.js";

const router = Router();

router.post("/", sectorController.createSector);
router.get("/", sectorController.getSectors);

export default router;
