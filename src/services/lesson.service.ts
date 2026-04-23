import { deleteFromS3 } from "../utils/s3.js";
import { prisma } from "../prisma.js";
import type {
  CreateSectionInput,
  UpdateSectionInput,
  CreateLessonInput,
  UpdateLessonInput,
  CreateMaterialInput,
} from "../validation/schemas.js";

// ─────────────────────────────────────────────
// Ownership Helpers
// ─────────────────────────────────────────────

const verifyCourseOwnership = async (courseId: string, tenantId: string) => {
  const course = await prisma.course.findUnique({ where: { id: courseId }, select: { tenant_id: true } });
  if (!course) throw new Error("Course not found");
  if (course.tenant_id !== tenantId) throw new Error("Access denied: you do not own this course");
  return course;
};

const verifySectionOwnership = async (sectionId: string, tenantId: string) => {
  const section = await prisma.courseSection.findUnique({
    where: { id: sectionId },
    include: { course: { select: { tenant_id: true } } },
  });
  if (!section) throw new Error("Section not found");
  if (section.course.tenant_id !== tenantId) throw new Error("Access denied: you do not own this section");
  return section;
};

const verifyLessonOwnership = async (lessonId: string, tenantId: string) => {
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    include: { section: { include: { course: { select: { tenant_id: true } } } } },
  });
  if (!lesson) throw new Error("Lesson not found");
  if (lesson.section.course.tenant_id !== tenantId) throw new Error("Access denied: you do not own this lesson");
  return lesson;
};

// ─────────────────────────────────────────────
// Sections
// ─────────────────────────────────────────────

export const createSection = async (tenantId: string, courseId: string, data: CreateSectionInput) => {
  await verifyCourseOwnership(courseId, tenantId);

  return prisma.courseSection.create({
    data: {
      course_id: courseId,
      name: data.name,
      description: data.description || null,
      order: data.order,
    },
  });
};

export const updateSection = async (tenantId: string, sectionId: string, data: UpdateSectionInput) => {
  await verifySectionOwnership(sectionId, tenantId);

  return prisma.courseSection.update({
    where: { id: sectionId },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.order !== undefined && { order: data.order }),
    },
  });
};

export const deleteSection = async (tenantId: string, sectionId: string) => {
  await verifySectionOwnership(sectionId, tenantId);

  return prisma.courseSection.update({
    where: { id: sectionId },
    data: { is_active: false },
  });
};

// ─────────────────────────────────────────────
// Lessons
// ─────────────────────────────────────────────

export const createLesson = async (tenantId: string, sectionId: string, data: CreateLessonInput) => {
  const section = await verifySectionOwnership(sectionId, tenantId);

  return prisma.lesson.create({
    data: {
      section_id: sectionId,
      course_id: section.course_id,
      name: data.name,
      description: data.description || null,
      content: data.content || null,
      order: data.order,
      duration_minutes: data.duration_minutes || null,
    },
  });
};

export const updateLesson = async (tenantId: string, lessonId: string, data: UpdateLessonInput) => {
  await verifyLessonOwnership(lessonId, tenantId);

  return prisma.lesson.update({
    where: { id: lessonId },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.content !== undefined && { content: data.content }),
      ...(data.order !== undefined && { order: data.order }),
      ...(data.duration_minutes !== undefined && { duration_minutes: data.duration_minutes }),
    },
  });
};

export const deleteLesson = async (tenantId: string, lessonId: string) => {
  const lesson = await verifyLessonOwnership(lessonId, tenantId);

  // 1. Find all materials for this lesson to clean up S3
  const materials = await prisma.material.findMany({
    where: { lesson_id: lessonId, is_active: true }
  });

  for (const mat of materials) {
    await deleteFromS3(mat.url);
  }

  return prisma.lesson.update({
    where: { id: lessonId },
    data: { is_active: false },
  });
};

// ─────────────────────────────────────────────
// Materials
// ─────────────────────────────────────────────

export const createMaterial = async (tenantId: string, lessonId: string, data: CreateMaterialInput) => {
  await verifyLessonOwnership(lessonId, tenantId);

  return prisma.material.create({
    data: {
      lesson_id: lessonId,
      title: data.title,
      url: data.url!, // Non-null assertion as DB requires it and Zod validates URL format if present
      mimetype: data.mimetype || null,
      size: data.size || null,
    },
  });
};

export const deleteMaterial = async (tenantId: string, materialId: string) => {
  const material = await prisma.material.findUnique({
    where: { id: materialId },
    include: { lesson: { include: { section: { include: { course: { select: { tenant_id: true } } } } } } },
  });
  if (!material) throw new Error("Material not found");
  // @ts-ignore - Prisma relations are guaranteed existence here due to include/where but TS types are conservative
  if (material.lesson.section.course.tenant_id !== tenantId) {
    throw new Error("Access denied: you do not own this material");
  }

  // Perform S3 Cleanup
  await deleteFromS3(material.url);

  return prisma.material.update({
    where: { id: materialId },
    data: { is_active: false },
  });
};
