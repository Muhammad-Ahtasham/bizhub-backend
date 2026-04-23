import { prisma } from "../prisma.js";

export const sendDirectMessage = async (data: {
  tenant_id: string;
  from_id: string;
  from_role: string;
  to_id: string;
  to_role: string;
  message?: string | undefined;
  type?: string | undefined;
  file_url?: string | undefined;
  file_type?: string | undefined;
  file_name?: string | undefined;
  file_size?: number | undefined;
}) => {
  return prisma.chatMessage.create({
    data: {
      tenant_id: data.tenant_id,
      from_id: data.from_id,
      to_id: data.to_id,
      from_role: data.from_role,
      to_role: data.to_role,
      message: data.message ?? null,
      type: data.type ?? "text",
      file_url: data.file_url ?? null,
      file_type: data.file_type ?? null,
      file_name: data.file_name ?? null,
      file_size: data.file_size ?? null,
    },
  });
};

export const getConversation = async (
  tenantId: string,
  userA: string,
  userB: string,
  pagination: { limit: number; skip: number }
) => {
  return prisma.chatMessage.findMany({
    where: {
      tenant_id: tenantId,
      OR: [
        { from_id: userA, to_id: userB },
        { from_id: userB, to_id: userA },
      ],
    },
    orderBy: { created_at: "desc" },
    take: pagination.limit,
    skip: pagination.skip,
  });
};

export const markConversationRead = async (
  tenantId: string,
  fromId: string,
  toId: string
) => {
  return prisma.chatMessage.updateMany({
    where: {
      tenant_id: tenantId,
      from_id: fromId,
      to_id: toId,
      is_read: false,
    },
    data: { is_read: true },
  });
};

export const getContactList = async (tenantId: string, userId: string) => {
  const sent = await prisma.chatMessage.findMany({
    where: { tenant_id: tenantId, from_id: userId },
    select: { to_id: true, to_role: true },
    distinct: ["to_id"],
  });

  const received = await prisma.chatMessage.findMany({
    where: { tenant_id: tenantId, to_id: userId },
    select: { from_id: true, from_role: true },
    distinct: ["from_id"],
  });

  const contactMap = new Map<string, string>();
  for (const s of sent) contactMap.set(s.to_id, s.to_role);
  for (const r of received) contactMap.set(r.from_id, r.from_role);

  const contacts: Array<{
    user_id: string;
    user_role: string;
    full_name: string;
    email: string;
    last_message: any;
    unread_count: number;
  }> = [];

  for (const [contactId, contactRole] of contactMap) {
    let userInfo: { full_name: string; email: string } | null = null;

    if (contactRole === "tenant") {
      userInfo = await prisma.tenant.findUnique({
        where: { id: contactId },
        select: { full_name: true, email: true },
      });
    } else if (contactRole === "staff") {
      userInfo = await prisma.staff.findUnique({
        where: { id: contactId },
        select: { full_name: true, email: true },
      });
    } else if (contactRole === "buyer") {
      userInfo = await prisma.buyer.findUnique({
        where: { id: contactId },
        select: { full_name: true, email: true },
      });
    }

    if (!userInfo) continue;

    const lastMessage = await prisma.chatMessage.findFirst({
      where: {
        tenant_id: tenantId,
        OR: [
          { from_id: userId, to_id: contactId },
          { from_id: contactId, to_id: userId },
        ],
      },
      orderBy: { created_at: "desc" },
    });

    const unreadCount = await prisma.chatMessage.count({
      where: {
        tenant_id: tenantId,
        from_id: contactId,
        to_id: userId,
        is_read: false,
      },
    });

    contacts.push({
      user_id: contactId,
      user_role: contactRole,
      full_name: userInfo.full_name,
      email: userInfo.email,
      last_message: lastMessage,
      unread_count: unreadCount,
    });
  }

  contacts.sort((a, b) => {
    const aTime = a.last_message?.created_at?.getTime() ?? 0;
    const bTime = b.last_message?.created_at?.getTime() ?? 0;
    return bTime - aTime;
  });

  return contacts;
};

export const getUnreadCount = async (tenantId: string, userId: string) => {
  return prisma.chatMessage.count({
    where: {
      tenant_id: tenantId,
      to_id: userId,
      is_read: false,
    },
  });
};

export const getChatUsers = async (tenantId: string, currentUserId: string) => {
  const [tenant, staff, buyer] = await Promise.all([
    prisma.tenant.findMany({
      where: { id: tenantId },
      select: { id: true, full_name: true, email: true },
    }),
    prisma.staff.findMany({
      where: { tenant_id: tenantId, is_active: true },
      select: { id: true, full_name: true, email: true },
    }),
    prisma.buyer.findMany({
      where: { tenant_id: tenantId },
      select: { id: true, full_name: true, email: true },
    }),
  ]);

  const users: Array<{ id: string; full_name: string; email: string; role: string }> = [];

  for (const t of tenant) {
    if (t.id !== currentUserId) users.push({ ...t, role: "tenant" });
  }
  for (const s of staff) {
    if (s.id !== currentUserId) users.push({ ...s, role: "staff" });
  }
  for (const b of buyer) {
    if (b.id !== currentUserId) users.push({ ...b, role: "buyer" });
  }

  return users;
};
