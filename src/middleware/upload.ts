import multer from "multer";

/**
 * Configure Multer with memory storage.
 * Files will be temporarily held in RAM before being streamed to S3,
 * which is more efficient for cloud storage than disk persistence.
 */
const storage = multer.memoryStorage();

// Standard upload (profiles, documents, etc.)
export const upload = multer({
    storage,
    limits: {
        fileSize: 10 * 1024 * 1024, // 10MB per file
    },
});

// Appraisal photos: larger per-file limit (phone RAW/HEIC can exceed 10MB)
export const appraisalUpload = multer({
    storage,
    limits: {
        fileSize: 25 * 1024 * 1024, // 25MB per file
    },
});

// Middleware to handle single file uploads with field name 'file'
export const singleUpload = upload.single("file");

// Middleware to handle multiple files (e.g. for bulk folders)
export const multiUpload = upload.any();

export const multiUploadAppraisalPhotos = appraisalUpload.any();
