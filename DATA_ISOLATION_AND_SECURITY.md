# Data Isolation & Security Architecture

This document outlines the strict data isolation protocols implemented in the BizHub platform to ensure that every subscriber (Tenant) has a secure, private workspace.

## 1. Tenant-Level Isolation
The core of our security model is the `tenant_id` field. Every major entity in the system is directly linked to a specific Tenant.

### Database Schema Enforcement
All models related to Training and the Document Centre include a mandatory `tenant_id` or a parent relationship that leads back to a `tenant_id`.

| Module | Primary Model | Isolation Key | Cascade Delete |
| :--- | :--- | :--- | :--- |
| **Training** | `Course` | `tenant_id` | Yes (on Tenant delete) |
| **Document Centre** | `Folder` | `tenant_id` | Yes (on Tenant delete) |
| **E-Signature** | `DocSign` | `tenant_id` | Yes (on Tenant delete) |

### Automatic Cleanup (Cascade Deletion)
We use Prisma's `onDelete: Cascade` referential action.
- When an administrator's account (Tenant) is deleted, the database automatically removes all associated:
    - Course Categories & Courses
    - Sections, Lessons, and Materials
    - Quizzes, Questions, and Attempts
    - Folders, Files, and Permissions
    - E-Sign documents and assignments
- This ensures that **no orphaned data** remains and that the deletion is strictly targeted to that specific subscriber.

## 2. API Level Security
Data isolation is enforced at the controller level using the `resolveTenantId` middleware helper.

### The Security Flow:
1. **Authentication**: The `authenticate` middleware verifies the JWT token and identifies the user (Tenant or Staff).
2. **Tenant Resolution**: The `resolveTenantId` helper determines which Tenant "owns" the session.
    - If the user is a **Tenant**, it returns their own ID.
    - If the user is **Staff**, it looks up their employer's `tenant_id`.
3. **Strict Filtering**: Every Prisma query (find, update, delete) includes a mandatory `where: { tenant_id: resolvedId }` clause.

> [!IMPORTANT]
> This prevents "ID Guessing" attacks. Even if an attacker knows the UUID of a folder belonging to another admin, the system will return `404 Not Found` because the `tenant_id` won't match the requester's session.

## 3. Module Separation
The Training and Document Centre modules are architecturally distinct:

- **Folder Sections vs. Course Sections**:
    - **Course Sections** (`CourseSection` model) are strictly part of the LMS hierarchy. They represent the "Chapters" of a training course.
    - **Folders** (`Folder` model) are part of the Document Centre. They represent a filesystem-like hierarchy for administrative documents.
    - **Independence**: These two systems do not share tables, logic, or storage paths. They are separate features.

## 4. Permission Gating for Staff
Staff members only see data that has been explicitly "shared" or "assigned" to them by their Admin.
- **Training**: Staff see only the courses they are enrolled in or assigned to.
- **Documents**: Staff see only the folders/files where a `FolderPermission` or `FilePermission` entry exists for their `staff_id`.

---
*Created on: 2026-04-02*
