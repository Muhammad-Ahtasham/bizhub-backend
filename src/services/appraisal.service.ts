import { prisma } from "../prisma.js";
import type { StaffCreateAppraisalInput, StaffEditAppraisalInput } from "../validation/schemas.js";

export const create = async (
  tenantId: string,
  creatorId: string,
  creatorRole: "staff" | "tenant",
  data: StaffCreateAppraisalInput
) => {
  const { vin, odometer, transmission, condition, condition_notes, service_history, keys, known_damage, ...rest } = data;
  return prisma.carAppraisal.create({
    data: {
      tenant_id: tenantId,
      created_by_staff_id: creatorRole === "staff" ? creatorId : null,
      created_by_tenant_id: creatorRole === "tenant" ? creatorId : null,
      status: "DRAFT",
      ...rest,
      vin: vin ?? null,
      odometer: odometer ?? null,
      transmission: transmission ?? null,
      condition: condition ?? null,
      condition_notes: condition_notes ?? null,
      service_history: service_history ?? null,
      keys: keys ?? null,
      known_damage: known_damage ?? null,
    },
    include: { createdByStaff: true, appraisal_photos: true },
  });
};

export const findMany = async (
  where: Record<string, unknown>,
  pagination: { limit: number; skip: number }
) => {
  return prisma.carAppraisal.findMany({
    where: where as any,
    include: {
      createdByStaff: { select: { id: true, full_name: true, email: true } },
      appraisal_photos: true,
    },
    orderBy: { created_at: "desc" },
    take: pagination.limit,
    skip: pagination.skip,
  });
};

export const findById = async (id: string) => {
  return prisma.carAppraisal.findUnique({
    where: { id },
    include: {
      tenant: { select: { id: true, name: true, designated_buyer_id: true } },
      createdByStaff: { select: { id: true, full_name: true, email: true } },
      createdByTenant: { select: { id: true, name: true } },
      appraisal_photos: true,
    },
  });
};

export const editVehicleFields = async (id: string, data: StaffEditAppraisalInput) => {
  const prismaData: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    prismaData[key] = value === undefined ? undefined : value;
  }
  return prisma.carAppraisal.update({
    where: { id },
    data: prismaData,
    include: { createdByStaff: true, appraisal_photos: true },
  });
};

export const submit = async (id: string) => {
  return prisma.carAppraisal.update({
    where: { id },
    data: {
      status: "SUBMITTED",
      submitted_at: new Date(),
      edit_request_note: null,
    },
    include: { createdByStaff: true, appraisal_photos: true },
  });
};

export const requestEdits = async (id: string, note: string) => {
  return prisma.carAppraisal.update({
    where: { id },
    data: {
      status: "EDIT_REQUESTED",
      edit_request_note: note,
    },
    include: { createdByStaff: true, appraisal_photos: true },
  });
};

export const finalize = async (id: string, offerPrice: number, pdfUrl: string | null) => {
  return prisma.carAppraisal.update({
    where: { id },
    data: {
      status: "FINALIZED",
      offer_price: offerPrice,
      finalized_at: new Date(),
      pdf_url: pdfUrl,
    },
    include: { createdByStaff: true, appraisal_photos: true },
  });
};

export const addPhotos = async (appraisalId: string, urls: string[]) => {
  return prisma.appraisalPhoto.createMany({
    data: urls.map((url) => ({ car_appraisal_id: appraisalId, url })),
  });
};

import { deleteS3Folder } from "../utils/s3.js";

export const deleteAppraisal = async (tenantId: string, appraisalId: string) => {
  await deleteS3Folder(`tenants/${tenantId}/appraisals/${appraisalId}/`);
  return prisma.carAppraisal.delete({
    where: { id: appraisalId, tenant_id: tenantId },
  });
};
