import type { Request, Response } from "express";
import { docSignService } from "../services/docsign.service.js";
import { resolveTenantId } from "../middleware/feature.middleware.js";
import { uploadToS3 } from "../utils/s3.js";
import { prisma } from "../prisma.js";
import { sendESignExternalEmail } from "../utils/mailer.js";

const handleError = (res: Response, error: any) => {
    const message = error.message || "An unexpected error occurred";
    const status = message.toLowerCase().includes("not found") ? 404 : 400;
    res.status(status).json({ error: message });
};

export const handleGetAllForTenant = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Unauthorized" });

        const docs = await docSignService.getAllForTenant(tenantId);
        res.status(200).json(docs);
    } catch (error: any) {
        handleError(res, error);
    }
};

export const handleGetByIdForTenant = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Unauthorized" });

        const doc = await docSignService.getById(req.params.id as string, tenantId);
        if (!doc) return res.status(404).json({ error: "Document not found" });
        res.status(200).json(doc);
    } catch (error: any) {
        handleError(res, error);
    }
};

export const handleCreateDocSign = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Unauthorized" });

        const file = req.file;
        if (!file) return res.status(400).json({ error: "File is required" });

        const { name, fields } = req.body;
        if (!name) return res.status(400).json({ error: "Name is required" });

        const s3Url = await uploadToS3({
            tenantId,
            folder: "docsign/original",
            module: "documents",
            file
        });

        const doc = await docSignService.create(tenantId, name, fields || "[]", file.originalname, s3Url, file.mimetype, file.size);
        res.status(201).json(doc);
    } catch (error: any) {
        handleError(res, error);
    }
};

export const handleDeleteDocSign = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Unauthorized" });

        await docSignService.delete(req.params.id as string, tenantId);
        res.status(200).json({ message: "Document deleted successfully" });
    } catch (error: any) {
        handleError(res, error);
    }
};

export const handleAssignDocSign = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Unauthorized" });

        const { staff_ids, buyer_ids, emails } = req.body;
        
        const result = await docSignService.assign(
            req.params.id as string, 
            Array.isArray(staff_ids) ? staff_ids : [], 
            Array.isArray(buyer_ids) ? buyer_ids : [], 
            Array.isArray(emails) ? emails : [],
            tenantId
        );

        // Auto-Generate Notifications using Notification model
        const notificationsToCreate = [];
        for (const sId of result.addedStaff) {
             notificationsToCreate.push({
                 staff_id: sId,
                 title: "New Document Assigned",
                 body: `You have been assigned to sign a new document: ${result.docName}`
             });
        }
        for (const bId of result.addedBuyers) {
             notificationsToCreate.push({
                 buyer_id: bId,
                 title: "New Document Assigned",
                 body: `You have been assigned to review and sign a new document: ${result.docName}`
             });
        }

        if (notificationsToCreate.length > 0) {
            await prisma.notification.createMany({ data: notificationsToCreate });
        }

        // Send Emails for external assignments
        const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:3001";
        const emailPromises = result.addedEmails.map(async (emailData: any) => {
            if (emailData.email && emailData.token) {
                const signLink = `${FRONTEND_URL}/esign/${emailData.token}`;
                return sendESignExternalEmail({
                    to: emailData.email,
                    docName: result.docName,
                    signLink
                }).catch(e => console.error(`Failed to send e-sign email to ${emailData.email}`, e));
            }
        });

        await Promise.all(emailPromises);

        res.status(200).json({ message: "Assignments updated successfully", assignments: result });
    } catch (error: any) {
        handleError(res, error);
    }
};

// SIGNER METHODS (Staff & Buyer)
export const handleGetSignerDocSigns = async (req: Request, res: Response) => {
    try {
        const userId = req.user?.id;
        const userType = req.user?.role === "staff" ? "staff" : "buyer";
        if (!userId) return res.status(401).json({ error: "Unauthorized" });

        const assignments = await docSignService.getAssignmentsForSigner(userId, userType);
        res.status(200).json(assignments);
    } catch (error: any) {
        handleError(res, error);
    }
};

export const handleGetSignerDocSignById = async (req: Request, res: Response) => {
    try {
        const userId = req.user?.id;
        const userType = req.user?.role === "staff" ? "staff" : "buyer";
        if (!userId) return res.status(401).json({ error: "Unauthorized" });

        const assignment = await docSignService.getAssignmentDetails(req.params.id as string, userId, userType);
        if (!assignment) return res.status(404).json({ error: "Assignment not found" });

        res.status(200).json(assignment);
    } catch (error: any) {
        handleError(res, error);
    }
};

