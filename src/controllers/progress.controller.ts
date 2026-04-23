import type { Request, Response } from "express";
import * as progressService from "../services/progress.service.js";
import { resolveTenantId } from "../middleware/feature.middleware.js";
import { UpdateLessonProgressSchema } from "../validation/schemas.js";

export const selfEnroll = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "staff") {
      return res.status(403).json({ error: "Only staff members can enroll in courses." });
    }

    const enrollment = await progressService.selfEnroll(req.user!.id, req.params.id as string);
    res.status(201).json({ status: 1, message: "Successfully enrolled in course", data: enrollment });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const updateLessonProgress = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "staff") {
      return res.status(403).json({ error: "Only staff members can track progress." });
    }

    const data = UpdateLessonProgressSchema.parse(req.body);
    const progress = await progressService.updateLessonProgress(req.user!.id, req.params.id as string, data.status);
    res.status(200).json({ status: 1, message: "Progress updated", data: progress });
  } catch (error: any) {
    res.status(400).json({ error: error.message || error.errors });
  }
};

export const getProgress = async (req: Request, res: Response) => {
  try {
    const staffId = req.user!.role === "staff" ? req.user!.id : (req.query.staff_id as string);
    if (!staffId) return res.status(400).json({ error: "staff_id is required" });

    const progress = await progressService.getStaffProgress(staffId, req.params.id as string);
    res.status(200).json({ status: 1, data: progress });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const getNextLesson = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "staff") {
      return res.status(403).json({ error: "Only staff members can use this endpoint." });
    }

    const nextLesson = await progressService.getNextLesson(req.user!.id, req.params.id as string);
    if (!nextLesson) {
      return res.status(200).json({ status: 1, message: "All lessons completed!", data: null });
    }
    res.status(200).json({ status: 1, data: nextLesson });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const resetProgress = async (req: Request, res: Response) => {
  try {
    // Admin can reset for a staff member, or staff can reset their own
    const staffId = req.user!.role === "tenant" ? (req.body.staff_id as string) : req.user!.id;
    if (!staffId) return res.status(400).json({ error: "staff_id is required" });

    const enrollment = await progressService.resetProgress(staffId, req.params.id as string);
    res.status(200).json({ status: 1, message: "Progress reset successfully", data: enrollment });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};
