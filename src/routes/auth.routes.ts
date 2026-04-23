import { Router } from "express";
import * as authController from "../controllers/auth.controller.js";
import { authLimiter } from "../middleware/rate-limit.js";

const router = Router();

// Universal login for Tenant, Staff, and Buyer
// Rate limited to 5 attempts per 15 minutes
router.post("/login", authLimiter, authController.login);

// Forgot Password Flow
router.post("/forgot-password", authLimiter, authController.forgotPassword);
router.post("/verify-otp", authLimiter, authController.verifyOtp);
router.post("/reset-password", authLimiter, authController.resetPassword);

// Staff Registration via Invite Link
router.post("/register-staff", authController.registerStaff);

export default router;