export const handleUploadSignedDocSign = async (req: Request, res: Response) => {
    try {
        const userId = req.user?.id;
        const userType = req.user?.role === "staff" ? "staff" : "buyer";
        if (!userId) return res.status(401).json({ error: "Unauthorized" });

        const file = req.file;
        if (!file) return res.status(400).json({ error: "File is required" });

        const { fields } = req.body;

        const assignmentRecord = await prisma.docSignAssignment.findUnique({
            where: { id: req.params.id as string },
            include: { docsign: true }
        });
        
        if (!assignmentRecord) return res.status(404).json({ error: "Assignment not found" });

        const s3Url = await uploadToS3({
            tenantId: assignmentRecord.docsign.tenant_id,
            folder: "docsign/signed",
            module: "documents",
            file
        });

        const result = await docSignService.uploadSignedDoc(req.params.id as string, userId, userType, s3Url, fields || "[]");
        res.status(200).json(result);
    } catch (error: any) {
        handleError(res, error);
    }
};

// EXTERNAL SIGNER METHODS (Token-based)
export const handleGetExternalSignerDocSignById = async (req: Request, res: Response) => {
    try {
        const assignment = await docSignService.getExternalAssignmentDetails(req.params.token as string);
        if (!assignment) return res.status(404).json({ error: "Assignment not found or invalid token" });

        res.status(200).json(assignment);
    } catch (error: any) {
        handleError(res, error);
    }
};

export const handleUploadExternalSignedDocSign = async (req: Request, res: Response) => {
    try {
        const file = req.file;
        if (!file) return res.status(400).json({ error: "File is required" });

        const { fields } = req.body;

        const assignmentRecord = await prisma.docSignAssignment.findUnique({
            where: { token: req.params.token as string },
            include: { docsign: true }
        });
        
        if (!assignmentRecord) return res.status(404).json({ error: "Assignment not found or invalid token" });

        const s3Url = await uploadToS3({
            tenantId: assignmentRecord.docsign.tenant_id,
            folder: "docsign/signed/external",
            module: "documents",
            file
        });

        const result = await docSignService.uploadExternalSignedDoc(req.params.token as string, s3Url, fields || "[]");
        res.status(200).json(result);
    } catch (error: any) {
        handleError(res, error);
    }
};

// TEMPLATE HANDLERS
export const handleGetAllTemplates = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Unauthorized" });

        const templates = await docSignService.getAllTemplates(tenantId);
        res.status(200).json(templates);
    } catch (error: any) {
        handleError(res, error);
    }
};

export const handleCreateTemplate = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Unauthorized" });

        const file = req.file;
        if (!file) return res.status(400).json({ error: "File is required" });

        const { name, fields, groupId } = req.body;
        if (!name) return res.status(400).json({ error: "Name is required" });

        const s3Url = await uploadToS3({
            tenantId,
            folder: "esign/templates",
            module: "documents",
            file
        });

        const template = await docSignService.createTemplate(tenantId, {
            name,
            url: s3Url,
            fields,
            groupId,
            mimetype: file.mimetype,
            size: file.size
        });
        res.status(201).json(template);
    } catch (error: any) {
        handleError(res, error);
    }
};

export const handleDeleteTemplate = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Unauthorized" });

        await docSignService.deleteTemplate(req.params.id as string, tenantId);
        res.status(200).json({ message: "Template deleted successfully" });
    } catch (error: any) {
        handleError(res, error);
    }
};

// GROUP HANDLERS
export const handleGetAllGroups = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Unauthorized" });

        const groups = await docSignService.getAllGroups(tenantId);
        res.status(200).json(groups);
    } catch (error: any) {
        handleError(res, error);
    }
};

export const handleCreateGroup = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Unauthorized" });

        const { name } = req.body;
        if (!name) return res.status(400).json({ error: "Group name is required" });

        const group = await docSignService.createGroup(tenantId, name);
        res.status(201).json(group);
    } catch (error: any) {
        handleError(res, error);
    }
};

export const handleDeleteGroup = async (req: Request, res: Response) => {
    try {
        const tenantId = await resolveTenantId(req);
        if (!tenantId) return res.status(401).json({ error: "Unauthorized" });

        await docSignService.deleteGroup(req.params.id as string, tenantId);
        res.status(200).json({ message: "Group deleted successfully" });
    } catch (error: any) {
        handleError(res, error);
    }
};
