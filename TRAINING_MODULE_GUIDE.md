# 🎓 Training & LMS Module — Master Documentation

This document provides a complete technical and functional walkthrough of the **Training & Course Dashboard** module migrated to the BizHub platform.

---

## 🏗️ 1. Module Architecture

The module follows a strictly hierarchical data structure to ensure content consistency:

**Categories** → **Courses** → **Sections** → **Lessons** → **Materials**

- **Course**: The top-level training entity. Can have a certificate and a linked quiz.
- **Section**: Groups of related lessons (e.g., "Module 1", "Module 2").
- **Lesson**: The actual teaching content (text-based).
- **Material**: Supplementary files linked to a lesson (PDFs, Videos via URL).
- **Quiz**: The assessment layer. Supports questions and multiple-choice options with automated scoring.

---

## 🔒 2. Security & Multi-Tenancy

The module implements **"Defense in Depth"** security with three layers of protection:

### A. Feature Gating
Only staff members who have the `TRAINING` feature enabled in their `accessible_features` list can access *any* endpoint in this module. **Tenants (Admins)** always have full access.

### B. Role-Based Access Control (RBAC)
- **Tenant (Admin)**: Full CRUD (Create, Read, Update, Delete) rights to all content, and the ability to issue certificates and view global analytics.
- **Staff**: Read-only access to assigned courses. Ability to self-enroll, track progress, and take quizzes.

### C. Tenant Isolation (Owner-Only)
Every single database query is scoped to the `tenant_id`. It is impossible for one company (Tenant A) to see or edit the courses belonging to another company (Tenant B).

---

## 🚀 3. Complete Step-by-Step Walkthrough

Use `http://localhost:3000/api/training` as the base URL. All `POST` and `PUT` requests require `Content-Type: application/json`.

### Phase 1: Content Creation (Admin Only)

| Order | Action | Method | Endpoint (Suffix) | Example Payload | Description |
|---|---|---|---|---|---|
| 1 | **Create Category** | `POST` | `/categories` | `{"name": "Safety"}` | Groups related courses. |
| 2 | **Create Course** | `POST` | `/courses` | `{"category_id": "...", "name": "Workplace Safety", "has_certificate": true}` | The main training unit. |
| 3 | **Create Section** | `POST` | `/courses/:id/sections` | `{"name": "Module 1", "order": 0}` | Divide course into parts. |
| 4 | **Create Lesson** | `POST` | `/sections/:id/lessons` | `{"name": "Intro", "content": "Welcome...", "order": 0}` | The actual teaching content. |
| 5 | **Add Material** | `POST` | `/lessons/:id/materials` | `{"title": "Manual", "url": "http...", "mimetype": "application/pdf"}` | Extra PDF/Video links. |

### Phase 2: Assignment & Enrollment

| Order | Action | Method | Endpoint | Example Payload | Description |
|---|---|---|---|---|---|
| 6 | **Assign Staff** | `POST` | `/courses/:id/assign` | `{"staff_ids": ["uuid-1", "uuid-2"]}` | Admin grants access to staff. |
| 7 | **Self-Enroll** | `POST` | `/courses/:id/enroll` | `{}` | **(Staff)** must enroll to start. |

### Phase 3: Learning & Progress (Staff Member)

| Order | Action | Method | Endpoint | Example Payload | Description |
|---|---|---|---|---|---|
| 8 | **Track Progress** | `PUT` | `/lessons/:id/progress` | `{"status": "completed"}` | Marks a lesson as finished. |
| 9 | **Check Status** | `GET` | `/courses/:id/progress` | `N/A` | Returns current % completion. |
| 10 | **Next Lesson** | `GET` | `/courses/:id/next-lesson` | `N/A` | Tells staff what to study next. |

### Phase 4: Assessment (Quiz Flow)

| Order | Action | Method | Endpoint | Example Payload | Description |
|---|---|---|---|---|---|
| 11 | **Create Quiz** | `POST` | `/courses/:id/quiz` | `{"title": "Final Test", "passing_percentage": 75}` | Admin creates the test. |
| 12 | **Add Question** | `POST` | `/quizzes/:id/questions` | `[{"question_text": "Is fire hot?", "options": [...]}]` | Add multiple choice questions. |
| 13 | **Start Quiz** | `POST` | `/quizzes/:id/attempt` | `{}` | **(Staff)** Begins a session. |
| 14 | **Submit Answer**| `POST` | `/attempts/:id/answer` | `{"question_id": "...", "option_id": "..."}` | Submit one answer at a time. |
| 15 | **Finish Quiz** | `POST` | `/attempts/:id/finish` | `{}` | Auto-calculates final score. |

### Phase 5: Result & Certification

| Order | Action | Method | Endpoint | Example Payload | Description |
|---|---|---|---|---|---|
| 16 | **View Result** | `GET` | `/attempts/:id/result` | `N/A` | See pass/fail and score details. |
| 17 | **Issue Cert** | `POST` | `/certificates` | `{"staff_id": "...", "course_id": "..."}` | **(Admin)** Issues if 100% done. |
| 18 | **My Certs** | `GET` | `/my-certificates` | `N/A` | **(Staff)** View all earned certs. |

