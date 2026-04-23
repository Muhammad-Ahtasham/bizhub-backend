import { Router } from "express";
import { authenticate, requireRole, requireSubscription } from "../middleware/auth.middleware.js";
import { requireFeature } from "../middleware/feature.middleware.js";
import * as documentController from "../controllers/document.controller.js";
import { singleUpload, multiUpload } from "../middleware/upload.js";

const router = Router();

// ---------------------------------------------------
// External Public Routes (Token-based)
// ---------------------------------------------------
// No 'authenticate' middleware here - access is via token
router.get("/external/:token", documentController.handleGetExternalContents);

// Authenticated Routes
router.use(authenticate);
router.use(requireSubscription);

// Global Feature Check
router.use(requireFeature("DOCUMENT_CENTRE"));

// ---------------------------------------------------
// Document Center (Folders & Files)
// ---------------------------------------------------

// List top-level folders - Shared for Tenant & Staff
router.get("/folders", requireRole("tenant", "staff"), documentController.handleListFolders);

// Get folder with files and subfolders - Shared
router.get("/folders/:folderId", requireRole("tenant", "staff"), documentController.handleGetFolderContents);

// ZIP Download - Shared
router.get("/folders/:folderId/download", requireRole("tenant", "staff"), documentController.handleDownloadFolder);

// MANAGEMENT ACTIONS: ONLY THE TENANT CAN MODIFY (Upload, Delete, Rename)
router.post("/folders", requireRole("tenant"), documentController.handleCreateFolder);
router.patch("/folders/:folderId", requireRole("tenant"), documentController.handleUpdateFolder);
router.delete("/folders/:folderId", requireRole("tenant"), documentController.handleDeleteFolder);

// File Upload to Folder
router.post("/folders/:folderId/files", requireRole("tenant"), singleUpload, documentController.handleUploadFile);

// Nested Folder Upload (Recursive)
router.post("/folders/:folderId/upload-folder", requireRole("tenant"), multiUpload, documentController.handleUploadNestedFolder);

// File Delete
router.delete("/files/:fileId", requireRole("tenant"), documentController.handleDeleteFile);

// Permissions & Sharing (Admin Only)
router.post("/share/internal/:type/:id", requireRole("tenant"), documentController.handleShareInternal);
router.post("/share/external/:type/:id", requireRole("tenant"), documentController.handleShareExternal);
router.get("/share/external/:type/:id", requireRole("tenant"), documentController.handleListExternalShares);
router.delete("/share/external/:shareId", requireRole("tenant"), documentController.handleRevokeExternalShare);

export default router;
