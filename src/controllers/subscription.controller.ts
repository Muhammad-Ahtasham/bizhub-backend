import type { Request, Response } from "express";
import { CreateSubscriptionSignupSchema } from "../validation/schemas.js";
import { createSubscriptionSignupSession } from "../services/stripe.service.js";

export const createSignupSession = async (req: Request, res: Response) => {
  try {
    const data = CreateSubscriptionSignupSchema.parse(req.body);
    const session = await createSubscriptionSignupSession(data);
    res.status(200).json({ url: session.url });
  } catch (error: any) {
    if (error.name === "ZodError") {
      return res.status(400).json({ error: error.errors });
    }
    console.error("[Subscription Signup Error]:", error);
    res.status(500).json({ error: error.message || "Failed to create signup session" });
  }
};
