import { prisma } from "../prisma.js";

// ─────────────────────────────────────────────
// Training Dashboard Stats
// ─────────────────────────────────────────────

export const getTrainingStats = async (tenantId: string) => {
  const [totalCourses, publishedCourses, totalEnrollments, completedEnrollments, totalCertificates, totalStaff] =
    await Promise.all([
      prisma.course.count({ where: { tenant_id: tenantId, is_active: true } }),
      prisma.course.count({ where: { tenant_id: tenantId, is_active: true, is_published: true } }),
      prisma.staffCourseEnrollment.count({
        where: { course: { tenant_id: tenantId } },
      }),
      prisma.staffCourseEnrollment.count({
        where: { course: { tenant_id: tenantId }, is_completed: true },
      }),
      prisma.certificate.count({ where: { course: { tenant_id: tenantId } } }),
      prisma.staff.count({ where: { tenant_id: tenantId, is_active: true } }),
    ]);

  // Average completion rate
  const enrollments = await prisma.staffCourseEnrollment.findMany({
    where: { course: { tenant_id: tenantId } },
    select: { progress_percentage: true },
  });

  const avgCompletion =
    enrollments.length > 0
      ? Math.round(enrollments.reduce((sum, e) => sum + e.progress_percentage, 0) / enrollments.length)
      : 0;

  return {
    total_courses: totalCourses,
    published_courses: publishedCourses,
    total_staff: totalStaff,
    total_enrollments: totalEnrollments,
    completed_enrollments: completedEnrollments,
    total_certificates: totalCertificates,
    average_completion_rate: avgCompletion,
  };
};

// ─────────────────────────────────────────────
// Per-Staff Progress List
// ─────────────────────────────────────────────

export const getStaffProgressList = async (tenantId: string) => {
  const staff = await prisma.staff.findMany({
    where: { tenant_id: tenantId, is_active: true },
    select: {
      id: true,
      full_name: true,
      email: true,
      enrollments: {
        select: {
          course: { select: { id: true, name: true } },
          progress_percentage: true,
          is_completed: true,
          lessons_completed: true,
        },
      },
      certificates: {
        select: { course: { select: { id: true, name: true } }, issued_at: true },
      },
      course_assignments: {
        select: { course: { select: { id: true, name: true } } },
      },
    },
  });

  return staff.map((s) => ({
    id: s.id,
    full_name: s.full_name,
    email: s.email,
    courses_assigned: s.course_assignments.length,
    courses_enrolled: s.enrollments.length,
    courses_completed: s.enrollments.filter((e) => e.is_completed).length,
    certificates_earned: s.certificates.length,
    enrollments: s.enrollments,
  }));
};

// ─────────────────────────────────────────────
// Per-Course Statistics
// ─────────────────────────────────────────────

export const getCourseStatistics = async (tenantId: string, courseId: string) => {
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) throw new Error("Course not found");
  if (course.tenant_id !== tenantId) throw new Error("Access denied");

  const [totalAssigned, totalEnrolled, enrollments, totalCertificates, totalLessons] = await Promise.all([
    prisma.courseStaffAssignment.count({ where: { course_id: courseId } }),
    prisma.staffCourseEnrollment.count({ where: { course_id: courseId } }),
    prisma.staffCourseEnrollment.findMany({
      where: { course_id: courseId },
      include: {
        staff: { select: { id: true, full_name: true, email: true } },
      },
    }),
    prisma.certificate.count({ where: { course_id: courseId } }),
    prisma.lesson.count({ where: { course_id: courseId, is_active: true } }),
  ]);

  const completedCount = enrollments.filter((e) => e.is_completed).length;
  const avgProgress =
    enrollments.length > 0
      ? Math.round(enrollments.reduce((sum, e) => sum + e.progress_percentage, 0) / enrollments.length)
      : 0;

  return {
    course_name: course.name,
    total_lessons: totalLessons,
    staff_assigned: totalAssigned,
    staff_enrolled: totalEnrolled,
    staff_completed: completedCount,
    staff_not_started: totalAssigned - totalEnrolled,
    certificates_issued: totalCertificates,
    average_progress: avgProgress,
    completion_rate: totalEnrolled > 0 ? Math.round((completedCount / totalEnrolled) * 100) : 0,
    enrollments: enrollments.map((e) => ({
      staff: e.staff,
      progress_percentage: e.progress_percentage,
      lessons_completed: e.lessons_completed,
      is_completed: e.is_completed,
      completion_date: e.completion_date,
    })),
  };
};
