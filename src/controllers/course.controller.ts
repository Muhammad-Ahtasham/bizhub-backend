import type { Request, Response } from "express";
import * as courseService from "../services/course.service.js";
import * as lessonService from "../services/lesson.service.js";
import { resolveTenantId } from "../middleware/feature.middleware.js";
import { uploadToS3, deleteFromS3, deleteS3Folder, sanitizeS3Name } from "../utils/s3.js";
import { prisma } from "../prisma.js";
import {
  CreateCourseCategorySchema,
  UpdateCourseCategorySchema,
  CreateCourseSchema,
  UpdateCourseSchema,
  AssignCourseSchema,
  CreateSectionSchema,
  UpdateSectionSchema,
  CreateLessonSchema,
  UpdateLessonSchema,
  CreateMaterialSchema,
} from "../validation/schemas.js";

// ─────────────────────────────────────────────
// Categories
// ─────────────────────────────────────────────

export const createCategory = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Access denied. Only tenants can create categories." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const data = CreateCourseCategorySchema.parse(req.body);
    const category = await courseService.createCategory(tenantId, data);
    res.status(201).json({ status: 1, message: "Category created", data: category });
  } catch (error: any) {
    res.status(400).json({ error: error.message || error.errors });
  }
};

export const getCategories = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const categories = await courseService.getCategories(tenantId);
    res.status(200).json({ status: 1, data: categories });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const updateCategory = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Access denied. Only tenants can update categories." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const data = UpdateCourseCategorySchema.parse(req.body);
    const category = await courseService.updateCategory(tenantId, req.params.id as string, data);
    res.status(200).json({ status: 1, message: "Category updated", data: category });
  } catch (error: any) {
    const status = error.message?.includes("Access denied") ? 403 : 400;
    res.status(status).json({ error: error.message || error.errors });
  }
};

export const deleteCategory = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Access denied. Only tenants can delete categories." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    await courseService.deleteCategory(tenantId, req.params.id as string);
    res.status(200).json({ status: 1, message: "Category deleted" });
  } catch (error: any) {
    const status = error.message?.includes("Access denied") ? 403 : 400;
    res.status(status).json({ error: error.message });
  }
};

// ─────────────────────────────────────────────
// Courses
// ─────────────────────────────────────────────

export const createCourse = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Access denied. Only tenants can create courses." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const data = CreateCourseSchema.parse(req.body);

    // Handle Image Upload to S3
    if (req.file) {
      const imageUrl = await uploadToS3({
        tenantId,
        folder: data.name,
        module: "images",
        file: req.file,
      });
      data.image_url = imageUrl;
    }

    const course = await courseService.createCourse(tenantId, data);
    res.status(201).json({ status: 1, message: "Course created", data: course });
  } catch (error: any) {
    res.status(400).json({ error: error.message || error.errors });
  }
};

export const getCourses = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const role = req.user!.role;

    let courses;
    if (role === "tenant") {
      const filters: { search?: string; category_id?: string; is_published?: boolean } = {};
      if (req.query.search) filters.search = req.query.search as string;
      if (req.query.category_id) filters.category_id = req.query.category_id as string;
      if (req.query.is_published === "true") filters.is_published = true;
      else if (req.query.is_published === "false") filters.is_published = false;

      courses = await courseService.getCoursesForTenant(tenantId, filters);
    } else {
      courses = await courseService.getCoursesForStaff(req.user!.id, tenantId);
    }

    res.status(200).json({ status: 1, data: courses });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const getCourseById = async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const course = await courseService.getCourseById(req.params.id as string, tenantId);
    res.status(200).json({ status: 1, data: course });
  } catch (error: any) {
    const status = error.message?.includes("not found") ? 404 : error.message?.includes("Access denied") ? 403 : 500;
    res.status(status).json({ error: error.message });
  }
};

