import { Router } from "express";
import { authenticate, requireSubscription } from "../middleware/auth.middleware.js";
import { requireFeature } from "../middleware/feature.middleware.js";
import { singleUpload } from "../middleware/upload.js";
import * as ctrl from "../controllers/chat.controller.js";

const router = Router();

router.use(authenticate, requireSubscription, requireFeature("CHAT"));

// ── Direct Chat ──────────────────────────────
router.get("/users", ctrl.getChatUsers);
router.get("/contacts", ctrl.getContactList);
router.get("/unread", ctrl.getUnreadCount);
router.post("/direct", ctrl.sendDirectMessage);
router.get("/direct/:contactId", ctrl.getConversation);
router.post("/direct/:contactId/read", ctrl.markConversationRead);

// ── File Upload ──────────────────────────────
router.post("/upload", singleUpload, ctrl.uploadChatFile);

// ── Group Chat ───────────────────────────────
router.post("/groups", ctrl.createGroup);
router.get("/groups", ctrl.getGroups);
router.get("/groups/:groupId", ctrl.getGroupById);
router.patch("/groups/:groupId", ctrl.updateGroup);
router.delete("/groups/:groupId", ctrl.deleteGroup);
router.post("/groups/:groupId/members", ctrl.addGroupMembers);
router.delete("/groups/:groupId/members/:memberId", ctrl.removeGroupMember);
router.post("/groups/:groupId/messages", ctrl.sendGroupMessage);
router.get("/groups/:groupId/messages", ctrl.getGroupMessages);
router.post("/groups/:groupId/read", ctrl.markGroupRead);

export default router;
