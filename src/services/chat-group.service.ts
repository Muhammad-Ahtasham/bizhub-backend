import { prisma } from "../prisma.js";

export const GROUP_NAME_EXISTS_MESSAGE =
  "Group name already exists in your company. Please choose another name.";

/**
 * Per-tenant group name uniqueness (case-insensitive, trimmed).
 */
export const assertUniqueGroupNameForTenant = async (
  tenantId: string,
  name: string,
  options?: { excludeGroupId?: string }
) => {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error("Group name is required.");
  }

  const existing = await prisma.chatGroup.findFirst({
    where: {
      tenant_id: tenantId,
      name: { equals: trimmed, mode: "insensitive" },
      ...(options?.excludeGroupId ? { id: { not: options.excludeGroupId } } : {}),
    },
    select: { id: true },
  });

  if (existing) {
    throw new Error(GROUP_NAME_EXISTS_MESSAGE);
  }
};

export const createGroup = async (data: {
  tenant_id: string;
  name: string;
  created_by: string;
  created_by_role: string;
  is_approved: boolean;
  members: Array<{ user_id: string; user_role: string }>;
}) => {
  const trimmedName = data.name.trim();
  await assertUniqueGroupNameForTenant(data.tenant_id, trimmedName);

  // Always include both creator and tenant admin in every group.
  const baseMembers: Array<{ user_id: string; user_role: string; role: string }> = [
    { user_id: data.created_by, user_role: data.created_by_role, role: data.created_by_role === "tenant" ? "admin" : "member" },
    { user_id: data.tenant_id, user_role: "tenant", role: "admin" },
    ...data.members.map((m) => ({
      user_id: m.user_id,
      user_role: m.user_role,
      role: m.user_role === "tenant" ? "admin" : "member",
    })),
  ];
  const uniqueMembers = Array.from(
    new Map(baseMembers.map((m) => [m.user_id, m])).values()
  );

  return prisma.chatGroup.create({
    data: {
      tenant_id: data.tenant_id,
      name: trimmedName,
      created_by: data.created_by,
      created_by_role: data.created_by_role,
      is_approved: data.is_approved,
      members: {
        create: uniqueMembers,
      },
    },
    include: { members: true },
  });
};

export const findGroupsByTenant = async (tenantId: string) => {
  return prisma.chatGroup.findMany({
    where: { tenant_id: tenantId, is_approved: true },
    include: {
      members: true,
      _count: { select: { messages: true } },
    },
    orderBy: { updated_at: "desc" },
  });
};

export const findGroupsForUser = async (tenantId: string, userId: string) => {
  return prisma.chatGroup.findMany({
    where: {
      tenant_id: tenantId,
      is_approved: true,
      members: { some: { user_id: userId } },
    },
    include: {
      members: true,
      _count: { select: { messages: true } },
    },
    orderBy: { updated_at: "desc" },
  });
};

export const findGroupById = async (groupId: string) => {
  return prisma.chatGroup.findUnique({
    where: { id: groupId },
    include: { members: true },
  });
};

export const updateGroupName = async (tenantId: string, groupId: string, name: string) => {
  const trimmedName = name.trim();
  await assertUniqueGroupNameForTenant(tenantId, trimmedName, { excludeGroupId: groupId });

  return prisma.chatGroup.update({
    where: { id: groupId },
    data: { name: trimmedName },
    include: { members: true },
  });
};

export const deleteGroup = async (groupId: string) => {
  return prisma.chatGroup.delete({ where: { id: groupId } });
};

export const addMembers = async (
  groupId: string,
  members: Array<{ user_id: string; user_role: string }>
) => {
  const creates = members.map((m) =>
    prisma.chatGroupMember.upsert({
      where: { group_id_user_id: { group_id: groupId, user_id: m.user_id } },
      create: { group_id: groupId, user_id: m.user_id, role: "member", user_role: m.user_role },
      update: {},
    })
  );
  return prisma.$transaction(creates);
};

export const removeMember = async (groupId: string, userId: string) => {
  return prisma.chatGroupMember.delete({
    where: { group_id_user_id: { group_id: groupId, user_id: userId } },
  });
};

export const sendGroupMessage = async (data: {
  group_id: string;
  from_id: string;
  from_role: string;
  message?: string | undefined;
  type?: string | undefined;
  file_url?: string | undefined;
  file_type?: string | undefined;
  file_name?: string | undefined;
  file_size?: number | undefined;
}) => {
  const msg = await prisma.groupMessage.create({
    data: {
      group_id: data.group_id,
      from_id: data.from_id,
      from_role: data.from_role,
      message: data.message ?? null,
      type: data.type ?? "text",
      file_url: data.file_url ?? null,
      file_type: data.file_type ?? null,
      file_name: data.file_name ?? null,
      file_size: data.file_size ?? null,
    },
  });

  await prisma.chatGroup.update({
    where: { id: data.group_id },
    data: { updated_at: new Date() },
  });

  return msg;
};

export const getGroupMessages = async (
  groupId: string,
  pagination: { limit: number; skip: number }
) => {
  return prisma.groupMessage.findMany({
    where: { group_id: groupId },
    include: { reads: { select: { user_id: true, read_at: true } } },
    orderBy: { created_at: "desc" },
    take: pagination.limit,
    skip: pagination.skip,
  });
};

export const markGroupMessagesRead = async (groupId: string, userId: string) => {
  const unreadMessages = await prisma.groupMessage.findMany({
    where: {
      group_id: groupId,
      from_id: { not: userId },
      reads: { none: { user_id: userId } },
    },
    select: { id: true },
  });

  if (unreadMessages.length === 0) return { count: 0 };

  const creates = unreadMessages.map((m) =>
    prisma.groupMessageRead.create({
      data: { message_id: m.id, user_id: userId },
    })
  );

  await prisma.$transaction(creates);
  return { count: unreadMessages.length };
};

export const getGroupUnreadCount = async (groupId: string, userId: string) => {
  return prisma.groupMessage.count({
    where: {
      group_id: groupId,
      from_id: { not: userId },
      reads: { none: { user_id: userId } },
    },
  });
};
