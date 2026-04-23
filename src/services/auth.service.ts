import { prisma } from "../prisma.js";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { generateToken } from "../middleware/auth.middleware.js";
import { sendOtpEmail } from "../utils/mailer.js";
import crypto from "crypto";

export const LoginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

export type LoginInput = z.infer<typeof LoginSchema>;

export const ForgotPasswordSchema = z.object({
  email: z.string().email("Invalid email address"),
});

export const VerifyOtpSchema = z.object({
  email: z.string().email("Invalid email address"),
  otp: z.string().length(6, "OTP must be 6 digits"),
});

export const ResetPasswordSchema = z.object({
  email: z.string().email("Invalid email address"),
  otp: z.string().length(6, "OTP must be 6 digits"),
  newPassword: z.string().min(8, "Password must be at least 8 characters long"),
});

export const loginUser = async (data: LoginInput) => {
  const { email, password } = data;

  const [tenant, staff, buyer] = await Promise.all([
    prisma.tenant.findUnique({ where: { email } }),
    prisma.staff.findUnique({ where: { email } }),
    prisma.buyer.findUnique({ where: { email } }),
  ]);

  let role = "";
  let user: any = null;
  let tenantId: string | null = null;

  if (tenant) {
    role = "tenant";
    user = tenant;
    tenantId = tenant.id;
  } else if (staff) {
    role = "staff";
    user = staff;
    tenantId = staff.tenant_id;
  } else if (buyer) {
    role = "buyer";
    user = buyer;
    tenantId = buyer.tenant_id;
  }

  if (!user) {
    throw new Error("Invalid email or password");
  }

  // Check Subscription Status for ALL users (Tenant, Staff, Buyer)
  const tenantRecord = await prisma.tenant.findUnique({
    where: { id: tenantId! },
    select: { subscription_status: true }
  });

  // ALLOW Tenant role to log in even if expired/trialling (to facilitate renewal)
  // LOCK OUT Staff and Buyer if status is not active
  if (role !== "tenant") {
    const isActive = tenantRecord?.subscription_status === "active";
    if (!isActive) {
      throw new Error("Your organization's subscription is not active or has expired. Please contact your administrator.");
    }
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    throw new Error("Invalid email or password");
  }

  const token = generateToken({ id: user.id, role, email: user.email });
  const { password: _, ...safeUser } = user;
  return { token, role, user: safeUser };
};

export const forgotPassword = async (email: string) => {
  const [tenant, staff, buyer] = await Promise.all([
    prisma.tenant.findUnique({ where: { email } }),
    prisma.staff.findUnique({ where: { email } }),
    prisma.buyer.findUnique({ where: { email } }),
  ]);

  let user: any = null;
  let tenantId: string | null = null;

  if (tenant) {
    user = tenant;
    tenantId = tenant.id;
  } else if (staff) {
    user = staff;
    tenantId = staff.tenant_id;
  } else if (buyer) {
    user = buyer;
    tenantId = buyer.tenant_id;
  }

  if (!user) {
    throw new Error("If an account exists with that email, an OTP has been sent.");
  }

  // Check Subscription Status
  const tenantRecord = await prisma.tenant.findUnique({
    where: { id: tenantId! },
    select: { subscription_status: true }
  });

  // ALLOW Tenant role to reset password even if expired/trialling (to facilitate renewal)
  // LOCK OUT Staff and Buyer if status is not active
  const isTenantSelf = !!tenant; 
  if (!isTenantSelf) {
    const isActive = tenantRecord?.subscription_status === "active";
    if (!isActive) {
      throw new Error("Your organization's subscription is not active. Password reset is disabled.");
    }
  }

  // Generate 6-digit OTP
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

  // Save/Update OTP in DB
  await prisma.passwordReset.create({
    data: {
      email,
      otp,
      expires_at: expiresAt,
    },
  });

  // Send Email
  await sendOtpEmail({
    to: email,
    otp,
    userName: user.full_name || user.name,
  });

  return { message: "OTP sent to your email." };
};

export const verifyOtp = async (email: string, otp: string) => {
  const resetRequest = await prisma.passwordReset.findFirst({
    where: {
      email,
      otp,
      expires_at: { gt: new Date() },
    },
  });

  if (!resetRequest) {
    throw new Error("Invalid or expired OTP.");
  }

  return { message: "OTP verified successfully." };
};

export const resetPassword = async (data: z.infer<typeof ResetPasswordSchema>) => {
  const { email, otp, newPassword } = data;

  // 1. Verify OTP one last time
  const resetRequest = await prisma.passwordReset.findFirst({
    where: {
      email,
      otp,
      expires_at: { gt: new Date() },
    },
  });

  if (!resetRequest) {
    throw new Error("Invalid or expired OTP.");
  }

  // 2. Hash new password
  const hashedPassword = await bcrypt.hash(newPassword, 10);

  // 3. Update the correct table
  const [tenant, staff, buyer] = await Promise.all([
    prisma.tenant.findUnique({ where: { email } }),
    prisma.staff.findUnique({ where: { email } }),
    prisma.buyer.findUnique({ where: { email } }),
  ]);

  if (tenant) {
    await prisma.tenant.update({ where: { email }, data: { password: hashedPassword } });
  } else if (staff) {
    await prisma.staff.update({ where: { email }, data: { password: hashedPassword } });
  } else if (buyer) {
    await prisma.buyer.update({ where: { email }, data: { password: hashedPassword } });
  } else {
    throw new Error("User not found.");
  }

  // 4. Clean up all OTPs for this email
  await prisma.passwordReset.deleteMany({ where: { email } });

  return { message: "Password reset successful. You can now log in with your new password." };
};
