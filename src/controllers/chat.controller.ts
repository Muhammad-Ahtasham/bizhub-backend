import type { Request, Response } from "express";
import * as chatService from "../services/chat.service.js";
import * as groupService from "../services/chat-group.service.js";
import * as requestService from "../services/group-request.service.js";
import { resolveTenantId } from "../middleware/feature.middleware.js";
import { uploadToS3 } from "../utils/s3.js";
import { handleApiError } from "../utils/errors.js";
import { isValidUUID, validatePagination } from "../utils/validation.js";
import { prisma } from "../prisma.js";
import {
  assertUserIdsAreStaffOrBuyerInTenant,
  resolveStaffOrBuyerRolesForTenant,
  assertChatMembersBelongToTenant,
  assertBuyerCanAddMembers,
} from "../services/chat-membership.validation.js";
import {
  SendDirectMessageSchema,
  CreateGroupSchema,
  UpdateGroupSchema,
  UpdateGroupMembersSchema,
  SendGroupMessageSchema,
} from "../validation/schemas.js";

// ═══════════════════════════════════════════════
// DIRECT CHAT
// ═══════════════════════════════════════════════

export const getChatUsers = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const users = await chatService.getChatUsers(tenantId, req.user!.id);
    res.status(200).json(users);
  } catch (error: any) {
    handleApiError(error, res, 500);
  }
};

export const sendDirectMessage = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const data = SendDirectMessageSchema.parse(req.body);

    // Enforce strict role+ID matching within the same tenant.
    let recipientExists = false;
    if (data.to_role === "tenant") {
      recipientExists = data.to_id === tenantId;
    } else if (data.to_role === "staff") {
      const staff = await prisma.staff.findFirst({
        where: { id: data.to_id, tenant_id: tenantId, is_active: true },
        select: { id: true },
      });
      recipientExists = Boolean(staff);
    } else if (data.to_role === "buyer") {
      const buyer = await prisma.buyer.findFirst({
        where: { id: data.to_id, tenant_id: tenantId },
        select: { id: true },
      });
      recipientExists = Boolean(buyer);
    }

    if (!recipientExists) {
      return res.status(400).json({
        error: "Invalid recipient. to_id does not match to_role in this tenant.",
      });
    }

    const msg = await chatService.sendDirectMessage({
      tenant_id: tenantId,
      from_id: req.user!.id,
      from_role: req.user!.role,
      to_id: data.to_id,
      to_role: data.to_role,
      message: data.message?.trim() || undefined,
      type: data.type,
      file_url: data.file_url || undefined,
      file_type: data.file_type || undefined,
      file_name: data.file_name || undefined,
      file_size: data.file_size,
    });

    res.status(201).json(msg);
  } catch (error: any) {
    handleApiError(error, res);
  }
};

export const getConversation = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const contactId = req.params.contactId as string;
    const { limit, skip } = validatePagination(
      req.query.limit as string | undefined,
      req.query.skip as string | undefined
    );

    const messages = await chatService.getConversation(tenantId, req.user!.id, contactId, { limit, skip });
    res.status(200).json(messages);
  } catch (error: any) {
    handleApiError(error, res, 500);
  }
};

export const markConversationRead = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const contactId = req.params.contactId as string;
    const result = await chatService.markConversationRead(tenantId, contactId, req.user!.id);
    res.status(200).json({ marked_read: result.count });
  } catch (error: any) {
    handleApiError(error, res, 500);
  }
};

export const getContactList = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const contacts = await chatService.getContactList(tenantId, req.user!.id);
    res.status(200).json(contacts);
  } catch (error: any) {
    handleApiError(error, res, 500);
  }
};

export const getUnreadCount = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const count = await chatService.getUnreadCount(tenantId, req.user!.id);
    res.status(200).json({ unread_count: count });
  } catch (error: any) {
    handleApiError(error, res, 500);
  }
};

