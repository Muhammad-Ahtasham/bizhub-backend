# BizHub Automotive — Car Appraisal System: Cursor AI Context Document

> **PURPOSE OF THIS FILE**
> This document is a strict architectural and business-logic reference for use by Cursor AI (or any LLM-assisted coding tool). Before generating any frontend component, backend route, database schema, or API contract related to the BizHub Appraisal System, the AI must fully internalize the rules defined here. Nothing in the codebase should contradict the business logic described below.

---

## Table of Contents

1. [High-Level Overview](#1-high-level-overview)
2. [User Roles](#2-user-roles)
   - 2.1 [Role: Staff](#21-role-staff)
   - 2.2 [Role: Buyer](#22-role-buyer)
   - 2.3 [Role: Admin](#23-role-admin)
   - 2.4 [Single-Buyer Constraint](#24-single-buyer-constraint--critical-architectural-rule)
3. [Step-by-Step Flow & Business Logic](#3-step-by-step-flow--business-logic)
   - 3.1 [Appraisal State Machine](#31-appraisal-state-machine)
   - 3.2 [Chronological Flow with Conditionals](#32-chronological-flow-with-conditionals)
4. [Required Data Points](#4-required-data-points)
   - 4.1 [Vehicle Details (Staff-Entered)](#41-vehicle-details-staff-entered)
   - 4.2 [Media Attachments](#42-media-attachments)
   - 4.3 [Pricing Data (Buyer/Admin Only)](#43-pricing-data-buyeradmin-only)
   - 4.4 [Audit & Metadata Fields](#44-audit--metadata-fields)
5. [Access Control Matrix](#5-access-control-matrix)
6. [Notification Rules](#6-notification-rules)
7. [PDF Generation Rules](#7-pdf-generation-rules)
8. [Critical Business Rules — Non-Negotiable Constraints](#8-critical-business-rules--non-negotiable-constraints)

---

## 1. High-Level Overview

BizHub Automotive is a dealership management platform. Its core differentiating feature is a **Car Appraisal System** that manages the end-to-end workflow for pricing trade-in vehicles.

**Core purpose:** Allow dealership staff (salespeople) to document trade-in vehicles and submit them to a centralized pricing authority (the Buyer), who reviews, optionally requests corrections, enters a price, and finalizes the appraisal.

**Architectural context:**
- The appraisal system is **not** a standalone module — it is integrated directly into the main BizHub dashboard.
- There is a **single Buyer** per company (not per branch or per staff member).
- All submitted appraisals from all staff converge to that one Buyer.
- The system enforces strict role-based access at every state transition.

---

## 2. User Roles

There are exactly **three roles** in the system: `STAFF`, `BUYER`, and `ADMIN`.

### 2.1 Role: `STAFF`

Staff are frontline dealership employees (e.g., salespeople) who initiate appraisals for trade-in vehicles brought in by customers.

**Permitted actions:**
- Fill out the vehicle appraisal form
- Upload vehicle photos
- Submit a completed appraisal
- Download PDFs of their **own** completed (finalized) appraisals
- Resubmit an appraisal after the Buyer requests edits

**Prohibited actions:**
- Edit an appraisal after it has been submitted (form is locked on submission)
- Enter or view the pricing/offer field
- View any appraisal created by another Staff member
- Finalize appraisals

### 2.2 Role: `BUYER`

The Buyer is the designated pricing authority — a single senior valuation expert for the entire company.

**Permitted actions:**
- View **all** submitted appraisals company-wide
- Enter the offer price for a vehicle
- Request edits from the originating Staff member
- Finalize appraisals (mark as complete with a price)
- Download PDFs for any appraisal

**Prohibited actions:**
- Create or manage user accounts
- Assign buyers to staff members
- Access other modules of the BizHub platform

### 2.3 Role: `ADMIN`

Admin is a superset of the Buyer role with full system access.

**Permitted actions (all Buyer permissions, plus):**
- Create `STAFF` and `BUYER` accounts
- Assign the Buyer to Staff members (one-time setup)
- Access all platform modules
- View all records system-wide

**Prohibited actions:** None — Admin has unrestricted access.

### 2.4 Single-Buyer Constraint — Critical Architectural Rule

> ⚠️ **This is a hard architectural constraint. The system must enforce it at the data model level.**

- The company has **exactly one** `BUYER` account.
- All `STAFF` members are assigned to this single Buyer by the Admin during initial setup.
- Staff members **cannot** select or change their assigned Buyer — the routing is automatic.
- There is no multi-buyer, multi-branch, or tiered-buyer configuration.

**Implementation implication:** The `appraisal` table does not need a `buyer_id` FK that varies per appraisal. The single Buyer is resolved at the company/tenant level.

---

## 3. Step-by-Step Flow & Business Logic

### 3.1 Appraisal State Machine

An appraisal progresses through the following states. Only valid transitions are permitted.

```
[DRAFT] ──submit──▶ [SUBMITTED] ──request_edits──▶ [EDIT_REQUESTED]
                         │                                  │
                         │                             resubmit
                         │                                  │
                         │                                  ▼
                         └──────────────────────────▶ [SUBMITTED]
                                                           │
                                                      finalize
                                                           │
                                                           ▼
                                                      [FINALIZED]
```

| State | Description | Who Can Transition Out |
|---|---|---|
| `DRAFT` | Staff has started but not yet submitted the form | `STAFF` |
| `SUBMITTED` | Staff has submitted; form is locked | `BUYER` / `ADMIN` |
| `EDIT_REQUESTED` | Buyer has sent edit request back to Staff; form is unlocked | `STAFF` |
| `FINALIZED` | Buyer has entered price and finalized; PDF is generated | None (terminal state) |

**Key state rules:**
- `STAFF` can only edit a form when its state is `DRAFT` or `EDIT_REQUESTED`.
- A form in `SUBMITTED` state is **read-only** for `STAFF`.
- Only `BUYER` or `ADMIN` can transition from `SUBMITTED` → `FINALIZED` or `SUBMITTED` → `EDIT_REQUESTED`.
- `FINALIZED` is a terminal state — no further transitions are permitted for any role.

### 3.2 Chronological Flow with Conditionals

#### Step 1 — Admin Setup (One-Time)
- **Actor:** `ADMIN`
- **Action:** Creates `STAFF` and `BUYER` user accounts; assigns all Staff to the single Buyer.
- **Business rule:** This must be completed before any appraisal can be submitted. Staff without a Buyer assignment cannot submit.
- **State change:** N/A (user management, not appraisal workflow)

---

#### Step 2 — Fill Appraisal Form
- **Actor:** `STAFF`
- **Action:** Staff enters all vehicle details into the appraisal form.
- **State:** `DRAFT`
- **Business rule:** The **price/offer field is not rendered or accessible** to Staff. It is hidden or disabled at the UI level and protected at the API level.

---

#### Step 3 — Upload Photos
- **Actor:** `STAFF`
- **Action:** Staff uploads vehicle photos.
- **State:** `DRAFT`
- **Business rule:** No minimum or maximum photo count is enforced. Zero photos is a valid submission.

---

#### Step 4 — Submit Appraisal
- **Actor:** `STAFF`
- **Action:** Staff submits the form.
- **State transition:** `DRAFT` → `SUBMITTED`
- **Business rules:**
  - On submission, the form is **immediately locked** for Staff.
  - The price field remains blank — Staff do not populate it.
  - Staff cannot edit any field after this point unless the Buyer sends an edit request (Step 7).

---

#### Step 5 — Buyer Receives Notification
- **Actor:** System (automated)
- **Trigger:** Appraisal transitions to `SUBMITTED`
- **Action:** An **in-app push notification** is sent to the Buyer and Admin dashboards.
- **Business rule:** ⚠️ **No email notification is sent.** This is deliberate. Do not implement email triggers for appraisal events.

---

#### Step 6 — Buyer Reviews Appraisal
- **Actor:** `BUYER` / `ADMIN`
- **Action:** Opens the appraisal in their dashboard; reviews all vehicle details and uploaded photos.
- **State:** `SUBMITTED` (unchanged)
- **Business rule:** Buyer can see all appraisals from all Staff. Staff cannot see this review action.

---

#### Step 7 — Request Edits (Conditional)
- **Condition:** Buyer needs additional information or corrections from Staff.
- **Actor:** `BUYER` / `ADMIN`
- **Action:** Sends an edit request to the originating Staff member.
- **State transition:** `SUBMITTED` → `EDIT_REQUESTED`
- **Business rules:**
  - The appraisal form is **unlocked** for the originating Staff member only.
  - Staff updates the form and resubmits.
  - **State transition on resubmit:** `EDIT_REQUESTED` → `SUBMITTED`
  - This loop (Steps 6 → 7 → 4 → 5) can repeat as many times as needed until the Buyer is satisfied.

> **If no edits are needed:** Skip directly from Step 6 to Step 8.

---

#### Step 8 — Enter Price and Finalize
- **Actor:** `BUYER` / `ADMIN`
- **Action:** Buyer enters the offer price and finalizes the appraisal.
- **State transition:** `SUBMITTED` → `FINALIZED`
- **Business rules:**
  - Only `BUYER` or `ADMIN` can write to the price field.
  - Finalization requires a non-null price value — an empty price should be rejected.
  - Once finalized, the appraisal record is **immutable** for all roles.

---

#### Step 9 — PDF Generated and Available for Download
- **Actor:** System (automated on finalization)
- **Trigger:** Appraisal transitions to `FINALIZED`
- **Action:** A PDF is generated and saved to the dashboard.
- **Business rules:**
  - PDF is only generated **after** the Buyer finalizes with a price. No PDF exists before this point.
  - `ADMIN` and `BUYER` can download any appraisal's PDF.
  - `STAFF` can only download PDFs for their **own** appraisals.

---

## 4. Required Data Points

### 4.1 Vehicle Details (Staff-Entered)

These fields are entered by Staff during Steps 2–3 and are locked on submission.

| Field | Type | Notes |
|---|---|---|
| `make` | `string` | Vehicle manufacturer (e.g., Toyota) |
| `model` | `string` | Vehicle model (e.g., Corolla) |
| `year` | `integer` | Model year |
| `colour` | `string` | Exterior colour |
| `vin` | `string` | Vehicle Identification Number |
| `engine_number` | `string` | Engine serial number |
| `odometer` | `integer` | Current odometer reading |
| `condition_notes` | `text` | Free-text condition description |

### 4.2 Media Attachments

| Field | Type | Notes |
|---|---|---|
| `photos` | `array<file>` | Vehicle photos; no min/max enforced |

### 4.3 Pricing Data (Buyer/Admin Only)

| Field | Type | Notes |
|---|---|---|
| `offer_price` | `decimal` | The Buyer's offer for the vehicle; required before finalization |

> ⚠️ **This field must be write-protected at the API level for `STAFF` role.** Do not rely solely on UI hiding.

### 4.4 Audit & Metadata Fields

These fields are system-managed and support the state machine and access control logic.

| Field | Type | Notes |
|---|---|---|
| `appraisal_id` | `uuid` | Primary key |
| `status` | `enum` | `DRAFT`, `SUBMITTED`, `EDIT_REQUESTED`, `FINALIZED` |
| `created_by` | `fk → user` | The Staff member who created the appraisal |
| `assigned_buyer_id` | `fk → user` | Resolved from company-level config; not Staff-selectable |
| `submitted_at` | `timestamp` | Timestamp of most recent submission |
| `finalized_at` | `timestamp` | Timestamp of finalization; null until `FINALIZED` |
| `pdf_url` | `string` | URL/path to generated PDF; null until `FINALIZED` |
| `edit_request_note` | `text` | Buyer's message to Staff when requesting edits; nullable |

---

## 5. Access Control Matrix

Use this matrix to implement backend authorization middleware and frontend conditional rendering.

| Action | STAFF (own) | STAFF (others) | BUYER | ADMIN |
|---|---|---|---|---|
| Create appraisal | ✅ | ❌ | ❌ | ✅ |
| View appraisal | ✅ | ❌ | ✅ | ✅ |
| Edit appraisal (DRAFT / EDIT_REQUESTED) | ✅ | ❌ | ❌ | ✅ |
| Submit appraisal | ✅ | ❌ | ❌ | ✅ |
| View price field | ❌ | ❌ | ✅ | ✅ |
| Enter / edit price | ❌ | ❌ | ✅ | ✅ |
| Request edits from Staff | ❌ | ❌ | ✅ | ✅ |
| Finalize appraisal | ❌ | ❌ | ✅ | ✅ |
| Download own PDF | ✅ | ❌ | ✅ | ✅ |
| Download any PDF | ❌ | ❌ | ✅ | ✅ |
| Create user accounts | ❌ | ❌ | ❌ | ✅ |
| Assign Buyer to Staff | ❌ | ❌ | ❌ | ✅ |

---

## 6. Notification Rules

| Event | Recipient | Channel |
|---|---|---|
| Appraisal submitted by Staff | `BUYER`, `ADMIN` | In-app push notification only |
| Appraisal resubmitted after edit request | `BUYER`, `ADMIN` | In-app push notification only |
| Edit requested by Buyer | Originating `STAFF` | In-app push notification only |

> ⚠️ **Email notifications are explicitly out of scope.** Do not implement email triggers for any appraisal lifecycle event. All notifications are in-app dashboard push notifications only.

---

## 7. PDF Generation Rules

- PDF generation is triggered **automatically** when an appraisal transitions to `FINALIZED`.
- The PDF must include: all vehicle details, all uploaded photos, and the offer price.
- The PDF is saved/linked to the appraisal record (`pdf_url` field).
- Before `FINALIZED`, `pdf_url` is null and no PDF download endpoint should return a result for that record.
- Access to the PDF download endpoint must enforce the access control matrix in Section 5.

---

## 8. Critical Business Rules — Non-Negotiable Constraints

These rules must be enforced at both the **API/backend level** and **UI/frontend level**. UI-only enforcement is insufficient.

1. **Form lock on submission:** Once a Staff member submits an appraisal (`SUBMITTED` state), the form fields are immutable to that Staff member. Only a Buyer-initiated edit request unlocks the form.

2. **Staff never enter pricing:** The `offer_price` field is exclusively writable by `BUYER` and `ADMIN`. Any API endpoint that accepts `offer_price` in the request body must validate that the caller has `BUYER` or `ADMIN` role and reject the request otherwise.

3. **Single Buyer routing is automatic:** Staff do not select a Buyer on submission. The system resolves the Buyer from the company/tenant configuration. There is no `buyer_id` input in the appraisal submission form.

4. **No email notifications:** All event notifications are in-app only. No SMTP/email service calls should be made for appraisal events.

5. **PDF only after finalization:** No PDF is generated or accessible before the `FINALIZED` state. Attempting to download a PDF for a non-finalized appraisal must return an appropriate error.

6. **Staff record isolation:** A `STAFF` user can only query, view, or download records where `created_by = current_user_id`. All list and detail endpoints must enforce this filter for the `STAFF` role.

7. **Finalized is terminal:** No API endpoint or UI action should allow transitioning an appraisal out of the `FINALIZED` state for any role, including `ADMIN`.

8. **Appraisal workflow is dashboard-integrated:** The appraisal system shares the main BizHub dashboard — it is not a separate app, subdomain, or isolated module. Navigation and routing should reflect this integration.

---

*Document version: 1.0 | Source: BizHub Appraisal Flow Guide v1.0 (31 March 2026) | Optimized for Cursor AI context ingestion.*
