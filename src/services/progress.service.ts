import { prisma } from "../prisma.js";
import type { LessonStatusEnum } from "../generated/prisma/enums.js";

// ─────────────────────────────────────────────
// Self-Enrollment
// ─────────────────────────────────────────────

export const selfEnroll = async (staffId: string, courseId: string) => {
  // 1. Verify staff is assigned to this course
  const assignment = await prisma.courseStaffAssignment.findUnique({
    where: { course_id_staff_id: { course_id: courseId, staff_id: staffId } },
    include: { course: { select: { tenant_id: true, is_active: true, is_published: true } } },
  });

  if (!assignment) {
    throw new Error("You are not assigned to this course. Contact your administrator.");
  }

  if (!assignment.course.is_active || !assignment.course.is_published) {
    throw new Error("This course is not currently available.");
  }

  // 2. Check if already enrolled
  const existing = await prisma.staffCourseEnrollment.findUnique({
    where: { staff_id_course_id: { staff_id: staffId, course_id: courseId } },
  });

  if (existing) {
    throw new Error("You are already enrolled in this course.");
  }

  // 3. Create enrollment
  return prisma.staffCourseEnrollment.create({
    data: {
      staff_id: staffId,
      course_id: courseId,
      progress_percentage: 0,
      lessons_completed: 0,
      is_completed: false,
    },
  });
};

// ─────────────────────────────────────────────
// Lesson Progress
// ─────────────────────────────────────────────

export const updateLessonProgress = async (
  staffId: string,
  lessonId: string,
  status: "not_started" | "in_progress" | "completed"
) => {
  // Get the lesson to find the course_id
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    select: { course_id: true, section: { select: { course: { select: { id: true } } } } },
  });

  if (!lesson) throw new Error("Lesson not found");

  const courseId = lesson.course_id;

  // Verify enrollment
  const enrollment = await prisma.staffCourseEnrollment.findUnique({
    where: { staff_id_course_id: { staff_id: staffId, course_id: courseId } },
  });

  if (!enrollment) {
    throw new Error("You must enroll in this course before tracking progress.");
  }

  // Upsert lesson progress
  const progress = await prisma.lessonProgress.upsert({
    where: { staff_id_lesson_id: { staff_id: staffId, lesson_id: lessonId } },
    create: {
      staff_id: staffId,
      lesson_id: lessonId,
      course_id: courseId,
      status: status as LessonStatusEnum,
      last_accessed: new Date(),
      completed_at: status === "completed" ? new Date() : null,
    },
    update: {
      status: status as LessonStatusEnum,
      last_accessed: new Date(),
      completed_at: status === "completed" ? new Date() : null,
    },
  });

  // Recalculate course progress
  await recalculateCourseProgress(staffId, courseId);

  return progress;
};

// ─────────────────────────────────────────────
// Progress Recalculation
// ─────────────────────────────────────────────

export const recalculateCourseProgress = async (staffId: string, courseId: string) => {
  // Count total active lessons in course
  const totalLessons = await prisma.lesson.count({
    where: { course_id: courseId, is_active: true },
  });

  if (totalLessons === 0) return;

  // Count completed lessons
  const completedLessons = await prisma.lessonProgress.count({
    where: {
      staff_id: staffId,
      course_id: courseId,
      status: "completed",
      lesson: { is_active: true },
    },
  });

  const percentage = Math.round((completedLessons / totalLessons) * 100);
  const isCompleted = completedLessons === totalLessons;

  await prisma.staffCourseEnrollment.update({
    where: { staff_id_course_id: { staff_id: staffId, course_id: courseId } },
    data: {
      progress_percentage: percentage,
      lessons_completed: completedLessons,
      is_completed: isCompleted,
      completion_date: isCompleted ? new Date() : null,
    },
  });
};

// ─────────────────────────────────────────────
// Progress Queries
// ─────────────────────────────────────────────

export const getStaffProgress = async (staffId: string, courseId: string) => {
  const enrollment = await prisma.staffCourseEnrollment.findUnique({
    where: { staff_id_course_id: { staff_id: staffId, course_id: courseId } },
  });

  if (!enrollment) throw new Error("You are not enrolled in this course.");

  const lessonProgress = await prisma.lessonProgress.findMany({
    where: { staff_id: staffId, course_id: courseId },
    include: {
      lesson: {
        select: {
          id: true,
          name: true,
          order: true,
          section: { select: { id: true, name: true, order: true } },
        },
      },
    },
    orderBy: { lesson: { order: "asc" } },
  });

  // Count totals
  const totalLessons = await prisma.lesson.count({
    where: { course_id: courseId, is_active: true },
  });

  return {
    enrollment,
    total_lessons: totalLessons,
    lesson_progress: lessonProgress,
  };
};

export const getNextLesson = async (staffId: string, courseId: string) => {
  // Get all active lessons ordered
  const allLessons = await prisma.lesson.findMany({
    where: { course_id: courseId, is_active: true },
    orderBy: [{ section: { order: "asc" } }, { order: "asc" }],
    select: { id: true, name: true, order: true, section: { select: { name: true, order: true } } },
  });

  // Get completed lesson IDs
  const completedIds = await prisma.lessonProgress.findMany({
    where: { staff_id: staffId, course_id: courseId, status: "completed" },
    select: { lesson_id: true },
  });

  const completedSet = new Set(completedIds.map((p) => p.lesson_id));

  // Find first non-completed lesson
  const nextLesson = allLessons.find((l) => !completedSet.has(l.id));

  return nextLesson || null;
};

export const resetProgress = async (staffId: string, courseId: string) => {
  // Verify enrollment
  const enrollment = await prisma.staffCourseEnrollment.findUnique({
    where: { staff_id_course_id: { staff_id: staffId, course_id: courseId } },
  });

  if (!enrollment) throw new Error("You are not enrolled in this course.");

  // Delete all lesson progress
  await prisma.lessonProgress.deleteMany({
    where: { staff_id: staffId, course_id: courseId },
  });

  // Reset enrollment
  return prisma.staffCourseEnrollment.update({
    where: { staff_id_course_id: { staff_id: staffId, course_id: courseId } },
    data: {
      progress_percentage: 0,
      lessons_completed: 0,
      is_completed: false,
      completion_date: null,
    },
  });
};
