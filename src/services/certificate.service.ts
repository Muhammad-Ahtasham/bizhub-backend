import { prisma } from "../prisma.js";

// ─────────────────────────────────────────────
// Manual Certificate Issuance
// ─────────────────────────────────────────────

export const issueCertificate = async (tenantId: string, staffId: string, courseId: string) => {
  // 1. Verify course belongs to tenant
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) throw new Error("Course not found");
  if (course.tenant_id !== tenantId) throw new Error("Access denied: you do not own this course");

  // 2. Verify course has certificates enabled
  if (!course.has_certificate) {
    throw new Error("Certificates are not enabled for this course. Update the course settings first.");
  }

  // 3. Verify staff belongs to this tenant
  const staff = await prisma.staff.findUnique({ where: { id: staffId } });
  if (!staff) throw new Error("Staff member not found");
  if (staff.tenant_id !== tenantId) throw new Error("This staff member does not belong to your organization");

  // 4. Verify course is completed
  const enrollment = await prisma.staffCourseEnrollment.findUnique({
    where: { staff_id_course_id: { staff_id: staffId, course_id: courseId } },
  });

  if (!enrollment) throw new Error("This staff member is not enrolled in this course");
  if (!enrollment.is_completed) {
    throw new Error(
      `This staff member has not completed this course yet (${enrollment.progress_percentage}% complete).`
    );
  }

  // 5. Check if certificate already exists
  const existing = await prisma.certificate.findUnique({
    where: { staff_id_course_id: { staff_id: staffId, course_id: courseId } },
  });

  if (existing) {
    throw new Error("A certificate has already been issued for this staff member and course.");
  }

  // 6. Create certificate
  return prisma.certificate.create({
    data: {
      staff_id: staffId,
      course_id: courseId,
    },
    include: {
      staff: { select: { id: true, full_name: true, email: true } },
      course: { select: { id: true, name: true } },
    },
  });
};

export const getCertificatesForCourse = async (tenantId: string, courseId: string) => {
  const course = await prisma.course.findUnique({ where: { id: courseId } });
  if (!course) throw new Error("Course not found");
  if (course.tenant_id !== tenantId) throw new Error("Access denied");

  return prisma.certificate.findMany({
    where: { course_id: courseId },
    include: {
      staff: { select: { id: true, full_name: true, email: true } },
      course: { select: { id: true, name: true } },
    },
    orderBy: { issued_at: "desc" },
  });
};

export const getCertificatesForStaff = async (staffId: string) => {
  return prisma.certificate.findMany({
    where: { staff_id: staffId },
    include: {
      course: { select: { id: true, name: true, description: true } },
    },
    orderBy: { issued_at: "desc" },
  });
};

export const getAllCertificates = async (tenantId: string) => {
  return prisma.certificate.findMany({
    where: { course: { tenant_id: tenantId } },
    include: {
      staff: { select: { id: true, full_name: true, email: true } },
      course: { select: { id: true, name: true } },
    },
    orderBy: { issued_at: "desc" },
  });
};