---

## 📊 4. Admin Dashboard Analytics

| Target | Method | Endpoint | Description |
|---|---|---|---|
| **Global Stats** | `GET` | `/dashboard/stats` | Overall training health (Total courses, average completion). |
| **Staff List** | `GET` | `/dashboard/staff-progress` | See progress for every staff member across all courses. |
| **Course Stats** | `GET` | `/dashboard/courses/:id/statistics` | How many people passed/failed a specific exam. |

---

## 🛠️ 5. Technical Troubleshooting Guide

### Soft Deletes
The system uses **Soft Deleting** for categories and courses. When you "Delete" a category, we set `is_active = false`. This preserves your historical data while hiding the category from current users.

### Progress Calculation Logic
Progress is calculated by counting the number of lessons marked as `completed` vs. the **Total Active Lessons** in that course. If you skip a duplicate or empty lesson, you will not reach 100%.

### Port Conflicts
If you encounter `EADDRINUSE: address already in use :::3000`, run this command to clear zombie processes:
```bash
kill -9 $(lsof -ti :3000)
```
Then restart your server with `npm run dev`.

---

## 📋 6. Complete Endpoint Reference Table

| # | Method | URL | Auth | Description |
|---|---|---|---|---|
| 1 | `POST` | `/api/training/categories` | Tenant | Create category |
| 2 | `GET` | `/api/training/categories` | Any | List categories |
| 3 | `PUT` | `/api/training/categories/:id` | Tenant | Update category |
| 4 | `DELETE` | `/api/training/categories/:id` | Tenant | Delete category |
| 5 | `POST` | `/api/training/courses` | Tenant | Create course |
| 6 | `GET` | `/api/training/courses` | Any | List courses |
| 7 | `GET` | `/api/training/courses/:id` | Any | Course detail |
| 8 | `PUT` | `/api/training/courses/:id` | Tenant | Update course |
| 9 | `DELETE` | `/api/training/courses/:id` | Tenant | Delete course |
| 10 | `POST` | `/api/training/courses/:id/assign` | Tenant | Assign staff |
| 11 | `POST` | `/api/training/courses/:id/enroll` | Staff | Self-enroll |
| 12 | `POST` | `/api/training/courses/:id/sections` | Tenant | Create section |
| 13 | `PUT` | `/api/training/sections/:id` | Tenant | Update section |
| 14 | `DELETE` | `/api/training/sections/:id` | Tenant | Delete section |
| 15 | `POST` | `/api/training/sections/:id/lessons` | Tenant | Create lesson |
| 16 | `PUT` | `/api/training/lessons/:id` | Tenant | Update lesson |
| 17 | `DELETE` | `/api/training/lessons/:id` | Tenant | Delete lesson |
| 18 | `POST` | `/api/training/lessons/:id/materials` | Tenant | Add material |
| 19 | `DELETE` | `/api/training/materials/:id` | Tenant | Delete material |
| 20 | `GET` | `/api/training/courses/:id/progress` | Any | Get progress |
| 21 | `GET` | `/api/training/courses/:id/next-lesson` | Staff | Next lesson |
| 22 | `PUT` | `/api/training/lessons/:id/progress` | Staff | Update progress |
| 23 | `POST` | `/api/training/courses/:id/reset` | Any | Reset progress |
| 24 | `POST` | `/api/training/courses/:id/quiz` | Tenant | Create quiz |
| 25 | `PUT` | `/api/training/quizzes/:id` | Tenant | Update quiz |
| 26 | `POST` | `/api/training/quizzes/:id/questions` | Tenant | Add questions |
| 27 | `PUT` | `/api/training/questions/:id` | Tenant | Update question |
| 28 | `DELETE` | `/api/training/questions/:id` | Tenant | Delete question |
| 29 | `GET` | `/api/training/quizzes/:id/questions` | Any | Get questions |
| 30 | `POST` | `/api/training/quizzes/:id/attempt` | Staff | Start attempt |
| 31 | `POST` | `/api/training/attempts/:id/answer` | Staff | Submit answer |
| 32 | `POST` | `/api/training/attempts/:id/finish` | Staff | Finish quiz |
| 33 | `GET` | `/api/training/attempts/:id/result` | Staff | View result |
| 34 | `POST` | `/api/training/certificates` | Tenant | Issue certificate |
| 35 | `GET` | `/api/training/certificates` | Tenant | List certificates |
| 36 | `GET` | `/api/training/my-certificates` | Staff | My certificates |
| 37 | `GET` | `/api/training/dashboard/stats` | Tenant | Dashboard stats |
| 38 | `GET` | `/api/training/dashboard/staff-progress` | Tenant | Staff progress |
| 39 | `GET` | `/api/training/dashboard/courses/:id/statistics` | Tenant | Course stats |

---

**Last Updated**: April 2026  
**Module Developer**: Antigravity AI
