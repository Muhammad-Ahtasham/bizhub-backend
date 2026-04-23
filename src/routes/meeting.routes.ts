import { Router } from "express";
import { authenticate, requireSubscription } from "../middleware/auth.middleware.js";
import { requireFeature } from "../middleware/feature.middleware.js";
import * as ctrl from "../controllers/meeting.controller.js";

const router = Router();

// ─────────────────────────────────────────────
// PUBLIC route — No auth required
// GET /api/meetings/join/:roomName
// Used by external guests to validate and access their meeting room
// ─────────────────────────────────────────────
router.get("/join/:roomName", ctrl.joinMeeting);

// ─────────────────────────────────────────────
// PROTECTED routes — Requires valid JWT + active subscription + MEETING_CALENDAR feature
// ─────────────────────────────────────────────
router.use(authenticate, requireSubscription, requireFeature("MEETING_CALENDAR"));

// Meeting CRUD
router.post("/", ctrl.scheduleMeeting);
router.get("/", ctrl.getMyMeetings);
router.get("/:id", ctrl.getMeetingById);
router.patch("/:id", ctrl.updateMeeting);
router.delete("/:id", ctrl.deleteMeeting);

// Participant Management
router.post("/:id/participants", ctrl.addParticipant);
router.delete("/:id/participants/:participantId", ctrl.removeParticipant);

export default router;
