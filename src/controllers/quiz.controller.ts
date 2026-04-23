import type { Request, Response } from "express";
import * as quizService from "../services/quiz.service.js";
import { resolveTenantId } from "../middleware/feature.middleware.js";
import {
  CreateQuizSchema,
  UpdateQuizSchema,
  CreateQuestionsSchema,
  UpdateQuestionSchema,
  SubmitQuizAnswerSchema,
} from "../validation/schemas.js";

// ─────────────────────────────────────────────
// Quiz CRUD (Admin)
// ─────────────────────────────────────────────

export const createQuiz = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Access denied. Only tenants can create quizzes." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const data = CreateQuizSchema.parse(req.body);
    const quiz = await quizService.createQuiz(tenantId, req.params.id as string, data);
    res.status(201).json({ status: 1, message: "Quiz created", data: quiz });
  } catch (error: any) {
    const status = error.message?.includes("Access denied") ? 403 : 400;
    res.status(status).json({ error: error.message || error.errors });
  }
};

export const updateQuiz = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Access denied. Only tenants can update quizzes." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const data = UpdateQuizSchema.parse(req.body);
    const quiz = await quizService.updateQuiz(tenantId, req.params.id as string, data);
    res.status(200).json({ status: 1, message: "Quiz updated", data: quiz });
  } catch (error: any) {
    const status = error.message?.includes("Access denied") ? 403 : 400;
    res.status(status).json({ error: error.message || error.errors });
  }
};

// ─────────────────────────────────────────────
// Questions (Admin)
// ─────────────────────────────────────────────

export const addQuestions = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Access denied. Only tenants can add questions." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const data = CreateQuestionsSchema.parse(req.body);
    const questions = await quizService.addQuestions(tenantId, req.params.id as string, data.questions);
    res.status(201).json({ status: 1, message: "Questions added", data: questions });
  } catch (error: any) {
    const status = error.message?.includes("Access denied") ? 403 : 400;
    res.status(status).json({ error: error.message || error.errors });
  }
};

export const updateQuestion = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Access denied. Only tenants can update questions." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const data = UpdateQuestionSchema.parse(req.body);
    const question = await quizService.updateQuestion(tenantId, req.params.id as string, data);
    res.status(200).json({ status: 1, message: "Question updated", data: question });
  } catch (error: any) {
    const status = error.message?.includes("Access denied") ? 403 : 400;
    res.status(status).json({ error: error.message || error.errors });
  }
};

export const deleteQuestion = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Access denied. Only tenants can delete questions." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    await quizService.deleteQuestion(tenantId, req.params.id as string);
    res.status(200).json({ status: 1, message: "Question deleted" });
  } catch (error: any) {
    const status = error.message?.includes("Access denied") ? 403 : 400;
    res.status(status).json({ error: error.message });
  }
};

// ─────────────────────────────────────────────
// Quiz Taking (Staff)
// ─────────────────────────────────────────────

export const getQuizQuestions = async (req: Request, res: Response) => {
  try {
    const result = await quizService.getQuizQuestions(req.params.id as string);
    res.status(200).json({ status: 1, data: result });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const startAttempt = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "staff") {
      return res.status(403).json({ error: "Only staff members can take quizzes." });
    }

    const attempt = await quizService.startAttempt(req.user!.id, req.params.id as string);
    res.status(201).json({ status: 1, message: "Quiz attempt started", data: attempt });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const submitAnswer = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "staff") {
      return res.status(403).json({ error: "Only staff members can submit answers." });
    }

    const data = SubmitQuizAnswerSchema.parse(req.body);
    const answer = await quizService.submitAnswer(req.user!.id, req.params.id as string, data.question_id, data.option_id);
    res.status(200).json({ status: 1, message: "Answer submitted", data: answer });
  } catch (error: any) {
    res.status(400).json({ error: error.message || error.errors });
  }
};

export const finishAttempt = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "staff") {
      return res.status(403).json({ error: "Only staff members can finish quizzes." });
    }

    const result = await quizService.finishAttempt(req.user!.id, req.params.id as string);
    res.status(200).json({ status: 1, message: "Quiz completed", data: result });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const getAttemptResult = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "staff") {
      return res.status(403).json({ error: "Only staff members can view their results." });
    }

    const result = await quizService.getAttemptResult(req.user!.id, req.params.id as string);
    res.status(200).json({ status: 1, data: result });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};
