import { prisma } from "../prisma.js";
import crypto from "crypto";

// Helper type for field updates
export interface DocSignField {
  name: string;
  type: string;
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
  isSigned: boolean;
  [key: string]: any;
}

export const docSignService = {
  // TENANT METHODS
  async getAllForTenant(tenantId: string) {
    return prisma.docSign.findMany({
      where: { tenant_id: tenantId, is_deleted: false },
      include: { assignments: true },
      orderBy: { created_at: "desc" },
    });
  },

  async getById(id: string, tenantId: string) {
    return prisma.docSign.findUnique({
      where: { id, tenant_id: tenantId, is_deleted: false },
      include: {
        assignments: {
          include: {
            staff: { select: { id: true, full_name: true, email: true } },
            buyer: { select: { id: true, full_name: true, email: true } },
          },
        },
      },
    });
  },

  async create(tenantId: string, name: string, fields: string, originalName: string, url: string, mimetype: string, size: number) {
    return prisma.docSign.create({
      data: {
        tenant_id: tenantId,
        name,
        fields,
        file_original_name: originalName,
        url,
        mimetype,
        size,
      },
    });
  },

  async delete(id: string, tenantId: string) {
    return prisma.docSign.updateMany({
      where: { id, tenant_id: tenantId },
      data: { is_deleted: true }
    });
  },

  // TEMPLATES & GROUPS METHODS
  async getAllTemplates(tenantId: string) {
    return prisma.eSignTemplate.findMany({
        where: { tenant_id: tenantId, is_active: true },
        include: { group: true },
        orderBy: { created_at: "desc" }
    });
  },

  async getTemplateById(id: string, tenantId: string) {
      return prisma.eSignTemplate.findFirst({
          where: { id, tenant_id: tenantId, is_active: true },
          include: { group: true }
      });
  },

  async createTemplate(tenantId: string, data: { name: string, url: string, fields?: string, groupId?: string, mimetype?: string, size?: number }) {
      return prisma.eSignTemplate.create({
          data: {
              tenant_id: tenantId,
              name: data.name,
              url: data.url,
              fields: data.fields || "[]",
              group_id: data.groupId || null,
              mimetype: data.mimetype || null,
              size: data.size || null
          }
      });
  },

  async deleteTemplate(id: string, tenantId: string) {
      return prisma.eSignTemplate.updateMany({
          where: { id, tenant_id: tenantId },
          data: { is_active: false }
      });
  },

  async getAllGroups(tenantId: string) {
      return prisma.templateGroup.findMany({
          where: { tenant_id: tenantId },
          include: { templates: true },
          orderBy: { created_at: "desc" }
      });
  },

  async createGroup(tenantId: string, name: string) {
      return prisma.templateGroup.create({
          data: {
              tenant_id: tenantId,
              name
          }
      });
  },

  async deleteGroup(id: string, tenantId: string) {
      return prisma.templateGroup.deleteMany({
          where: { id, tenant_id: tenantId }
      });
  },

  async assign(docsignId: string, staffIds: string[], buyerIds: string[], emails: string[], tenantId: string) {
    // Verify document belongs to tenant
    const doc = await prisma.docSign.findUnique({ where: { id: docsignId } });
    if (!doc || doc.tenant_id !== tenantId) {
        throw new Error("DocSign not found or unauthorized");
    }

    // 1. Get existing assignments
    const existing = await prisma.docSignAssignment.findMany({
      where: { docsign_id: docsignId },
    });

    const existingStaff = existing.filter(a => a.staff_id).map(a => a.staff_id as string);
    const existingBuyer = existing.filter(a => a.buyer_id).map(a => a.buyer_id as string);
    const existingEmail = existing.filter(a => a.email).map(a => a.email as string);

    const staffToDelete = existingStaff.filter(id => !staffIds.includes(id));
    const staffToInsert = staffIds.filter(id => !existingStaff.includes(id));

    const buyerToDelete = existingBuyer.filter(id => !buyerIds.includes(id));
    const buyerToInsert = buyerIds.filter(id => !existingBuyer.includes(id));

    const emailToDelete = existingEmail.filter(e => !emails.includes(e));
    const emailToInsert = emails.filter(e => !existingEmail.includes(e));

    // 2. Perform deletions
    if (staffToDelete.length > 0) {
      await prisma.docSignAssignment.deleteMany({
        where: { docsign_id: docsignId, staff_id: { in: staffToDelete } },
      });
    }
    if (buyerToDelete.length > 0) {
      await prisma.docSignAssignment.deleteMany({
        where: { docsign_id: docsignId, buyer_id: { in: buyerToDelete } },
      });
    }
    if (emailToDelete.length > 0) {
      await prisma.docSignAssignment.deleteMany({
        where: { docsign_id: docsignId, email: { in: emailToDelete } },
      });
    }

    // 3. Perform insertions
    const assignmentsToCreate = [];
    for (const staffId of staffToInsert) {
      assignmentsToCreate.push({ docsign_id: docsignId, staff_id: staffId });
    }
    for (const buyerId of buyerToInsert) {
      assignmentsToCreate.push({ docsign_id: docsignId, buyer_id: buyerId });
    }
    for (const email of emailToInsert) {
      assignmentsToCreate.push({ 
        docsign_id: docsignId, 
        email: email,
        token: crypto.randomBytes(25).toString('hex')
      });
    }

    if (assignmentsToCreate.length > 0) {
      await prisma.docSignAssignment.createMany({
        data: assignmentsToCreate,
      });
    }

    const emailAssignments = assignmentsToCreate.filter(a => a.email);

    return { 
        addedStaff: staffToInsert, 
        addedBuyers: buyerToInsert, 
        addedEmails: emailAssignments, 
        docName: doc.name 
    };
  },

  // SIGNER (STAFF / BUYER) METHODS
  async getAssignmentsForSigner(userId: string, userType: "staff" | "buyer") {
    const whereClause = userType === "staff" ? { staff_id: userId } : { buyer_id: userId };
    
    return prisma.docSignAssignment.findMany({
      where: whereClause,
      include: { docsign: true },
      orderBy: { assigned_at: "desc" },
    });
  },

  async getAssignmentDetails(assignmentId: string, userId: string, userType: "staff" | "buyer") {
     const whereClause = userType === "staff" ? { staff_id: userId } : { buyer_id: userId };

     return prisma.docSignAssignment.findFirst({
        where: {
            id: assignmentId, ...whereClause
        },
        include: { docsign: true }
     });
  },

  async uploadSignedDoc(assignmentId: string, userId: string, userType: "staff" | "buyer", signedUrl: string, fields: string) {
      const whereClause = userType === "staff" ? { staff_id: userId } : { buyer_id: userId };
      
      const assignment = await prisma.docSignAssignment.findFirst({
         where: { id: assignmentId, ...whereClause }
      });

      if (!assignment) {
          throw new Error("Assignment not found or unauthorized.");
      }

      if (assignment.my_doc_url) {
          throw new Error("You have already signed this document.");
      }

      // Update the assignment
      await prisma.docSignAssignment.update({
          where: { id: assignment.id },
          data: {
              my_doc_url: signedUrl,
              fields: fields,
              is_signed: true
          }
      });

      // Update main document
      await prisma.docSign.update({
          where: { id: assignment.docsign_id },
          data: {
              signed_url: signedUrl,
              fields: fields,
              status: true 
          }
      });

      return { status: 1, message: "Signed document uploaded successfully." };
  },

  // EXTERNAL RECIPIENT METHODS
  async getExternalAssignmentDetails(token: string) {
     return prisma.docSignAssignment.findUnique({
        where: { token: token },
        include: { docsign: true }
     });
  },

  async uploadExternalSignedDoc(token: string, signedUrl: string, fields: string) {
      const assignment = await prisma.docSignAssignment.findUnique({
         where: { token: token }, 
         include: { docsign: true }
      });

      if (!assignment) {
          throw new Error("Assignment not found or invalid token.");
      }

      if (assignment.my_doc_url) {
          throw new Error("You have already signed this document.");
      }

      // Update the assignment
      await prisma.docSignAssignment.update({
          where: { id: assignment.id },
          data: {
              my_doc_url: signedUrl,
              fields: fields,
              is_signed: true
          }
      });

      // Update main document
      await prisma.docSign.update({
          where: { id: assignment.docsign_id },
          data: {
              signed_url: signedUrl,
              fields: fields,
              status: true 
          }
      });

      return { status: 1, message: "Signed document uploaded successfully via external link." };
  }
};