export const updateCourse = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Access denied. Only tenants can update courses." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const data = UpdateCourseSchema.parse(req.body);

    // Fetch existing course for S3 cleanup and course name
    const existingCourse = await prisma.course.findUnique({
      where: { id: req.params.id as string },
    });

    if (!existingCourse || existingCourse.tenant_id !== tenantId) {
      return res.status(404).json({ error: "Course not found" });
    }

    // Handle Image Update in S3
    if (req.file) {
      // Delete old image if it exists
      if (existingCourse.image_url) {
        await deleteFromS3(existingCourse.image_url);
      }

      const imageUrl = await uploadToS3({
        tenantId,
        folder: data.name || existingCourse.name,
        module: "images",
        file: req.file,
      });
      data.image_url = imageUrl;
    }

    const course = await courseService.updateCourse(tenantId, req.params.id as string, data);
    res.status(200).json({ status: 1, message: "Course updated", data: course });
  } catch (error: any) {
    const status = error.message?.includes("Access denied") ? 403 : 400;
    res.status(status).json({ error: error.message || error.errors });
  }
};

export const deleteCourse = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Access denied. Only tenants can delete courses." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    // Fetch course to get name for S3 folder deletion
    const course = await prisma.course.findUnique({
        where: { id: req.params.id as string },
    });

    if (course && course.tenant_id === tenantId) {
        // Delete the entire course folder in S3 (folder name is sanitized)
        const sanitizedFolderName = sanitizeS3Name(course.name);
        await deleteS3Folder(`tenants/${tenantId}/courses/${sanitizedFolderName}`);
    }

    await courseService.deleteCourse(tenantId, req.params.id as string);
    res.status(200).json({ status: 1, message: "Course deleted" });
  } catch (error: any) {
    const status = error.message?.includes("Access denied") ? 403 : 400;
    res.status(status).json({ error: error.message });
  }
};

export const assignStaff = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Access denied. Only tenants can assign staff to courses." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const data = AssignCourseSchema.parse(req.body);
    const result = await courseService.assignStaffToCourse(tenantId, req.params.id as string, data.staff_ids);
    res.status(200).json({ status: 1, message: "Staff assigned to course", data: result });
  } catch (error: any) {
    const status = error.message?.includes("Access denied") ? 403 : 400;
    res.status(status).json({ error: error.message || error.errors });
  }
};

// ─────────────────────────────────────────────
// Sections
// ─────────────────────────────────────────────

export const createSection = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Access denied. Only tenants can create sections." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const data = CreateSectionSchema.parse(req.body);
    const section = await lessonService.createSection(tenantId, req.params.id as string, data);
    res.status(201).json({ status: 1, message: "Section created", data: section });
  } catch (error: any) {
    const status = error.message?.includes("Access denied") ? 403 : 400;
    res.status(status).json({ error: error.message || error.errors });
  }
};

export const updateSection = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Access denied. Only tenants can update sections." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const data = UpdateSectionSchema.parse(req.body);
    const section = await lessonService.updateSection(tenantId, req.params.id as string, data);
    res.status(200).json({ status: 1, message: "Section updated", data: section });
  } catch (error: any) {
    const status = error.message?.includes("Access denied") ? 403 : 400;
    res.status(status).json({ error: error.message || error.errors });
  }
};

export const deleteSection = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Access denied. Only tenants can delete sections." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    // Fetch section to find materials for S3 cleanup
    const section = await prisma.courseSection.findUnique({
      where: { id: req.params.id as string },
      include: {
        course: true, // Need this for tenant_id
        lessons: {
          include: {
            materials: true,
          },
        },
      },
    });

    if (section && section.course.tenant_id === tenantId) {
      // Collect all material URLs
      const urls = section.lessons.flatMap((l) => l.materials.map((m) => m.url).filter(Boolean));
      // Delete from S3
      await Promise.all(urls.map((url) => deleteFromS3(url!)));
    }

    await lessonService.deleteSection(tenantId, req.params.id as string);
    res.status(200).json({ status: 1, message: "Section deleted" });
  } catch (error: any) {
    const status = error.message?.includes("Access denied") ? 403 : 400;
    res.status(status).json({ error: error.message });
  }
};

