import { deleteS3Folder, sanitizeS3Name } from "../utils/s3.js";
import { prisma } from "../prisma.js";
import { sanitizeSearchQuery } from "../utils/validation.js";
import type {
  CreateCourseCategoryInput,
  UpdateCourseCategoryInput,
  CreateCourseInput,
  UpdateCourseInput,
} from "../validation/schemas.js";

// ─────────────────────────────────────────────
// Categories
// ─────────────────────────────────────────────

export const createCategory = async (tenantId: string, data: CreateCourseCategoryInput) => {
  return prisma.courseCategory.create({
    data: {
      tenant_id: tenantId,
      name: data.name,
    },
  });
};

export const getCategories = async (tenantId: string) => {
  return prisma.courseCategory.findMany({
    where: { tenant_id: tenantId, is_active: true },
    orderBy: { created_at: "asc" },
  });
};

export const updateCategory = async (tenantId: string, categoryId: string, data: UpdateCourseCategoryInput) => {
  const category = await prisma.courseCategory.findUnique({ where: { id: categoryId } });
  if (!category) throw new Error("Category not found");
  if (category.tenant_id !== tenantId) throw new Error("Access denied: you do not own this category");

  return prisma.courseCategory.update({
    where: { id: categoryId },
    data: { ...(data.name !== undefined && { name: data.name }) },
  });
};

export const deleteCategory = async (tenantId: string, categoryId: string) => {
  const category = await prisma.courseCategory.findUnique({ where: { id: categoryId } });
  if (!category) throw new Error("Category not found");
  if (category.tenant_id !== tenantId) throw new Error("Access denied: you do not own this category");

  return prisma.courseCategory.update({
    where: { id: categoryId },
    data: { is_active: false },
  });
};

// ─────────────────────────────────────────────
// Courses
// ─────────────────────────────────────────────

export const createCourse = async (tenantId: string, data: CreateCourseInput) => {
  // If category_id is provided, verify it belongs to this tenant
  if (data.category_id) {
    const category = await prisma.courseCategory.findUnique({ where: { id: data.category_id } });
    if (!category || category.tenant_id !== tenantId) {
      throw new Error("Category not found or does not belong to your organization");
    }
  }

  return prisma.course.create({
    data: {
      tenant_id: tenantId,
      name: data.name,
      description: data.description || null,
      category_id: data.category_id || null,
      has_certificate: data.has_certificate,
      is_published: data.is_published,
      image_url: data.image_url || null,
    },
    include: { category: true },
  });
};

export const getCoursesForTenant = async (
  tenantId: string,
  filters?: { search?: string; category_id?: string; is_published?: boolean }
) => {
  // Sanitize search query to prevent injection
  const sanitizedSearch = filters?.search ? sanitizeSearchQuery(filters.search) : undefined;

  return prisma.course.findMany({
    where: {
      tenant_id: tenantId,
      is_active: true,
      ...(filters?.is_published !== undefined && { is_published: filters.is_published }),
      ...(filters?.category_id && { category_id: filters.category_id }),
      ...(sanitizedSearch && {
        name: { contains: sanitizedSearch, mode: "insensitive" as const },
      }),
    },
    include: {
      category: true,
      sections: {
        where: { is_active: true },
        select: { id: true },
      },
      _count: {
        select: {
          enrollments: true,
          staff_assignments: true,
        },
      },
    },
    orderBy: { created_at: "desc" },
  });
};

export const getCoursesForStaff = async (staffId: string, tenantId: string) => {
  return prisma.course.findMany({
    where: {
      tenant_id: tenantId,
      is_active: true,
      is_published: true,
      staff_assignments: {
        some: { staff_id: staffId },
      },
    },
    include: {
      category: true,
      enrollments: {
        where: { staff_id: staffId },
        select: {
          progress_percentage: true,
          lessons_completed: true,
          is_completed: true,
          completion_date: true,
        },
      },
      _count: {
        select: {
          sections: { where: { is_active: true } },
        },
      },
    },
    orderBy: { created_at: "desc" },
  });
};

export const getCourseById = async (courseId: string, tenantId: string) => {
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    include: {
      category: true,
      sections: {
        where: { is_active: true },
        orderBy: { order: "asc" },
        include: {
          lessons: {
            where: { is_active: true },
            orderBy: { order: "asc" },
            include: {
              materials: { where: { is_active: true } },
            },
          },
        },
      },
      staff_assignments: {
        include: {
          staff: {
            select: { id: true, full_name: true, email: true },
          },
        },
      },
      quizzes: {
        where: { is_active: true },
        select: { id: true, title: true, passing_percentage: true },
      },
      _count: {
        select: { enrollments: true, certificates: true },
      },
    },
  });

  if (!course) throw new Error("Course not found");
  if (course.tenant_id !== tenantId) throw new Error("Access denied: you do not own this course");

  return course;
};

export const updateCourse = async (tenantId: string, courseId: string, data: UpdateCourseInput) => {
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) throw new Error("Course not found");
  if (course.tenant_id !== tenantId) throw new Error("Access denied: you do not own this course");

  // If updating category, verify ownership
  if (data.category_id) {
    const category = await prisma.courseCategory.findUnique({ where: { id: data.category_id } });
    if (!category || category.tenant_id !== tenantId) {
      throw new Error("Category not found or does not belong to your organization");
    }
  }

  return prisma.course.update({
    where: { id: courseId },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.category_id !== undefined && { category_id: data.category_id }),
      ...(data.has_certificate !== undefined && { has_certificate: data.has_certificate }),
      ...(data.is_published !== undefined && { is_published: data.is_published }),
      ...(data.image_url !== undefined && { image_url: data.image_url }),
    },
    include: { category: true },
  });
};

export const deleteCourse = async (tenantId: string, courseId: string) => {
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) throw new Error("Course not found");
  if (course.tenant_id !== tenantId) throw new Error("Access denied: you do not own this course");

  // Perform S3 Cleanup for the entire course folder
  const folderPath = `tenants/${tenantId}/courses/${sanitizeS3Name(course.name)}/`;
  await deleteS3Folder(folderPath);

  return prisma.course.update({
    where: { id: courseId },
    data: { is_active: false, is_published: false },
  });
};

export const assignStaffToCourse = async (tenantId: string, courseId: string, staffIds: string[]) => {
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) throw new Error("Course not found");
  if (course.tenant_id !== tenantId) throw new Error("Access denied: you do not own this course");

  // Verify all staff belong to this tenant
  const staffMembers = await prisma.staff.findMany({
    where: { id: { in: staffIds }, tenant_id: tenantId },
    select: { id: true },
  });

  if (staffMembers.length !== staffIds.length) {
    const foundIds = staffMembers.map((s) => s.id);
    const invalidIds = staffIds.filter((id) => !foundIds.includes(id));
    throw new Error(`The following staff IDs do not belong to your organization: ${invalidIds.join(", ")}`);
  }

  // Remove existing assignments and create new ones
  await prisma.courseStaffAssignment.deleteMany({ where: { course_id: courseId } });

  const assignments = await prisma.courseStaffAssignment.createMany({
    data: staffIds.map((staffId) => ({
      course_id: courseId,
      staff_id: staffId,
    })),
  });

  return { assigned_count: assignments.count, staff_ids: staffIds };
};
