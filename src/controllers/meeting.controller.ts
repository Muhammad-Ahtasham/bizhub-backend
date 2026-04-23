import type { Request, Response } from "express";
import { resolveTenantId } from "../middleware/feature.middleware.js";
import {
  CreateMeetingSchema,
  UpdateMeetingSchema,
  AddParticipantSchema,
} from "../validation/meeting.schema.js";
import * as meetingService from "../services/meeting.service.js";

// ─────────────────────────────────────────────
// POST /api/meetings
// Schedule a new meeting
// ─────────────────────────────────────────────
export const scheduleMeeting = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });

    const parsed = CreateMeetingSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ errors: parsed.error.flatten() });
    }

    const meeting = await meetingService.scheduleMeeting(
      tenantId,
      req.user!.id,
      req.user!.role,
      parsed.data
    );

    return res.status(201).json({ message: "Meeting scheduled successfully.", meeting });
  } catch (err: any) {
    console.error("[Meetings] scheduleMeeting:", err.message);
    return res.status(500).json({ error: err.message || "Failed to schedule meeting." });
  }
};

// ─────────────────────────────────────────────
// GET /api/meetings
// Fetch meetings for the calling user (calendar view)
// ─────────────────────────────────────────────
export const getMyMeetings = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });

    // Tenants see ALL meetings in their org; Staff & Buyers see only their own
    let meetings;
    if (req.user!.role === "tenant") {
      meetings = await meetingService.getAllMeetingsForTenant(tenantId);
    } else {
      meetings = await meetingService.getMeetingsForUser(tenantId, req.user!.id);
    }

    return res.status(200).json({ meetings });
  } catch (err: any) {
    console.error("[Meetings] getMyMeetings:", err.message);
    return res.status(500).json({ error: "Failed to fetch meetings." });
  }
};

// ─────────────────────────────────────────────
// GET /api/meetings/:id
// Get a specific meeting's full details
// ─────────────────────────────────────────────
export const getMeetingById = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });

    const meetingId = req.params["id"] as string;
    const meeting = await meetingService.getMeetingById(tenantId, meetingId);
    if (!meeting) return res.status(404).json({ error: "Meeting not found." });

    return res.status(200).json({ meeting });
  } catch (err: any) {
    console.error("[Meetings] getMeetingById:", err.message);
    return res.status(500).json({ error: "Failed to fetch meeting." });
  }
};

// ─────────────────────────────────────────────
// PATCH /api/meetings/:id
// Reschedule or update a meeting
// ─────────────────────────────────────────────
export const updateMeeting = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });

    const parsed = UpdateMeetingSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ errors: parsed.error.flatten() });
    }

    const meetingId = req.params["id"] as string;
    const meeting = await meetingService.updateMeeting(tenantId, meetingId, parsed.data);
    if (!meeting) return res.status(404).json({ error: "Meeting not found or access denied." });

    return res.status(200).json({ message: "Meeting updated successfully.", meeting });
  } catch (err: any) {
    console.error("[Meetings] updateMeeting:", err.message);
    return res.status(500).json({ error: "Failed to update meeting." });
  }
};

// ─────────────────────────────────────────────
// DELETE /api/meetings/:id
// Cancel and delete a meeting
// ─────────────────────────────────────────────
export const deleteMeeting = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });

    const meetingId = req.params["id"] as string;
    const result = await meetingService.deleteMeeting(tenantId, meetingId);
    if (!result) return res.status(404).json({ error: "Meeting not found or access denied." });

    return res.status(200).json({ message: "Meeting cancelled and deleted. Cancellation emails dispatched." });
  } catch (err: any) {
    console.error("[Meetings] deleteMeeting:", err.message);
    return res.status(500).json({ error: "Failed to delete meeting." });
  }
};

// ─────────────────────────────────────────────
// POST /api/meetings/:id/participants
// Add a participant to an existing meeting
// ─────────────────────────────────────────────
export const addParticipant = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });

    const parsed = AddParticipantSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ errors: parsed.error.flatten() });
    }

    const meetingId = req.params["id"] as string;
    const participant = await meetingService.addParticipant(tenantId, meetingId, parsed.data);
    if (!participant) return res.status(404).json({ error: "Meeting not found or access denied." });

    return res.status(201).json({ message: "Participant added and invitation email dispatched.", participant });
  } catch (err: any) {
    console.error("[Meetings] addParticipant:", err.message);
    // Business logic errors (duplicate, not found)
    if (err.message.includes("already in the meeting") || err.message.includes("not found")) {
      return res.status(400).json({ error: err.message });
    }
    return res.status(500).json({ error: "Failed to add participant." });
  }
};

// ─────────────────────────────────────────────
// DELETE /api/meetings/:id/participants/:participantId
// Remove a participant from a meeting
// ─────────────────────────────────────────────
export const removeParticipant = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant." });

    // Clean IDs of common copy-paste artifacts like quotes and backticks
    const cleanId = (id: string) => id.trim().replace(/[`"']/g, "");
    
    const meetingId = cleanId(req.params["id"] as string);
    const participantId = cleanId(req.params["participantId"] as string);

    // Standard UUID regex (8-4-4-4-12 hex)
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    
    if (!uuidRegex.test(meetingId)) {
      return res.status(400).json({ error: `Invalid meeting ID format: "${meetingId}"` });
    }
    if (!uuidRegex.test(participantId)) {
      return res.status(400).json({ 
        error: `Invalid participant ID format: "${participantId}". Please ensure you copied the UUID correctly from the participants list.` 
      });
    }

    const result = await meetingService.removeParticipant(tenantId, meetingId, participantId);

    if (!result) return res.status(404).json({ error: "Meeting or participant not found." });

    return res.status(200).json({ message: "Participant removed successfully." });
  } catch (err: any) {
    console.error("[Meetings] removeParticipant:", err.message);
    return res.status(500).json({ error: "Failed to remove participant." });
  }
};

// ─────────────────────────────────────────────
// GET /api/meetings/join/:roomName
// PUBLIC — validate and return meeting details by room name (for guests)
// ─────────────────────────────────────────────
export const joinMeeting = async (req: Request, res: Response) => {
  try {
    const roomName = req.params["roomName"] as string;
    const meeting = await meetingService.getMeetingByLink(roomName);
    if (!meeting) {
      return res.status(404).json({ error: "Meeting not found or the link is invalid." });
    }

    return res.status(200).json({ meeting });
  } catch (err: any) {
    console.error("[Meetings] joinMeeting:", err.message);
    return res.status(500).json({ error: "Failed to validate meeting link." });
  }
};
