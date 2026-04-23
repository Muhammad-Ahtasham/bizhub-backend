import type { Request, Response } from "express";
import * as invitationService from "../services/invitation.service.js";
import { CreateInviteSchema, BuyerSignupSchema } from "../validation/schemas.js";

export const createInvite = async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.id;

    const data = CreateInviteSchema.parse(req.body);
    const invite = await invitationService.createInvite(tenantId, data);

    // Provide the secure magic link to the user explicitly in testing phase
    const magicLink = `http://localhost:3000/api/invites/validate/${invite.token}`;

    res.status(201).json({
      message: "Invite generated successfully",
      expires_at: invite.expires_at,
      magic_link: magicLink,
      raw_token: invite.token,
    });
  } catch (error: any) {
    res.status(400).json({ error: error.message || error.errors });
  }
};

export const validateInvite = async (req: Request, res: Response) => {
  try {
    const invite = await invitationService.validateInvite(req.params.token as string);
    // Strip sensitive fields and return safe payload for frontend prefill
    res.status(200).json({
      email: invite.email,
      sector: invite.sector.name,
      tenant_sender: invite.tenant.name,
      description: invite.description,
      expires_at: invite.expires_at
    });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const signupBuyer = async (req: Request, res: Response) => {
  try {
    const data = BuyerSignupSchema.parse(req.body);
    const newBuyer = await invitationService.consumeInvite(data);
    
    // Remove password from response
    const { password: _, ...safeBuyer } = newBuyer as any;

    res.status(201).json({
      message: "Buyer registered successfully!",
      buyer: safeBuyer
    });
  } catch (error: any) {
    res.status(400).json({ error: error.message || error.errors });
  }
};
