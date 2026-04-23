import type { Request, Response } from "express";
import * as authService from "../services/auth.service.js";

export const login = async (req: Request, res: Response) => {
  try {
    const data = authService.LoginSchema.parse(req.body);
    const result = await authService.loginUser(data);

    res.status(200).json({
      message: "Login successful",
      token: result.token,
      role: result.role,
      user: result.user
    });
  } catch (error: any) {
    res.status(401).json({ error: error.message || error.errors });
  }
};

export const forgotPassword = async (req: Request, res: Response) => {
  try {
    const { email } = authService.ForgotPasswordSchema.parse(req.body);
    const result = await authService.forgotPassword(email);
    res.status(200).json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message || error.errors });
  }
};

export const verifyOtp = async (req: Request, res: Response) => {
  try {
    const { email, otp } = authService.VerifyOtpSchema.parse(req.body);
    const result = await authService.verifyOtp(email, otp);
    res.status(200).json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message || error.errors });
  }
};

export const resetPassword = async (req: Request, res: Response) => {
  try {
    const data = authService.ResetPasswordSchema.parse(req.body);
    const result = await authService.resetPassword(data);
    res.status(200).json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message || error.errors });
  }
};

import { StaffSignupSchema } from "../validation/schemas.js";
import * as staffService from "../services/staff.service.js";

export const registerStaff = async (req: Request, res: Response) => {
  try {
    const data = StaffSignupSchema.parse(req.body);
    const result = await staffService.registerStaffFromInvite(data);
    res.status(201).json({ message: "Staff account created successfully.", user: result });
  } catch (error: any) {
    res.status(400).json({ error: error.message || error.errors });
  }
};
