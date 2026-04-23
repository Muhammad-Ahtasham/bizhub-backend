# BizHub Platform - Business Overview & User Manual

Welcome to **BizHub**, your all-in-one digital command center for business management, staff training, and secure document sharing. This guide explains how the platform works and the value it brings to your organization.

---

## 1. Getting Started: The Admin Onboarding
BizHub is a **Multi-Tenant** platform. This means each business (called a **Tenant**) operates in its own private, secure "digital office" that no other company can access.

1.  **Company Registration**: An Admin registers their business and chooses their industry sector (e.g., Automotive).
2.  **Subscription**: Once registered, the Admin manages their subscription to keep the business active.
3.  **Customization**: The Admin sets up the company profile, which will appear on all shared documents and emails.

## 2. Staff Management & Permissions
Your team members (Staff) are the heart of your operation. Admins have full control over who can do what:

-   **Add Staff**: Admins can invite staff members via email.
-   **Granular Access**: You decide if a staff member can only view documents, manage car appraisals, or create training courses.
-   **Profile Pictures**: Each staff member has a professional profile, which helps with accountability and team recognition.

## 3. Training Module (LMS)
BizHub helps you keep your team's skills sharp with a built-in Learning Management System:

1.  **Course Creation**: Admins can design training courses divided into **Chapters (Sections)** and **Lessons**.
2.  **Rich Content**: Lessons can include text, videos, and PDF manuals stored securely in the cloud.
3.  **Staff Enrollment**: Admins assign specific courses to specific staff members.
4.  **Progress Tracking**: Staff can see their progress, and Admins can verify who has completed their required training.
5.  **Certification**: Successful completion can trigger a digital certificate for the employee.

## 4. Digital Car Appraisals
For automotive businesses, BizHub provides a professional vehicle inspection workflow:

-   **Mobile-Friendly Inspections**: Staff can walk around a car and record its make, model, VIN, and condition.
-   **Photo Evidence**: Take and upload high-resolution photos of the vehicle (stored in a private S3 bucket).
-   **Valuation**: Admins or Managers can review the inspection and set a professional valuation price.
-   **PDF Reports**: Generate a clean, branded PDF of the appraisal to share with customers or buyers.

## 5. Document Centre: The Secure Cloud Hub
The Document Centre is the central "File Cabinet" for your business. It replaces messy email threads and insecure file shares.

### 📁 Organization
-   **Folder Structure**: Create a familiar nested folder system (e.g., *Invoices > 2024 > March*).
-   **Recursive Upload**: If you have a folder on your computer with hundreds of files, you can upload it **all at once**. BizHub will recreate that exact folder structure in the cloud for you.

### 🔒 Internal Sharing
-   Share specific folders or individual files with specific staff members.
-   If a file is sensitive (like *Payroll*), you can restrict it so only the owner and the Admin can see it.

### 📧 External Sharing (Guest Links)
This is BizHub's most powerful sharing feature:
-   **Safe Guest Links**: Want to share a contract with a client? Enter their email, and BizHub sends them a **Secure, Private Link**.
-   **No Login Required for Guests**: Your clients don't need a BizHub account. They just click the button in their email and can view the file instantly in their browser.
-   **Auto-Expiry**: You can manage these links and revoke access at any time.

## 6. Data Isolation & Security
BizHub is built with an "Enterprise-First" security mindset:

-   **Cloud-First Storage**: All your images, videos, and documents are stored in a professional **AWS S3 Bucket**.
-   **Atomic Cleanup**: When you delete a staff member, a course, or an appraisal, BizHub **immediately purges** those files from the cloud. We don't leave your data lying around.
-   **Tenant Firewalls**: Your data is indexed by your unique Tenant ID. Even if an employee from "Company A" tries to guess a URL for "Company B," they will be blocked by our security layers.

---

## 7. COMPLETE API TECHNICAL REFERENCE

### 🔑 Identity & Authentication
*   `POST /api/auth/login` — Universal login for Admins, Staff, and Buyers.
*   `POST /api/tenants` — Public signup for new businesses (Admins).
*   `POST /api/buyers/signup` — Public signup for vehicle buyers via invite token.
*   `GET /api/invitations/validate/:token` — Validate "Magic Link" tokens from emails.

### 🏢 Tenant & Staff Administration
*   `GET /api/tenants/me` — View currently logged-in business profile.
*   `DELETE /api/tenants/me` — Permanently delete your business and all S3 data.
*   `PATCH /api/tenants/:id/subscription` — Manage business subscription status.
*   `POST /api/tenants/:id/pay` — Process subscription payments.
*   **Staffing**:
    *   `POST /api/tenants/staff` — Create a new staff member (with profile photo upload).
    *   `GET /api/tenants/staff` — List all staff members for the business.
    *   `DELETE /api/tenants/staff/:id` — Remote a staff member and their S3 profile photo.
    *   `POST /api/tenants/invites` — Send an invitation email to a prospective buyer or staff.

### 📁 Document Centre (Cloud Storage)
*   **Management**:
    *   `POST /api/documents/folders` — Create a directory.
    *   `GET /api/documents/folders` — List top-level folders.
    *   `GET /api/documents/folders/:id` — View folder contents (files & subfolders).
    *   `PATCH /api/documents/folders/:id` — Update folder name.
    *   `DELETE /api/documents/folders/:id` — Recursive delete of folder and S3 assets.
    *   `POST /api/documents/folders/:id/files` — Upload a single file to S3.
    *   `POST /api/documents/folders/:id/upload-folder` — **Recursive Mirror**: Upload full folders from your computer.
    *   `GET /api/documents/folders/:id/download` — Download full folder as a **ZIP**.