// ═══════════════════════════════════════════════
// GROUP CHAT
// ═══════════════════════════════════════════════

export const createGroup = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const data = CreateGroupSchema.parse(req.body);

    // If Buyer is creating, validate they only add assigned staff or the admin
    if (req.user!.role === "buyer") {
      await assertBuyerCanAddMembers(tenantId, req.user!.id, data.member_ids);
    } else {
      await assertChatMembersBelongToTenant(tenantId, data.member_ids);
    }

    const group = await groupService.createGroup({
      tenant_id: tenantId,
      name: data.name,
      created_by: req.user!.id,
      created_by_role: req.user!.role as any,
      is_approved: true, // Everyone can create groups directly now
      members: data.member_ids,
    });

    res.status(201).json(group);
  } catch (error: any) {
    handleApiError(error, res);
  }
};

export const getGroups = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    let groups;
    if (req.user!.role === "tenant") {
      groups = await groupService.findGroupsByTenant(tenantId);
    } else {
      groups = await groupService.findGroupsForUser(tenantId, req.user!.id);
    }

    res.status(200).json(groups);
  } catch (error: any) {
    handleApiError(error, res, 500);
  }
};

export const getGroupById = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const group = await groupService.findGroupById(req.params.groupId as string);
    if (!group || group.tenant_id !== tenantId) {
      return res.status(404).json({ error: "Group not found" });
    }

    if (req.user!.role !== "tenant") {
      const isMember = group.members.some((m) => m.user_id === req.user!.id);
      if (!isMember) return res.status(404).json({ error: "Group not found" });
    }

    res.status(200).json(group);
  } catch (error: any) {
    handleApiError(error, res, 500);
  }
};

export const updateGroup = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Only admin can update groups." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const group = await groupService.findGroupById(req.params.groupId as string);
    if (!group || group.tenant_id !== tenantId) {
      return res.status(404).json({ error: "Group not found" });
    }

    // Permission check: Only admin or group creator can update the group
    if (req.user!.role !== "tenant" && group.created_by !== req.user!.id) {
      return res.status(403).json({ error: "Only the admin or the group creator can update this group." });
    }

    const data = UpdateGroupSchema.parse(req.body);
    if (data.name) {
      const updated = await groupService.updateGroupName(tenantId, group.id, data.name);
      return res.status(200).json(updated);
    }

    res.status(200).json(group);
  } catch (error: any) {
    handleApiError(error, res);
  }
};

export const deleteGroup = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const group = await groupService.findGroupById(req.params.groupId as string);
    if (!group || group.tenant_id !== tenantId) {
      return res.status(404).json({ error: "Group not found" });
    }

    // Permission check: Only admin or group creator can delete
    if (req.user!.role !== "tenant" && group.created_by !== req.user!.id) {
      return res.status(403).json({ error: "Only the admin or the group creator can delete this group." });
    }

    await groupService.deleteGroup(group.id);
    res.status(200).json({ status: 1, message: "Group deleted." });
  } catch (error: any) {
    handleApiError(error, res, 500);
  }
};

export const addGroupMembers = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const group = await groupService.findGroupById(req.params.groupId as string);
    if (!group || group.tenant_id !== tenantId) {
      return res.status(404).json({ error: "Group not found" });
    }

    // Permission check: Only admin or group creator can add members
    if (req.user!.role !== "tenant" && group.created_by !== req.user!.id) {
      return res.status(403).json({ error: "Only the admin or the group creator can add members." });
    }

    const data = UpdateGroupMembersSchema.parse(req.body);

    // If a Buyer is adding members, check assignments
    if (req.user!.role === "buyer") {
      await assertBuyerCanAddMembers(tenantId, req.user!.id, data.members);
    } else {
      await assertChatMembersBelongToTenant(tenantId, data.members);
    }

    await groupService.addMembers(group.id, data.members);

    const updated = await groupService.findGroupById(group.id);
    res.status(200).json(updated);
  } catch (error: any) {
    handleApiError(error, res);
  }
};

