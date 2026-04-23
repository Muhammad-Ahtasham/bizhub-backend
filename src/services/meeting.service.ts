import { prisma } from "../prisma.js";
import nodemailer from "nodemailer";
import { randomBytes } from "crypto";
import type { CreateMeetingInput, UpdateMeetingInput, AddParticipantInput } from "../validation/meeting.schema.js";

// ─────────────────────────────────────────────
// Email helpers
// ─────────────────────────────────────────────

const getTransporter = async () => {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    throw new Error(
      "Missing SMTP configuration. Please configure SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASS in your .env file."
    );
  }

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === "true",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
};

const formatDateTime = (dt: Date) =>
  dt.toLocaleString("en-AU", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const buildMeetingEmailHtml = (params: {
  recipientName: string;
  title: string;
  description?: string | null;
  date: Date;
  startTime: Date;
  endTime: Date;
  timezone: string;
  meetingLink: string;
  isGuest?: boolean;
  action: "scheduled" | "updated" | "cancelled";
}) => {
  const { recipientName, title, description, startTime, endTime, timezone, meetingLink, isGuest, action } = params;

  const actionColors: Record<string, string> = {
    scheduled: "#6c5ce7",
    updated: "#0984e3",
    cancelled: "#d63031",
  };

  const actionLabels: Record<string, string> = {
    scheduled: "Meeting Scheduled",
    updated: "Meeting Updated",
    cancelled: "Meeting Cancelled",
  };

  const color = actionColors[action];
  const label = actionLabels[action];

  return `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 0; background: #f8f9fa; border-radius: 12px; overflow: hidden;">
      <div style="background: ${color}; padding: 32px 40px; text-align: center;">
        <h1 style="color: #fff; margin: 0; font-size: 24px; font-weight: 700;">📅 ${label}</h1>
      </div>
      <div style="padding: 36px 40px; background: #fff;">
        <p style="color: #2d3436; font-size: 16px; margin-top: 0;">Hi <strong>${recipientName}</strong>,</p>
        ${
          action === "cancelled"
            ? `<p style="color: #555; font-size: 15px;">We're sorry to inform you that the following meeting has been <strong style="color: #d63031;">cancelled</strong>.</p>`
            : `<p style="color: #555; font-size: 15px;">You have been invited to the following meeting${action === "updated" ? " (details updated)" : ""}:</p>`
        }
        
        <div style="background: #f0f0fe; border-left: 4px solid ${color}; border-radius: 8px; padding: 20px 24px; margin: 24px 0;">
          <h2 style="color: #2d3436; margin: 0 0 12px; font-size: 20px;">${title}</h2>
          ${description ? `<p style="color: #636e72; font-size: 14px; margin: 0 0 12px; font-style: italic;">${description}</p>` : ""}
          <p style="margin: 4px 0; color: #2d3436; font-size: 14px;">🕐 <strong>Start:</strong> ${formatDateTime(startTime)}</p>
          <p style="margin: 4px 0; color: #2d3436; font-size: 14px;">🕝 <strong>End:</strong> ${formatDateTime(endTime)}</p>
          <p style="margin: 4px 0; color: #2d3436; font-size: 14px;">🌏 <strong>Timezone:</strong> ${timezone}</p>
        </div>

        ${
          action !== "cancelled"
            ? `
          <div style="text-align: center; margin: 32px 0 24px;">
            <a href="${meetingLink}"
               style="background: ${color}; color: #fff; padding: 14px 32px; text-decoration: none; border-radius: 8px; font-weight: 700; font-size: 16px; display: inline-block; letter-spacing: 0.5px;">
              ${isGuest ? "🚪 Join as Guest" : "🎥 Join Meeting"}
            </a>
          </div>
          ${isGuest ? '<p style="text-align: center; color: #888; font-size: 13px;">No account required — this is your personal guest link.</p>' : ""}
        `
            : ""
        }
      </div>
      <div style="background: #f8f9fa; padding: 20px 40px; text-align: center; border-top: 1px solid #eee;">
        <p style="color: #aaa; font-size: 12px; margin: 0;">This email was sent by BizHub Platform. Please do not reply to this email.</p>
      </div>
    </div>
  `;
};

const sendMeetingEmail = async (params: {
  to: string;
  recipientName: string;
  title: string;
  description?: string | null;
  date: Date;
  startTime: Date;
  endTime: Date;
  timezone: string;
  meetingLink: string;
  isGuest?: boolean;
  action: "scheduled" | "updated" | "cancelled";
}) => {
  try {
    const transporter = await getTransporter();
    const html = buildMeetingEmailHtml(params);
    const subjectMap = {
      scheduled: `Meeting Invitation: ${params.title}`,
      updated: `Meeting Updated: ${params.title}`,
      cancelled: `Meeting Cancelled: ${params.title}`,
    };
    await transporter.sendMail({
      from: '"BizHub Meetings" <noreply@bizhub.local>',
      to: params.to,
      subject: subjectMap[params.action],
      html,
    });
    console.log(`[Meetings] Email (${params.action}) sent to ${params.to}`);
  } catch (err: any) {
    // Log but don't throw — email failure should not break the API response
    console.error(`[Meetings] Failed to send email to ${params.to}:`, err.message);
  }
};

// ─────────────────────────────────────────────
// Meeting helpers
// ─────────────────────────────────────────────

const generateMeetingLink = (title: string): { roomName: string; meetingLink: string } => {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .substring(0, 30);

  const randomSuffix = randomBytes(5).toString("hex");
  const roomName = `${slug}-${randomSuffix}`;
  const baseUrl = process.env.APP_URL || "http://localhost:3001";
  const meetingLink = `${baseUrl}/meeting/${roomName}`;
  return { roomName, meetingLink };
};

// Resolves the display name for a user given their ID and role
const resolveUserName = async (userId: string, role: "tenant" | "staff" | "buyer"): Promise<string | null> => {
  if (role === "tenant") {
    const t = await prisma.tenant.findUnique({ where: { id: userId }, select: { full_name: true } });
    return t?.full_name ?? null;
  }
  if (role === "staff") {
    const s = await prisma.staff.findUnique({ where: { id: userId }, select: { full_name: true } });
    return s?.full_name ?? null;
  }
  if (role === "buyer") {
    const b = await prisma.buyer.findUnique({ where: { id: userId }, select: { full_name: true } });
    return b?.full_name ?? null;
  }
  return null;
};

// ─────────────────────────────────────────────
// Service functions
// ─────────────────────────────────────────────

/**
 * Schedule a new meeting and dispatch invitation emails.
 */
export const scheduleMeeting = async (
  tenantId: string,
  creatorId: string,
  creatorRole: "tenant" | "staff" | "buyer",
  input: CreateMeetingInput
) => {
  const { title, description, date, startTime, endTime, timezone, internalStaffIds, buyerId, includeAdmin, externalEmails } = input;

  const { roomName, meetingLink } = generateMeetingLink(title);

  // Create meeting record
  const meeting = await prisma.meeting.create({
    data: {
      tenant_id: tenantId,
      created_by: creatorId,
      title,
      description: description ?? null,
      date: new Date(date),
      start_time: new Date(startTime),
      end_time: new Date(endTime),
      timezone,
      room_name: roomName,
      meeting_link: meetingLink,
    },
  });

  // Collect all participant records to bulk-create (de-duplicated)
  const participantMap = new Map<string, {
    meeting_id: string;
    user_id: string | null;
    email: string;
    type: "internal" | "external";
  }>();

  // Helper to add unique participant
  const addUnique = (p: { user_id: string | null; email: string; type: "internal" | "external" }) => {
    const key = p.user_id ? `uid-${p.user_id}` : `email-${p.email.toLowerCase()}`;
    if (!participantMap.has(key)) {
      participantMap.set(key, { meeting_id: meeting.id, ...p });
    }
  };

  // 0. Add the CREATOR as a participant
  if (creatorRole === "tenant") {
    const t = await prisma.tenant.findUnique({ where: { id: creatorId }, select: { email: true } });
    if (t) addUnique({ user_id: creatorId, email: t.email, type: "internal" });
  } else if (creatorRole === "staff") {
    const s = await prisma.staff.findUnique({ where: { id: creatorId }, select: { email: true } });
    if (s) addUnique({ user_id: creatorId, email: s.email, type: "internal" });
  } else if (creatorRole === "buyer") {
    const b = await prisma.buyer.findUnique({ where: { id: creatorId }, select: { email: true } });
    if (b) addUnique({ user_id: creatorId, email: b.email, type: "internal" });
  }

  // 1. Internal staff participants
  if (internalStaffIds && internalStaffIds.length > 0) {
    const staffList = await prisma.staff.findMany({
      where: { id: { in: internalStaffIds }, tenant_id: tenantId },
      select: { id: true, email: true },
    });
    for (const staff of staffList) {
      addUnique({ user_id: staff.id, email: staff.email, type: "internal" });
    }
  }

  // 2. Buyer participant
  if (buyerId) {
    const buyer = await prisma.buyer.findFirst({
      where: { id: buyerId, tenant_id: tenantId },
      select: { id: true, email: true },
    });
    if (buyer) {
      addUnique({ user_id: buyer.id, email: buyer.email, type: "internal" });
    }
  }

  // 3. Tenant (Admin) participant
  if (includeAdmin) {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, email: true },
    });
    if (tenant) {
      addUnique({ user_id: tenant.id, email: tenant.email, type: "internal" });
    }
  }

  // 4. External email participants
  if (externalEmails && externalEmails.length > 0) {
    for (const email of externalEmails) {
      addUnique({ user_id: null, email, type: "external" });
    }
  }

  const finalParticipants = Array.from(participantMap.values());

  // Bulk create participants
  await prisma.meetingParticipant.createMany({ data: finalParticipants, skipDuplicates: true });

  // Dispatch emails asynchronously
  const emailPayload = {
    title,
    description,
    date: new Date(date),
    startTime: new Date(startTime),
    endTime: new Date(endTime),
    timezone,
    meetingLink,
    action: "scheduled" as const,
  };

  for (const p of finalParticipants) {
    sendMeetingEmail({
      to: p.email,
      recipientName: p.email,
      isGuest: p.type === "external",
      title: emailPayload.title,
      description: emailPayload.description ?? null,
      date: emailPayload.date,
      startTime: emailPayload.startTime,
      endTime: emailPayload.endTime,
      timezone: emailPayload.timezone,
      meetingLink: emailPayload.meetingLink,
      action: emailPayload.action,
    });
  }

  return prisma.meeting.findUnique({
    where: { id: meeting.id },
    include: { participants: true },
  });
};

/**
 * Get all upcoming meetings for the calling user (scoped to their tenantId).
 */
export const getMeetingsForUser = async (tenantId: string, userId: string) => {
  return prisma.meeting.findMany({
    where: {
      tenant_id: tenantId,
      participants: { some: { user_id: userId } },
    },
    include: {
      participants: true,
    },
    orderBy: { date: "asc" },
  });
};

/**
 * Get all meetings created within a tenant (Admin view).
 */
export const getAllMeetingsForTenant = async (tenantId: string) => {
  return prisma.meeting.findMany({
    where: { tenant_id: tenantId },
    include: { participants: true },
    orderBy: { date: "asc" },
  });
};

/**
 * Get a single meeting by ID, enforcing tenant isolation.
 */
export const getMeetingById = async (tenantId: string, meetingId: string) => {
  const meeting = await prisma.meeting.findFirst({
    where: { id: meetingId, tenant_id: tenantId },
    include: { participants: true },
  });
  return meeting;
};

/**
 * Update an existing meeting. Sends "Updated Meeting" emails to all participants.
 */
export const updateMeeting = async (
  tenantId: string,
  meetingId: string,
  input: UpdateMeetingInput
) => {
  const existing = await prisma.meeting.findFirst({
    where: { id: meetingId, tenant_id: tenantId },
    include: { participants: true },
  });

  if (!existing) return null;

  const updated = await prisma.meeting.update({
    where: { id: meetingId },
    data: {
      ...(input.title && { title: input.title }),
      ...(input.description !== undefined && { description: input.description ?? null }),
      ...(input.date && { date: new Date(input.date) }),
      ...(input.startTime && { start_time: new Date(input.startTime) }),
      ...(input.endTime && { end_time: new Date(input.endTime) }),
      ...(input.timezone && { timezone: input.timezone }),
    },
    include: { participants: true },
  });

  // Notify all current participants of update
  const emailPayload = {
    title: updated.title,
    description: updated.description,
    date: updated.date,
    startTime: updated.start_time,
    endTime: updated.end_time,
    timezone: updated.timezone,
    meetingLink: updated.meeting_link,
    action: "updated" as const,
  };

  for (const p of updated.participants) {
    sendMeetingEmail({
      to: p.email,
      recipientName: p.email,
      isGuest: p.type === "external",
      ...emailPayload,
    });
  }

  return updated;
};

/**
 * Delete (cancel) a meeting. Sends "Cancelled" emails to all participants first.
 */
export const deleteMeeting = async (tenantId: string, meetingId: string) => {
  const existing = await prisma.meeting.findFirst({
    where: { id: meetingId, tenant_id: tenantId },
    include: { participants: true },
  });

  if (!existing) return null;

  // Notify all participants of cancellation before deleting
  const emailPayload = {
    title: existing.title,
    description: existing.description,
    date: existing.date,
    startTime: existing.start_time,
    endTime: existing.end_time,
    timezone: existing.timezone,
    meetingLink: existing.meeting_link,
    action: "cancelled" as const,
  };

  for (const p of existing.participants) {
    sendMeetingEmail({
      to: p.email,
      recipientName: p.email,
      isGuest: p.type === "external",
      ...emailPayload,
    });
  }

  await prisma.meeting.delete({ where: { id: meetingId } });
  return existing;
};

/**
 * Add a single participant to an existing meeting and send invite email.
 */
export const addParticipant = async (
  tenantId: string,
  meetingId: string,
  input: AddParticipantInput
) => {
  const meeting = await prisma.meeting.findFirst({
    where: { id: meetingId, tenant_id: tenantId },
  });

  if (!meeting) return null;

  let email: string;
  let userId: string | null = null;
  let type: "internal" | "external" = "external";

  if (input.staffId) {
    const staff = await prisma.staff.findFirst({
      where: { id: input.staffId, tenant_id: tenantId },
      select: { id: true, email: true },
    });
    if (!staff) throw new Error("Staff member not found in this organization");
    email = staff.email;
    userId = staff.id;
    type = "internal";
  } else if (input.buyerId) {
    const buyer = await prisma.buyer.findFirst({
      where: { id: input.buyerId, tenant_id: tenantId },
      select: { id: true, email: true },
    });
    if (!buyer) throw new Error("Buyer not found in this organization");
    email = buyer.email;
    userId = buyer.id;
    type = "internal";
  } else if (input.tenantId) {
    // Only allow adding the ADMIN of the CURRENT tenant
    if (input.tenantId !== tenantId) throw new Error("Unauthorized to invite this tenant admin");
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, email: true },
    });
    if (!tenant) throw new Error("Tenant admin not found");
    email = tenant.email;
    userId = tenant.id;
    type = "internal";
  } else if (input.email) {
    email = input.email;
    type = "external";
  } else {
    throw new Error("No valid participant identifier provided");
  }

  // Check for duplicate
  const exists = await prisma.meetingParticipant.findFirst({
    where: { meeting_id: meetingId, email },
  });
  if (exists) throw new Error("This participant is already in the meeting");

  const participant = await prisma.meetingParticipant.create({
    data: {
      meeting_id: meetingId,
      user_id: userId,
      email,
      type,
    },
  });

  // Send invite email
  sendMeetingEmail({
    to: email,
    recipientName: email,
    title: meeting.title,
    description: meeting.description,
    date: meeting.date,
    startTime: meeting.start_time,
    endTime: meeting.end_time,
    timezone: meeting.timezone,
    meetingLink: meeting.meeting_link,
    isGuest: type === "external",
    action: "scheduled",
  });

  return participant;
};

/**
 * Remove a participant from a meeting.
 */
export const removeParticipant = async (
  tenantId: string,
  meetingId: string,
  participantId: string
) => {
  // Verify meeting belongs to tenant
  const meeting = await prisma.meeting.findFirst({
    where: { id: meetingId, tenant_id: tenantId },
  });

  if (!meeting) return null;

  const participant = await prisma.meetingParticipant.findFirst({
    where: { id: participantId, meeting_id: meetingId },
  });

  if (!participant) return null;

  await prisma.meetingParticipant.delete({ where: { id: participantId } });
  return participant;
};

/**
 * Public join endpoint — validates the meeting link and returns meeting details.
 * No auth required — for external guest access.
 */
export const getMeetingByLink = async (meetingLink: string) => {
  const meeting = await prisma.meeting.findFirst({
    where: { room_name: meetingLink },
    select: {
      id: true,
      title: true,
      description: true,
      date: true,
      start_time: true,
      end_time: true,
      timezone: true,
      meeting_link: true,
      room_name: true,
    },
  });

  return meeting;
};