// ─────────────────────────────────────────────
// Lessons
// ─────────────────────────────────────────────

export const createLesson = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Access denied. Only tenants can create lessons." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const data = CreateLessonSchema.parse(req.body);
    const lesson = await lessonService.createLesson(tenantId, req.params.id as string, data);
    res.status(201).json({ status: 1, message: "Lesson created", data: lesson });
  } catch (error: any) {
    const status = error.message?.includes("Access denied") ? 403 : 400;
    res.status(status).json({ error: error.message || error.errors });
  }
};

export const updateLesson = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Access denied. Only tenants can update lessons." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const data = UpdateLessonSchema.parse(req.body);
    const lesson = await lessonService.updateLesson(tenantId, req.params.id as string, data);
    res.status(200).json({ status: 1, message: "Lesson updated", data: lesson });
  } catch (error: any) {
    const status = error.message?.includes("Access denied") ? 403 : 400;
    res.status(status).json({ error: error.message || error.errors });
  }
};

export const deleteLesson = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Access denied. Only tenants can delete lessons." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    // Fetch lesson to find materials for S3 cleanup
    const lesson = await prisma.lesson.findUnique({
      where: { id: req.params.id as string },
      include: {
        materials: true,
        section: {
          include: {
            course: true,
          },
        },
      },
    });

    if (lesson && lesson.section.course.tenant_id === tenantId) {
      const urls = lesson.materials.map((m) => m.url).filter(Boolean);
      await Promise.all(urls.map((url) => deleteFromS3(url!)));
    }

    await lessonService.deleteLesson(tenantId, req.params.id as string);
    res.status(200).json({ status: 1, message: "Lesson deleted" });
  } catch (error: any) {
    const status = error.message?.includes("Access denied") ? 403 : 400;
    res.status(status).json({ error: error.message });
  }
};

// ─────────────────────────────────────────────
// Materials
// ─────────────────────────────────────────────

export const createMaterial = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Access denied. Only tenants can add materials." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    const data = CreateMaterialSchema.parse(req.body);

    // Fetch course name for S3 path
    const lesson = await prisma.lesson.findUnique({
        where: { id: req.params.id as string },
        include: { section: { include: { course: true } } }
    });

    if (!lesson || lesson.course_id === null) {
        return res.status(404).json({ error: "Lesson or Course not found" });
    }

    // Handle Material Upload to S3
    if (req.file) {
        const fileUrl = await uploadToS3({
            tenantId,
            folder: lesson.section.course.name,
            module: "materials",
            file: req.file
        });
        data.url = fileUrl;
        data.mimetype = req.file.mimetype;
        data.size = req.file.size;
    }

    const material = await lessonService.createMaterial(tenantId, req.params.id as string, data);
    res.status(201).json({ status: 1, message: "Material added", data: material });
  } catch (error: any) {
    const status = error.message?.includes("Access denied") ? 403 : 400;
    res.status(status).json({ error: error.message || error.errors });
  }
};

export const deleteMaterial = async (req: Request, res: Response) => {
  try {
    if (req.user!.role !== "tenant") {
      return res.status(403).json({ error: "Access denied. Only tenants can delete materials." });
    }

    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: "Unable to resolve tenant" });

    // Fetch material for S3 cleanup
    const material = await prisma.material.findUnique({
        where: { id: req.params.id as string }
    });

    if (material && material.url) {
        await deleteFromS3(material.url);
    }

    await lessonService.deleteMaterial(tenantId, req.params.id as string);
    res.status(200).json({ status: 1, message: "Material deleted" });
  } catch (error: any) {
    const status = error.message?.includes("Access denied") ? 403 : 400;
    res.status(status).json({ error: error.message });
  }
};