*   **Sharing**:
    *   `POST /api/documents/share/internal/:type/:id` — Grant access to specific staff.
    *   `POST /api/documents/share/external/:type/:id` — Create a secure guest link.
    *   `GET /api/documents/share/external/:type/:id` — **Review active shares**: See who has a link.
    *   `DELETE /api/documents/share/external/:shareId` — **Stop Sharing**: Instantly revoke access.
*   **Public Access**:
    *   `GET /api/documents/external/:token` — **Guest Entry**: View shared files without login.

### 📚 Training & Learning Management (LMS)
*   **Category Management**:
    *   `POST /api/training/categories` — **Create_Category** (Postman).
    *   `GET /api/training/categories` — **All_Categories** (Postman).
    *   `PUT /api/training/categories/:id` — **Update Category**.
    *   `DELETE /api/training/categories/:id` — **Delete Category**.
*   **Course Management (Admin)**:
    *   `POST /api/training/courses` — **Create_Course** (Thumbnail upload).
    *   `GET /api/training/courses` — List all courses (Admin sees all / Staff sees assigned).
    *   `GET /api/training/courses/:id` — **Full_Course_Details**.
    *   `PUT /api/training/courses/:id` — **Update Course**.
    *   `DELETE /api/training/courses/:id` — **Delete Course**.
    *   `POST /api/training/courses/:id/assign` — **Assign_Staff_to_Course**.
*   **Curriculum Structure**:
    *   `POST /api/training/courses/:id/sections` — **Create_Section**.
    *   `PUT /api/training/sections/:id` — **Update Section**.
    *   `DELETE /api/training/sections/:id` — **Delete Section**.
    *   `POST /api/training/sections/:id/lessons` — **Create_Lesson**.
    *   `PUT /api/training/lessons/:id` — **Update Lesson**.
    *   `DELETE /api/training/lessons/:id` — **Delete Lesson**.
    *   `POST /api/training/lessons/:id/materials` — **Add_Materials_to_Section**.
*   **Staff Engagement**:
    *   `POST /api/training/courses/:id/enroll` — **enroll to course** (Postman).
    *   `GET /api/training/courses/:id/progress` — **Course_Progress**.
    *   `GET /api/training/courses/:id/next-lesson` — **Staff — Get Next Lesson**.
    *   `PUT /api/training/lessons/:id/progress` — **Course_Complete** (Mark progress).
    *   `POST /api/training/courses/:id/reset` — **Reset Staff Progress** (Admin).
*   **Quizzes (Admin & Staff)**:
    *   `POST /api/training/courses/:id/quiz` — **Create Quiz**.
    *   `PUT /api/training/quizzes/:id` — **Update Quiz**.
    *   `POST /api/training/quizzes/:id/questions` — **Add Questions To Quiz**.
    *   `PUT /api/training/questions/:id` — **Update Question**.
    *   `DELETE /api/training/questions/:id` — **Delete Question**.
    *   `GET /api/training/quizzes/:id/questions` — **Get Quiz Questions By Staff**.
    *   `POST /api/training/quizzes/:id/attempt` — **Start Quiz By Staff**.
    *   `POST /api/training/attempts/:id/answer` — **Submit Answers**.
    *   `POST /api/training/attempts/:id/finish` — **Finish Quiz**.
    *   `GET /api/training/attempts/:id/result` — **View Result**.
*   **Certificates**:
    *   `POST /api/training/certificates` — **Admin — Issue Certificate**.
    *   `GET /api/training/certificates` — **Admin — List All Certificates**.
    *   `GET /api/training/my-certificates` — **Staff — View My Certificates**.
*   **Insights (Admin Dashboard)**:
    *   `GET /api/training/dashboard/stats` — **Admin — Training Dashboard Stats**.
    *   `GET /api/training/dashboard/staff-progress` — **Admin — Staff Progress List**.
    *   `GET /api/training/dashboard/courses/:id/statistics` — **Admin — Course Statistics**.

### 🚗 Car Appraisals & Commercial Workflow
*   **Inspections (Staff/Admin)**:
    *   `POST /api/appraisals` — Create a vehicle inspection record.
    *   `GET /api/appraisals` — Search all company appraisals.
    *   `GET /api/appraisals/:id` — View specific appraisal details.
    *   `POST /api/appraisals/:id/photos` — Bulk upload vehicle photos to S3.
    *   `PATCH /api/appraisals/:id` — Finalize valuation and status.
    *   `DELETE /api/appraisals/:id` — Purge appraisal and photos.
*   **Bidding (Buyers)**:
    *   `GET /api/buyers/appraisals` — Securely browse available appraised cars.
    *   `POST /api/buyers/appraisals/:id/offers` — Submit a bid for a car.
    *   `POST /api/buyers/offers/:id/revisions` — Negotiate the offer price.
*   **Final Sales**:
    *   `PATCH /api/offers/:id/status` — **Admin**: Accept or decline a buyer's bid.
    *   `POST /api/buyers/offers/:id/purchase` — **Buyer**: Complete the purchase of the vehicle.

---

**BizHub is designed to grow with your business. Whether you are managing 5 staff members or 5,000, our platform keeps your data organized, your team trained, and your documents secure.**
