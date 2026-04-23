import { Router } from "express";
import { authenticate, requireRole, requireSubscription } from "../middleware/auth.middleware.js";
import { requireFeature } from "../middleware/feature.middleware.js";
import * as courseCtrl from "../controllers/course.controller.js";
import * as progressCtrl from "../controllers/progress.controller.js";
import * as quizCtrl from "../controllers/quiz.controller.js";
import * as certCtrl from "../controllers/certificate.controller.js";
import * as dashCtrl from "../controllers/dashboard.controller.js";
import { singleUpload } from "../middleware/upload.js";

const router = Router();

// All training routes require authentication + Subscription + TRAINING feature access
router.use(authenticate);
router.use(requireSubscription);
router.use(requireFeature("TRAINING"));

// ─────────────────────────────────────────────
// Categories (Admin only)
// ─────────────────────────────────────────────
router.post("/categories", requireRole("tenant"), courseCtrl.createCategory);
router.get("/categories", courseCtrl.getCategories);
router.put("/categories/:id", requireRole("tenant"), courseCtrl.updateCategory);
router.delete("/categories/:id", requireRole("tenant"), courseCtrl.deleteCategory);

// ─────────────────────────────────────────────
// Courses
// ─────────────────────────────────────────────
router.post("/courses", requireRole("tenant"), singleUpload, courseCtrl.createCourse);
router.get("/courses", courseCtrl.getCourses); // Role-aware: tenant sees all, staff sees assigned
router.get("/courses/:id", courseCtrl.getCourseById);
router.put("/courses/:id", requireRole("tenant"), singleUpload, courseCtrl.updateCourse);
router.delete("/courses/:id", requireRole("tenant"), courseCtrl.deleteCourse);

// Staff Assignment (Admin only)
router.post("/courses/:id/assign", requireRole("tenant"), courseCtrl.assignStaff);

// Self-Enrollment (Staff only)
router.post("/courses/:id/enroll", progressCtrl.selfEnroll);

// ─────────────────────────────────────────────
// Sections (Admin only for write)
// ─────────────────────────────────────────────
router.post("/courses/:id/sections", requireRole("tenant"), courseCtrl.createSection);
router.put("/sections/:id", requireRole("tenant"), courseCtrl.updateSection);
router.delete("/sections/:id", requireRole("tenant"), courseCtrl.deleteSection);

// ─────────────────────────────────────────────
// Lessons (Admin only for write)
// ─────────────────────────────────────────────
router.post("/sections/:id/lessons", requireRole("tenant"), courseCtrl.createLesson);
router.put("/lessons/:id", requireRole("tenant"), courseCtrl.updateLesson);
router.delete("/lessons/:id", requireRole("tenant"), courseCtrl.deleteLesson);

// ─────────────────────────────────────────────
// Materials (Admin only for write)
// ─────────────────────────────────────────────
router.post("/lessons/:id/materials", requireRole("tenant"), singleUpload, courseCtrl.createMaterial);
router.delete("/materials/:id", requireRole("tenant"), courseCtrl.deleteMaterial);

// ─────────────────────────────────────────────
// Progress (Staff)
// ─────────────────────────────────────────────
router.get("/courses/:id/progress", progressCtrl.getProgress);
router.get("/courses/:id/next-lesson", progressCtrl.getNextLesson);
router.put("/lessons/:id/progress", progressCtrl.updateLessonProgress);
router.post("/courses/:id/reset", progressCtrl.resetProgress);

// ─────────────────────────────────────────────
// Quizzes (Admin for CRUD, Staff for taking)
// ─────────────────────────────────────────────
router.post("/courses/:id/quiz", requireRole("tenant"), quizCtrl.createQuiz);
router.put("/quizzes/:id", requireRole("tenant"), quizCtrl.updateQuiz);
router.post("/quizzes/:id/questions", requireRole("tenant"), quizCtrl.addQuestions);
router.put("/questions/:id", requireRole("tenant"), quizCtrl.updateQuestion);
router.delete("/questions/:id", requireRole("tenant"), quizCtrl.deleteQuestion);

// Quiz Taking (Staff)
router.get("/quizzes/:id/questions", quizCtrl.getQuizQuestions);
router.post("/quizzes/:id/attempt", quizCtrl.startAttempt);
router.post("/attempts/:id/answer", quizCtrl.submitAnswer);
router.post("/attempts/:id/finish", quizCtrl.finishAttempt);
router.get("/attempts/:id/result", quizCtrl.getAttemptResult);

// ─────────────────────────────────────────────
// Certificates
// ─────────────────────────────────────────────
router.post("/certificates", requireRole("tenant"), certCtrl.issueCertificate);
router.get("/certificates", requireRole("tenant"), certCtrl.getCertificates);
router.get("/my-certificates", certCtrl.getMyCertificates);

// ─────────────────────────────────────────────
// Dashboard (Admin only)
// ─────────────────────────────────────────────
router.get("/dashboard/stats", requireRole("tenant"), dashCtrl.getTrainingStats);
router.get("/dashboard/staff-progress", requireRole("tenant"), dashCtrl.getStaffProgressList);
router.get("/dashboard/courses/:id/statistics", requireRole("tenant"), dashCtrl.getCourseStatistics);

export default router;