export const removeGroupMember = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const groupId = (req.params.groupId as string).trim();
    const memberId = (req.params.memberId as string).trim();
    if (!isValidUUID(groupId)) {
      return res.status(400).json({ error: "Invalid group ID format." });
    }
    if (!isValidUUID(memberId)) {
      return res.status(400).json({ error: "Invalid member user ID format." });
    }

    const group = await groupService.findGroupById(groupId);
    if (!group || group.tenant_id !== tenantId) {
      return res.status(404).json({ error: "Group not found" });
    }

    // Permission check: Only admin or group creator can remove members
    if (req.user!.role !== "tenant" && group.created_by !== req.user!.id) {
      return res.status(403).json({ error: "Only the admin or the group creator can remove members." });
    }

    await groupService.removeMember(group.id, memberId);

    const updated = await groupService.findGroupById(group.id);
    res.status(200).json(updated);
  } catch (error: any) {
    if (error?.code === "P2025") {
      return res.status(404).json({ error: "Member not found in this group." });
    }
    handleApiError(error, res);
  }
};

export const sendGroupMessage = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const group = await groupService.findGroupById(req.params.groupId as string);
    if (!group || group.tenant_id !== tenantId) {
      return res.status(404).json({ error: "Group not found" });
    }

    const isMember = group.members.some((m) => m.user_id === req.user!.id);
    if (!isMember && req.user!.role !== "tenant") {
      return res.status(403).json({ error: "You are not a member of this group." });
    }

    const data = SendGroupMessageSchema.parse(req.body);

    const msg = await groupService.sendGroupMessage({
      group_id: group.id,
      from_id: req.user!.id,
      from_role: req.user!.role,
      message: data.message?.trim() || undefined,
      type: data.type,
      file_url: data.file_url || undefined,
      file_type: data.file_type || undefined,
      file_name: data.file_name || undefined,
      file_size: data.file_size,
    });

    res.status(201).json(msg);
  } catch (error: any) {
    handleApiError(error, res);
  }
};

export const getGroupMessages = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const group = await groupService.findGroupById(req.params.groupId as string);
    if (!group || group.tenant_id !== tenantId) {
      return res.status(404).json({ error: "Group not found" });
    }

    const isMember = group.members.some((m) => m.user_id === req.user!.id);
    if (!isMember && req.user!.role !== "tenant") {
      return res.status(403).json({ error: "You are not a member of this group." });
    }

    const { limit, skip } = validatePagination(
      req.query.limit as string | undefined,
      req.query.skip as string | undefined
    );

    const messages = await groupService.getGroupMessages(group.id, { limit, skip });
    res.status(200).json(messages);
  } catch (error: any) {
    handleApiError(error, res, 500);
  }
};

export const markGroupRead = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const group = await groupService.findGroupById(req.params.groupId as string);
    if (!group || group.tenant_id !== tenantId) {
      return res.status(404).json({ error: "Group not found" });
    }

    const result = await groupService.markGroupMessagesRead(group.id, req.user!.id);
    res.status(200).json({ marked_read: result.count });
  } catch (error: any) {
    handleApiError(error, res, 500);
  }
};

// ═══════════════════════════════════════════════
// FILE UPLOAD IN CHAT
// ═══════════════════════════════════════════════

export const uploadChatFile = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const file = req.file as Express.Multer.File;
    if (!file) {
      return res.status(400).json({ error: "No file uploaded." });
    }

    const fileUrl = await uploadToS3({
      tenantId,
      folder: "attachments",
      module: "chat",
      file,
    });

    res.status(201).json({
      file_url: fileUrl,
      file_name: file.originalname,
      file_type: file.mimetype,
      file_size: file.size,
    });
  } catch (error: any) {
    handleApiError(error, res);
  }
};
