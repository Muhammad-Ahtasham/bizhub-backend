# BizHub - Comprehensive Documentation

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Tech Stack](#2-tech-stack)
3. [Architecture](#3-architecture)
4. [Directory Structure](#4-directory-structure)
5. [Database Schema](#5-database-schema)
6. [Authentication & Authorization](#6-authentication--authorization)
7. [API Reference](#7-api-reference)
8. [Validation Schemas](#8-validation-schemas)
9. [Business Logic & Rules](#9-business-logic--rules)
10. [Services](#10-services)
11. [Controllers](#11-controllers)
12. [Middleware](#12-middleware)
13. [Utilities](#13-utilities)
14. [Configuration](#14-configuration)
15. [Setup & Installation](#15-setup--installation)
16. [Development Workflow](#16-development-workflow)
17. [Security Considerations](#17-security-considerations)
18. [Known Limitations](#18-known-limitations)

---

## 1. Project Overview

**BizHub** is a multi-tenant B2B/B2C car appraisal and bidding platform. It enables:

- **Sectors**: Business categories that group tenants and buyers
- **Tenants**: Company administrators who manage appraisals, staff, and buyer invitations
- **Staff**: Tenant employees with configurable feature access who can create appraisals and manage buyers
- **Buyers**: End-users who receive invitations, view appraisals, place offers, and complete purchases

### Core Workflows

1. **Sector Creation**: Platform administrators create sectors with base pricing
2. **Tenant Registration**: Companies register under a sector with admin credentials
3. **Staff Management**: Tenants add staff with specific feature permissions
4. **Buyer Invitation**: Tenants/staff invite buyers via secure email tokens
5. **Appraisal Creation**: Tenants/staff create car appraisals with vehicle details and photos
6. **Bidding Process**: Buyers and tenants place offers on appraisals
7. **Offer Revision**: Offers can be revised with price changes and notes
8. **Purchase Completion**: Accepted offers lead to finalized purchases with delivery details
9. **Notifications**: System tracks notifications for tenants, buyers, and staff

---

## 2. Tech Stack

| Category | Technology | Version | Purpose |
|----------|------------|---------|---------|
| **Runtime** | Node.js | >=18 | JavaScript runtime |
| **Language** | TypeScript | ^6.0.2 | Type-safe development |
| **Framework** | Express.js | ^4.21.0 | HTTP server and routing |
| **Database** | PostgreSQL | - | Relational database |
| **ORM** | Prisma | ^7.6.0 | Type-safe database client |
| **DB Adapter** | @prisma/adapter-pg | ^7.6.0 | PostgreSQL adapter for Prisma |
| **Auth** | jsonwebtoken | ^9.0.3 | JWT token generation/verification |
| **Password Hashing** | bcryptjs | ^3.0.3 | Secure password hashing |
| **Validation** | Zod | ^4.3.6 | Runtime type validation |
| **Email** | Nodemailer | ^8.0.4 | Email sending |
| **Environment** | dotenv | ^16.6.1 | Environment variable loading |
| **Dev Server** | tsx | ^4.21.0 | TypeScript execution with hot-reload |
| **Module System** | ESM | - | ES Modules (`"type": "module"`) |
| **TypeScript Mode** | strict | - | Strict type checking enabled |

---

## 3. Architecture

### Layered Architecture Pattern

```
HTTP Request
    │
    ▼
┌─────────────────┐
│   Routes        │  ← URL routing, middleware composition
│   (src/routes/) │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│   Controllers   │  ← Request/response handling, validation
│   (src/controllers/) │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│   Services      │  ← Business logic, database operations
│   (src/services/) │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│   Prisma ORM    │  ← Database queries, transactions
│   (src/prisma.ts) │
└────────┬────────┘
         │
         ▼
    PostgreSQL
```

### Key Architectural Patterns

1. **Service Layer Pattern**: Controllers handle HTTP concerns; services contain business logic
2. **Role-Based Access Control (RBAC)**: Three roles with middleware enforcement
3. **Validation Layer**: Zod schemas validate input before business logic
4. **Multi-Tenant Data Isolation**: Queries scoped by sector/tenant IDs
5. **Transaction Management**: Critical operations use Prisma transactions
6. **Asynchronous Email**: Non-blocking email sends for invitations

---

## 4. Directory Structure

```
bizhub/
├── .env                              # Environment variables
├── .gitignore                        # Git ignore rules
├── API_DOCS.md                       # API documentation
├── DOCUMENTATION.md                  # This file
├── package.json                      # Project metadata and dependencies
├── package-lock.json                 # Dependency lock file
├── prisma.config.ts                  # Prisma configuration
├── tsconfig.json                     # TypeScript configuration
├── tsconfig.tsbuildinfo              # TypeScript build info
│
├── prisma/
│   ├── schema.prisma                 # Database schema (10 models, 9 enums)
│   └── migrations/                   # Database migration history
│
└── src/
    ├── server.ts                     # Express app entry point
    ├── prisma.ts                     # Prisma client initialization
    │
    ├── controllers/
    │   ├── appraisal.controller.ts   # Appraisal CRUD operations
    │   ├── auth.controller.ts        # Login/authentication
    │   ├── buyer.controller.ts       # Buyer-specific operations
    │   ├── invitation.controller.ts  # Invitation validation
    │   ├── offer.controller.ts       # Offer status management
    │   ├── sector.controller.ts      # Sector CRUD operations
    │   ├── staff.controller.ts       # Staff management
    │   ├── tenant-workflow.controller.ts  # Tenant workflow operations
    │   └── tenant.controller.ts      # Tenant CRUD operations
    │
    ├── routes/
    │   ├── index.ts                  # Main router aggregation
    │   ├── appraisal.routes.ts       # Appraisal routes
    │   ├── auth.routes.ts            # Auth routes
    │   ├── buyer.routes.ts           # Buyer routes
    │   ├── invitation.routes.ts      # Invitation routes
    │   ├── offer.routes.ts           # Offer routes
    │   ├── sector.routes.ts          # Sector routes
    │   └── tenant.routes.ts          # Tenant routes
    │
    ├── services/
    │   ├── appraisal.service.ts      # Appraisal business logic
    │   ├── auth.service.ts           # Authentication logic
    │   ├── invitation.service.ts     # Invitation logic
    │   ├── offer.service.ts          # Offer logic
    │   ├── purchase.service.ts       # Purchase logic
    │   ├── sector.service.ts         # Sector logic
    │   ├── staff.service.ts          # Staff logic
    │   └── tenant.service.ts         # Tenant logic
    │
    ├── middleware/
    │   └── auth.middleware.ts        # JWT auth and role checking
    │
    ├── utils/
    │   └── mailer.ts                 # Email sending utility
    │
    ├── validation/
    │   └── schemas.ts                # Zod validation schemas
    │
    └── generated/
        └── prisma/                   # Auto-generated Prisma client
```

---

## 5. Database Schema

### Enums (9)

#### SubscriptionStatusEnum
| Value | Description |
|-------|-------------|
| `active` | Subscription is active |
| `trialling` | Trial period |
| `expired` | Subscription has expired |

#### AppraisalStatusEnum
| Value | Description |
|-------|-------------|
| `pending` | Created, photos being uploaded |
| `distributed` | All sector tenants + buyers notified |
| `reviewed` | Admin reviewing offers |
| `completed` | Car sold, purchase details collected |

#### OfferStatusEnum
| Value | Description |
|-------|-------------|
| `pending` | Offer awaiting response |
| `accepted` | Offer accepted |
| `declined` | Offer declined |

#### InvitationStatusEnum
| Value | Description |
|-------|-------------|
| `PENDING` | Invitation sent, awaiting response |
| `ACCEPTED` | Buyer accepted invitation |
| `EXPIRED` | Invitation link expired |

#### TransmissionEnum
| Value | Description |
|-------|-------------|
| `AUTOMATIC` | Automatic transmission |
| `MANUAL` | Manual transmission |
| `CVT` | Continuously Variable Transmission |

#### ConditionEnum
| Value | Description |
|-------|-------------|
| `EXCELLENT` | Excellent condition |
| `GOOD` | Good condition |
| `FAIR` | Fair condition |
| `POOR` | Poor condition |

#### ServiceHistoryEnum
| Value | Description |
|-------|-------------|
| `FULL` | Full service history |
| `PARTIAL` | Partial service history |
| `NONE` | No service history |

#### FeatureEnum (12 features)
| Value | Description |
|-------|-------------|
| `TASK_MANAGEMENT` | Task management module |
| `MEETING_CALENDAR` | Meeting and calendar module |
| `CHAT` | Chat module |
| `TRAINING` | Training module |
| `DOCUMENT_CENTRE` | Document centre module |
| `E_SIGN` | E-signature module |
| `HR_MODULE` | HR module |
| `INVOICING` | Invoicing module |
| `XERO` | Xero integration |
| `SHIFT_CHECK_IN` | Shift check-in module |
| `ANNUAL_LEAVE` | Annual leave module |
| `APPRAISAL_DASHBOARD` | Appraisal dashboard module |

### Models (10)

#### Sector
Business categories that group tenants and buyers.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | String (UUID) | PK, default uuid() | Unique identifier |
| `name` | String | Varchar(100), indexed | Sector name |
| `base_price` | Decimal | Decimal(10,2) | Minimum base price |
| `created_at` | DateTime | default now() | Creation timestamp |
| `updated_at` | DateTime | updatedAt | Last update timestamp |

**Relations:**
- `tenants`: Tenant[] (one-to-many)
- `buyers`: Buyer[] (one-to-many)
- `invitations`: BuyerInvitation[] (one-to-many)

#### Tenant
Company/admin accounts.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | String (UUID) | PK, default uuid() | Unique identifier |
| `name` | String | Varchar(255) | Company name |
| `full_name` | String | Varchar(255) | Admin full name |
| `email` | String | Unique, Varchar(255) | Admin email |
| `password` | String | Varchar(255) | Hashed password |
| `phone_number` | String? | Varchar(50) | Phone number (optional) |
| `sector_id` | String? | UUID, indexed | Sector reference |
| `subscription_status` | SubscriptionStatusEnum | default trialling | Subscription status |
| `created_at` | DateTime | default now() | Creation timestamp |
| `updated_at` | DateTime | updatedAt | Last update timestamp |

**Relations:**
- `sector`: Sector? (many-to-one)
- `staff`: Staff[] (one-to-many)
- `created_appraisals`: CarAppraisal[] (one-to-many, CreatedByTenant)
- `appraisals`: CarAppraisal[] (one-to-many)
- `offers`: AppraisalOffer[] (one-to-many, OfferByTenant)
- `purchases`: CarPurchase[] (one-to-many, PurchaseByTenant)
- `notifications`: Notification[] (one-to-many, NotificationForTenant)
- `sent_invitations`: BuyerInvitation[] (one-to-many)

#### BuyerInvitation
Secure invite tokens for buyers.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | String (UUID) | PK, default uuid() | Unique identifier |
| `email` | String | Varchar(255), indexed | Buyer email |
| `token` | String | Unique, Varchar(255), indexed | Secure link token |
| `description` | String? | Text | Optional note to buyer |
| `tenant_id` | String | UUID | Admin who sent invite |
| `sector_id` | String | UUID | Sector reference |
| `status` | InvitationStatusEnum | default PENDING | Invitation status |
| `expires_at` | DateTime | - | Expiration timestamp |
| `created_at` | DateTime | default now() | Creation timestamp |
| `updated_at` | DateTime | updatedAt | Last update timestamp |

**Constraints:**
- Unique: [email, sector_id] - Prevents duplicate invites
- Foreign keys: tenant_id -> Tenant (CASCADE delete), sector_id -> Sector (CASCADE delete)

#### Buyer
End-user buyers.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | String (UUID) | PK, default uuid() | Unique identifier |
| `sector_id` | String | UUID, indexed | Sector reference |
| `full_name` | String | Varchar(255) | Buyer full name |
| `email` | String | Unique, Varchar(255) | Buyer email |
| `password` | String | Varchar(255) | Hashed password |
| `phone_number` | String? | Varchar(50) | Phone number (optional) |
| `created_at` | DateTime | default now() | Creation timestamp |
| `updated_at` | DateTime | updatedAt | Last update timestamp |

**Relations:**
- `sector`: Sector (many-to-one)
- `offers`: AppraisalOffer[] (one-to-many, OfferByBuyer)
- `staff_assignments`: BuyerStaffAssignment[] (one-to-many)
- `purchases`: CarPurchase[] (one-to-many, PurchaseByBuyer)
- `notifications`: Notification[] (one-to-many, NotificationForBuyer)

#### Staff
Tenant employees with configurable permissions.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | String (UUID) | PK, default uuid() | Unique identifier |
| `tenant_id` | String | UUID, indexed | Tenant reference |
| `full_name` | String | Varchar(255) | Staff full name |
| `email` | String | Unique, Varchar(255) | Staff email |
| `password` | String | Varchar(255) | Hashed password |
| `phone_number` | String? | Varchar(50) | Phone number (optional) |
| `accessible_features` | FeatureEnum[] | default [] | Feature permissions |
| `created_at` | DateTime | default now() | Creation timestamp |
| `updated_at` | DateTime | updatedAt | Last update timestamp |

**Constraints:**
- Unique: [tenant_id, email] - Prevents duplicate staff per tenant

**Relations:**
- `tenant`: Tenant (many-to-one, CASCADE delete)
- `created_appraisals`: CarAppraisal[] (one-to-many, CreatedByStaff)
- `buyer_assignments`: BuyerStaffAssignment[] (one-to-many)
- `offers`: AppraisalOffer[] (one-to-many, OfferByStaff)
- `notifications`: Notification[] (one-to-many, NotificationForStaff)

#### BuyerStaffAssignment
Many-to-many mapping between buyers and staff.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | String (UUID) | PK, default uuid() | Unique identifier |
| `staff_id` | String | UUID, indexed | Staff reference |
| `buyer_id` | String | UUID, indexed | Buyer reference |
| `created_at` | DateTime | default now() | Assignment timestamp |

**Constraints:**
- Unique: [staff_id, buyer_id] - Prevents duplicate assignments
- Foreign keys: CASCADE delete on both relations

#### CarAppraisal
Vehicle appraisal records.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | String (UUID) | PK, default uuid() | Unique identifier |
| `tenant_id` | String | UUID, indexed | Owner tenant |
| `created_by_staff_id` | String? | UUID, indexed | Staff creator |
| `created_by_tenant_id` | String? | UUID, indexed | Tenant creator |
| `make` | String | Varchar(100) | Vehicle make |
| `model` | String | Varchar(100) | Vehicle model |
| `year` | Int | - | Manufacturing year |
| `vin` | String? | Varchar(17) | Vehicle Identification Number |
| `engine_number` | String | Varchar(100) | Engine number |
| `color` | String | Varchar(50) | Vehicle color |
| `odometer` | Int? | - | Odometer reading |
| `transmission` | TransmissionEnum? | - | Transmission type |
| `condition` | ConditionEnum? | - | Vehicle condition |
| `service_history` | ServiceHistoryEnum? | - | Service history |
| `keys` | Int? | default 1 | Number of keys |
| `known_damage` | String? | Text | Known damage description |
| `valuation_price` | Decimal? | Decimal(10,2) | Internal valuation |
| `internal_notes` | String? | Text | Private notes |
| `status` | AppraisalStatusEnum | default pending | Appraisal status |
| `pdf_url` | String? | - | PDF report URL |
| `created_at` | DateTime | default now() | Creation timestamp |
| `updated_at` | DateTime | updatedAt | Last update timestamp |

**Relations:**
- `tenant`: Tenant (many-to-one)
- `createdByStaff`: Staff? (many-to-one, CreatedByStaff)
- `createdByTenant`: Tenant? (many-to-one, CreatedByTenant)
- `offers`: AppraisalOffer[] (one-to-many)
- `appraisal_photos`: AppraisalPhoto[] (one-to-many)
- `purchase`: CarPurchase? (one-to-one)

#### AppraisalPhoto
Photos attached to appraisals.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | String (UUID) | PK, default uuid() | Unique identifier |
| `car_appraisal_id` | String | UUID, indexed | Appraisal reference |
| `url` | String | Varchar(500) | Photo URL |
| `uploaded_at` | DateTime | default now() | Upload timestamp |

**Relations:**
- `car_appraisal`: CarAppraisal (many-to-one, CASCADE delete)

#### AppraisalOffer
Bids on appraisals.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | String (UUID) | PK, default uuid() | Unique identifier |
| `car_appraisal_id` | String | UUID, indexed | Appraisal reference |
| `buyer_id` | String? | UUID, indexed | Buyer who made offer |
| `tenant_id` | String? | UUID, indexed | Tenant who made offer |
| `staff_id` | String? | UUID, indexed | Staff who made offer |
| `price_offered` | Decimal | Decimal(10,2) | Offered price |
| `status` | OfferStatusEnum | default pending | Offer status |
| `created_at` | DateTime | default now() | Creation timestamp |
| `updated_at` | DateTime | updatedAt | Last update timestamp |

**Relations:**
- `car_appraisal`: CarAppraisal (many-to-one, CASCADE delete)
- `buyer`: Buyer? (many-to-one, OfferByBuyer, SetNull on delete)
- `tenant`: Tenant? (many-to-one, OfferByTenant, SetNull on delete)
- `staff`: Staff? (many-to-one, OfferByStaff, SetNull on delete)
- `revisions`: OfferRevision[] (one-to-many)
- `purchase`: CarPurchase? (one-to-one)

#### OfferRevision
History of offer price changes.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | String (UUID) | PK, default uuid() | Unique identifier |
| `offer_id` | String | UUID, indexed | Offer reference |
| `price_offered` | Decimal | Decimal(10,2) | Revised price |
| `note` | String? | Text | Revision note |
| `created_at` | DateTime | default now() | Revision timestamp |

**Relations:**
- `offer`: AppraisalOffer (many-to-one, CASCADE delete)

#### CarPurchase
Finalized purchase records.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | String (UUID) | PK, default uuid() | Unique identifier |
| `car_appraisal_id` | String | Unique, UUID | Appraisal reference |
| `offer_id` | String | Unique, UUID | Accepted offer reference |
| `buyer_id` | String? | UUID, indexed | Buyer reference |
| `tenant_id` | String? | UUID, indexed | Tenant reference |
| `full_name` | String | Varchar(255) | Purchaser name |
| `email` | String | Varchar(255) | Purchaser email |
| `phone_number` | String? | Varchar(50) | Phone number |
| `delivery_address` | String? | Text | Delivery address |
| `notes` | String? | Text | Purchase notes |
| `final_price` | Decimal | Decimal(10,2) | Final purchase price |
| `created_at` | DateTime | default now() | Creation timestamp |
| `updated_at` | DateTime | updatedAt | Last update timestamp |

**Constraints:**
- Unique: car_appraisal_id (one purchase per appraisal)
- Unique: offer_id (one purchase per offer)

**Relations:**
- `car_appraisal`: CarAppraisal (many-to-one)
- `offer`: AppraisalOffer (many-to-one)
- `buyer`: Buyer? (many-to-one, PurchaseByBuyer, SetNull on delete)
- `tenant`: Tenant? (many-to-one, PurchaseByTenant, SetNull on delete)

#### Notification
System notifications.

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| `id` | String (UUID) | PK, default uuid() | Unique identifier |
| `tenant_id` | String? | UUID, indexed | Target tenant |
| `buyer_id` | String? | UUID, indexed | Target buyer |
| `staff_id` | String? | UUID, indexed | Target staff |
| `title` | String | Varchar(255) | Notification title |
| `body` | String | Text | Notification body |
| `is_read` | Boolean | default false | Read status |
| `created_at` | DateTime | default now() | Creation timestamp |

**Relations:**
- `tenant`: Tenant? (many-to-one, NotificationForTenant, CASCADE delete)
- `buyer`: Buyer? (many-to-one, NotificationForBuyer, CASCADE delete)
- `staff`: Staff? (many-to-one, NotificationForStaff, SetNull on delete)

---

## 6. Authentication & Authorization

### JWT Token Structure

```json
{
  "id": "user-uuid",
  "role": "tenant | staff | buyer",
  "email": "user@example.com",
  "iat": 1234567890,
  "exp": 1235172690
}
```

- **Expiration**: 7 days
- **Secret**: Configured via `JWT_SECRET` environment variable
- **Algorithm**: Default (HS256)

### Authentication Flow

1. **Login** (`POST /api/auth/login`):
   - Accepts `email` and `password`
   - Searches all three user tables (Tenant, Staff, Buyer) concurrently
   - Verifies password using bcryptjs
   - Returns JWT token with user role

2. **Token Verification**:
   - `authenticate` middleware extracts Bearer token from `Authorization` header
   - Verifies JWT signature and expiration
   - Attaches decoded user info to `req.user`

3. **Role Enforcement**:
   - `requireRole(...roles)` middleware checks `req.user.role`
   - Returns 403 if user role not in allowed list

### Password Security

- Hashed using bcryptjs with 10 salt rounds
- Passwords stripped from all API responses
- Minimum 6 characters enforced by validation

### Invite Token Security

- 64-character hex tokens generated via `crypto.randomBytes(32).toString("hex")`
- 48-hour expiration enforced via `expires_at` field
- Email validation on buyer signup prevents token tampering
- Database unique constraint prevents duplicate invites per email/sector

---

## 7. API Reference

**Base URL**: `http://localhost:3000/api`

All authenticated endpoints require:
```
Authorization: Bearer <jwt-token>
Content-Type: application/json
```

### Auth Routes (`/api/auth`)

#### POST /auth/login
Authenticate user (Tenant, Staff, or Buyer).

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "password123"
}
```

**Response (200):**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "role": "tenant",
    "full_name": "John Doe",
    "name": "Company Name"
  }
}
```

**Errors:**
- `400`: Missing email or password
- `401`: Invalid credentials

---

### Sector Routes (`/api/sectors`)

#### POST /sectors
Create a new sector.

**Request Body:**
```json
{
  "name": "Luxury Cars",
  "base_price": 50000.00
}
```

**Response (201):**
```json
{
  "id": "uuid",
  "name": "Luxury Cars",
  "base_price": "50000.00",
  "created_at": "2024-01-01T00:00:00.000Z",
  "updated_at": "2024-01-01T00:00:00.000Z"
}
```

#### GET /sectors
List all sectors.

**Response (200):**
```json
[
  {
    "id": "uuid",
    "name": "Luxury Cars",
    "base_price": "50000.00",
    "created_at": "2024-01-01T00:00:00.000Z",
    "updated_at": "2024-01-01T00:00:00.000Z"
  }
]
```

---

### Tenant Routes (`/api/tenants`)

#### POST /tenants
Register a new tenant (admin signup).

**Request Body:**
```json
{
  "name": "ABC Motors",
  "full_name": "John Doe",
  "email": "john@abcmotors.com",
  "password": "securepassword",
  "phone_number": "+1234567890",
  "sector_id": "sector-uuid",
  "subscription_status": "trialling"
}
```

**Response (201):**
```json
{
  "id": "uuid",
  "name": "ABC Motors",
  "full_name": "John Doe",
  "email": "john@abcmotors.com",
  "sector_id": "sector-uuid",
  "subscription_status": "trialling",
  "created_at": "2024-01-01T00:00:00.000Z",
  "updated_at": "2024-01-01T00:00:00.000Z"
}
```

#### GET /tenants/me
Get current tenant profile.

**Auth**: Tenant required

**Response (200):**
```json
{
  "id": "uuid",
  "name": "ABC Motors",
  "full_name": "John Doe",
  "email": "john@abcmotors.com",
  "sector_id": "sector-uuid",
  "subscription_status": "trialling",
  "sector": {
    "id": "uuid",
    "name": "Luxury Cars",
    "base_price": "50000.00"
  }
}
```

#### PATCH /tenants/:id/subscription
Update subscription status.

**Auth**: Tenant required

**Request Body:**
```json
{
  "subscription_status": "active"
}
```

#### POST /tenants/:id/pay
Pay for subscription (simulated).

**Auth**: Tenant required

**Request Body:**
```json
{
  "amount": 99.99
}
```

#### GET /tenants/appraisals
View sector appraisals.

**Auth**: Tenant required

**Query Parameters:**
- `status`: Filter by appraisal status (optional)

**Response (200):**
```json
[
  {
    "id": "uuid",
    "make": "BMW",
    "model": "X5",
    "year": 2023,
    "status": "pending",
    "valuation_price": "45000.00",
    "created_at": "2024-01-01T00:00:00.000Z"
  }
]
```

#### GET /tenants/appraisals/:id
View single appraisal details.

**Auth**: Tenant required

#### POST /tenants/appraisals/:id/offers
Place an offer on an appraisal.

**Auth**: Tenant required

**Request Body:**
```json
{
  "price_offered": 42000.00,
  "staff_id": "staff-uuid"
}
```

#### POST /tenants/offers/:id/revisions
Revise an existing offer.

**Auth**: Tenant required

**Request Body:**
```json
{
  "price_offered": 43000.00,
  "note": "Increased offer based on review"
}
```

#### POST /tenants/offers/:id/purchase
Submit purchase for an accepted offer.

**Auth**: Tenant required

**Request Body:**
```json
{
  "full_name": "John Doe",
  "email": "john@example.com",
  "phone_number": "+1234567890",
  "delivery_address": "123 Main St, City",
  "notes": "Please deliver on weekdays"
}
```

#### GET /tenants/offers
View all offers made by the tenant.

**Auth**: Tenant required

#### GET /tenants/offers/:id
View single offer details.

**Auth**: Tenant required

#### GET /tenants/purchases
View all purchases made by the tenant.

**Auth**: Tenant required

#### GET /tenants/purchases/:id
View single purchase details.

**Auth**: Tenant required

#### POST /tenants/invites
Send a buyer invitation.

**Auth**: Tenant required

**Request Body:**
```json
{
  "email": "buyer@example.com",
  "description": "You are invited to bid on luxury cars"
}
```

**Response (201):**
```json
{
  "id": "uuid",
  "email": "buyer@example.com",
  "token": "abc123...",
  "description": "You are invited to bid on luxury cars",
  "status": "PENDING",
  "expires_at": "2024-01-03T00:00:00.000Z"
}
```

#### POST /tenants/staff
Add a staff member.

**Auth**: Tenant required

**Request Body:**
```json
{
  "full_name": "Jane Smith",
  "email": "jane@abcmotors.com",
  "password": "staffpassword",
  "phone_number": "+0987654321",
  "accessible_features": ["TASK_MANAGEMENT", "CHAT", "APPRAISAL_DASHBOARD"]
}
```

#### GET /tenants/staff
List all staff members.

**Auth**: Tenant required

---

### Buyer Routes (`/api/buyer`)

#### POST /buyer/signup
Buyer signup via invite token.

**Request Body:**
```json
{
  "full_name": "Jane Buyer",
  "email": "buyer@example.com",
  "password": "buyerpassword",
  "phone_number": "+1234567890",
  "token": "invite-token-from-email"
}
```

**Response (201):**
```json
{
  "token": "jwt-token",
  "user": {
    "id": "uuid",
    "email": "buyer@example.com",
    "role": "buyer",
    "full_name": "Jane Buyer",
    "sector_id": "sector-uuid"
  }
}
```

#### GET /buyer/appraisals
View sector appraisals available for bidding.

**Auth**: Buyer required

**Query Parameters:**
- `status`: Filter by appraisal status (optional)

#### GET /buyer/appraisals/:id
View single appraisal details.

**Auth**: Buyer required

#### POST /buyer/appraisals/:id/offers
Place an offer on an appraisal.

**Auth**: Buyer required

**Request Body:**
```json
{
  "price_offered": 40000.00
}
```

#### POST /buyer/offers/:id/revisions
Revise an existing offer.

**Auth**: Buyer required

**Request Body:**
```json
{
  "price_offered": 41000.00,
  "note": "Revised offer"
}
```

#### POST /buyer/offers/:id/purchase
Submit purchase for an accepted offer.

**Auth**: Buyer required

**Request Body:**
```json
{
  "full_name": "Jane Buyer",
  "email": "buyer@example.com",
  "phone_number": "+1234567890",
  "delivery_address": "456 Oak Ave, City",
  "notes": "Weekend delivery preferred"
}
```

#### GET /buyer/offers
View all offers made by the buyer.

**Auth**: Buyer required

#### GET /buyer/offers/:id
View single offer details.

**Auth**: Buyer required

#### GET /buyer/purchases
View all purchases made by the buyer.

**Auth**: Buyer required

#### GET /buyer/purchases/:id
View single purchase details.

**Auth**: Buyer required

---

### Appraisal Routes (`/api/appraisals`)

#### POST /appraisals
Create a new appraisal.

**Auth**: Tenant or Staff required

**Request Body:**
```json
{
  "tenant_id": "tenant-uuid",
  "created_by_staff_id": "staff-uuid",
  "make": "Mercedes",
  "model": "C-Class",
  "year": 2023,
  "vin": "WDDGF4HB1EA123456",
  "engine_number": "ENG123456",
  "color": "Black",
  "odometer": 15000,
  "transmission": "AUTOMATIC",
  "condition": "EXCELLENT",
  "service_history": "FULL",
  "keys": 2,
  "known_damage": "Minor scratch on rear bumper",
  "valuation_price": 35000.00,
  "internal_notes": "High demand vehicle",
  "status": "pending",
  "pdf_url": "https://example.com/report.pdf"
}
```

#### GET /appraisals
List appraisals with filtering.

**Auth**: Tenant or Staff required

**Query Parameters:**
- `tenant_id`: Filter by tenant
- `status`: Filter by status
- `created_by_staff_id`: Filter by staff creator

#### GET /appraisals/:id
View appraisal details with photos and offers.

**Auth**: Tenant or Staff required

#### PATCH /appraisals/:id
Update appraisal status or valuation.

**Auth**: Tenant or Staff required

**Request Body:**
```json
{
  "status": "distributed",
  "valuation_price": 36000.00
}
```

#### POST /appraisals/:id/photos
Add photos to an appraisal.

**Auth**: Tenant or Staff required

**Request Body:**
```json
{
  "photos": [
    "https://example.com/photo1.jpg",
    "https://example.com/photo2.png"
  ]
}
```

#### GET /appraisals/:id/offers
View all offers on an appraisal.

**Auth**: Tenant or Staff required

#### GET /appraisals/:id/purchase
View purchase details for an appraisal.

**Auth**: Tenant or Staff required

---

### Offer Routes (`/api/offers`)

#### PATCH /offers/:id/status
Accept or decline an offer.

**Auth**: Tenant required

**Request Body:**
```json
{
  "status": "accepted"
}
```

---

### Invitation Routes (`/api/invites`)

#### GET /invites/validate/:token
Validate an invitation token.

**No authentication required**

**Response (200) - Valid:**
```json
{
  "valid": true,
  "invitation": {
    "email": "buyer@example.com",
    "sector": {
      "id": "uuid",
      "name": "Luxury Cars"
    },
    "description": "You are invited to bid",
    "expires_at": "2024-01-03T00:00:00.000Z"
  }
}
```

**Response (404) - Invalid:**
```json
{
  "valid": false,
  "error": "Invalid or expired invitation"
}
```

---

## 8. Validation Schemas

All validation is performed using Zod schemas defined in `src/validation/schemas.ts`.

### Sector Schemas

```typescript
CreateSectorSchema = {
  name: string (min 2, max 100),
  base_price: number (positive, max 2 decimals)
}

UpdateSectorSchema = CreateSectorSchema.partial()
```

### Tenant Schemas

```typescript
CreateTenantSchema = {
  name: string (min 2, max 255),
  full_name: string (min 2, max 255),
  email: string (email format, max 255),
  password: string (min 6, max 255),
  phone_number: string? (max 50),
  sector_id: string (UUID),
  subscription_status: enum (default: "trialling")
}

UpdateTenantSchema = CreateTenantSchema.partial()

PaySubscriptionSchema = {
  amount: number (positive, max 2 decimals)
}
```

### User/Staff Schemas

```typescript
CreateUserSchema = {
  tenant_id: string (UUID),
  full_name: string (min 2, max 255),
  email: string (email format, max 255),
  role: enum (default: "Staff")
}

CreateStaffSchema = {
  full_name: string (min 2, max 255),
  email: string (email format, max 255),
  password: string (min 6, max 255),
  phone_number: string? (max 50),
  accessible_features: FeatureEnum[] (default: [])
}
```

### Appraisal Schemas

```typescript
CreateCarAppraisalSchema = {
  tenant_id: string? (UUID),
  created_by_staff_id: string? (UUID),
  created_by_tenant_id: string? (UUID),
  
  // Vehicle Identification
  make: string (min 1, max 100),
  model: string (min 1, max 100),
  year: number (int, min 1886, max current year + 1),
  vin: string? (max 17),
  engine_number: string (min 1, max 100),
  color: string (min 1, max 50),
  
  // Condition & History
  odometer: number? (int, min 0),
  transmission: enum? (AUTOMATIC, MANUAL, CVT),
  condition: enum? (EXCELLENT, GOOD, FAIR, POOR),
  service_history: enum? (FULL, PARTIAL, NONE),
  keys: number? (int, min 0, default 1),
  known_damage: string? (max 5000),
  
  // Internal / Pricing
  valuation_price: number? (positive, max 2 decimals),
  internal_notes: string? (max 5000),
  status: enum (default: "pending"),
  pdf_url: string? (URL format)
}

UpdateValuationSchema = {
  valuation_price: number? (positive, max 2 decimals),
  status: enum?
}

UpdateCarAppraisalSchema = CreateCarAppraisalSchema.partial()
```

### Photo Schemas

```typescript
CreateAppraisalPhotoSchema = {
  url: string (URL format, must end with jpg|jpeg|png|webp|heic)
}

CreateAppraisalPhotosSchema = {
  photos: string[] (URL format, min 1)
}
```

### Offer Schemas

```typescript
CreateOfferSchema = {
  price_offered: number (positive, max 2 decimals),
  staff_id: string? (UUID)
}

CreateRevisionSchema = {
  price_offered: number (positive, max 2 decimals),
  note: string? (max 1000)
}

UpdateOfferStatusSchema = {
  status: enum (pending, accepted, declined)
}
```

### Purchase Schema

```typescript
CreatePurchaseSchema = {
  full_name: string (min 2, max 255),
  email: string (email format, max 255),
  phone_number: string? (max 50),
  delivery_address: string? (max 1000),
  notes: string? (max 1000)
}
```

### Invitation Schemas

```typescript
CreateInviteSchema = {
  email: string (email format, max 255),
  description: string? (max 1000)
}

BuyerSignupSchema = {
  full_name: string (min 2, max 255),
  email: string (email format, max 255),
  password: string (min 6, max 255),
  phone_number: string? (max 50),
  token: string (min 10)
}
```

---

## 9. Business Logic & Rules

### Subscription Rules

1. Tenants start with `trialling` status
2. Subscription can be activated via payment
3. Sector base price must be met for subscription activation
4. Payment is simulated (no real payment gateway)

### Appraisal Rules

1. Appraisals are created by tenants or their staff
2. Photos are URL-based (no file upload handling)
3. Status progression: `pending` -> `distributed` -> `reviewed` -> `completed`
4. Cannot place offers on `completed` appraisals

### Offer Rules

1. Offers can be placed by buyers, tenants, or staff
2. Offers cannot be placed on `completed` appraisals
3. Offer revisions are allowed unless offer is `accepted` or `declined`
4. Each revision creates an `OfferRevision` record and updates the offer price
5. Only tenants can accept/decline offers

### Purchase Rules

1. Purchases can only be created from `accepted` offers
2. One purchase per appraisal (enforced at DB level)
3. One purchase per offer (enforced at DB level)
4. Purchase records buyer/tenant contact and delivery details

### Invitation Rules

1. Invitations are valid for 48 hours
2. Each email can only be invited once per sector
3. Token is 64-character hex string
4. Buyer signup validates email matches invitation
5. Invitation status updates to `ACCEPTED` on successful signup

### Staff Assignment Rules

1. Staff are managed by tenants
2. Staff have configurable feature permissions (FeatureEnum[])
3. Staff can be assigned to specific buyers
4. Each staff-buyer pair is unique

### Notification Rules

1. Notifications target tenants, buyers, or staff
2. Notifications have read/unread status
3. Cascading deletes remove notifications when user is deleted

---

## 10. Services

### auth.service.ts

**Functions:**
- `login(email, password)`: Authenticates user across all three tables (Tenant, Staff, Buyer) concurrently
  - Returns token and user info
  - Strips password from response
  - Throws error on invalid credentials

### tenant.service.ts

**Functions:**
- `createTenant(data)`: Creates new tenant with hashed password
- `getTenantById(id)`: Retrieves tenant with sector info
- `getTenantMe(id)`: Gets current tenant profile with sector details
- `updateSubscription(id, data)`: Updates subscription status
- `paySubscription(id, data)`: Simulated payment, activates subscription
- `getTenantAppraisals(tenantId)`: Lists appraisals in tenant's sector
- `getTenantAppraisalById(tenantId, appraisalId)`: Gets single appraisal
- `getTenantOffers(tenantId)`: Lists offers made by tenant
- `getTenantOfferById(tenantId, offerId)`: Gets single offer
- `getTenantPurchases(tenantId)`: Lists purchases by tenant
- `getTenantPurchaseById(tenantId, purchaseId)`: Gets single purchase

### sector.service.ts

**Functions:**
- `createSector(data)`: Creates new sector
- `getAllSectors()`: Lists all sectors

### appraisal.service.ts

**Functions:**
- `createAppraisal(data)`: Creates new appraisal
- `getAppraisals(filters)`: Lists appraisals with filtering
- `getAppraisalById(id)`: Gets appraisal with photos and offers
- `updateAppraisal(id, data)`: Updates appraisal
- `addPhotos(id, photos)`: Adds photo URLs to appraisal
- `getAppraisalOffers(id)`: Lists offers on appraisal
- `getAppraisalPurchase(id)`: Gets purchase for appraisal

### offer.service.ts

**Functions:**
- `createOffer(appraisalId, data, userId, role)`: Creates offer with role-based user assignment
  - Validates appraisal is not completed
  - Assigns to buyer/tenant/staff based on role
- `createRevision(offerId, data)`: Creates offer revision in transaction
  - Validates offer is not accepted/declined
  - Updates offer price
- `updateOfferStatus(offerId, data)`: Accepts/declines offer

### purchase.service.ts

**Functions:**
- `createPurchase(offerId, data, userId, role)`: Creates purchase from accepted offer
  - Validates offer is accepted
  - Validates no existing purchase for appraisal
  - Updates appraisal status to completed

### invitation.service.ts

**Functions:**
- `createInvitation(tenantId, sectorId, data)`: Creates buyer invitation
  - Generates secure token
  - Sets 48-hour expiration
  - Sends email asynchronously
- `validateInvitation(token)`: Validates invitation token
  - Checks existence and expiration
  - Returns invitation details with sector info

### staff.service.ts

**Functions:**
- `createStaff(tenantId, data)`: Creates staff member with hashed password
- `getStaffByTenant(tenantId)`: Lists staff for tenant

---

## 11. Controllers

### auth.controller.ts

Handles login requests.

**Endpoints:**
- `login`: Validates input, calls auth service, returns token

### tenant.controller.ts

Handles tenant CRUD and profile operations.

**Endpoints:**
- `createTenant`: Validates input, hashes password, creates tenant
- `getTenantMe`: Gets current tenant profile
- `updateSubscription`: Updates subscription status
- `paySubscription`: Processes simulated payment

### tenant-workflow.controller.ts

Handles tenant workflow operations (appraisals, offers, purchases, invites, staff).

**Endpoints:**
- `getAppraisals`: Lists sector appraisals
- `getAppraisalById`: Gets single appraisal
- `createOffer`: Places offer on appraisal
- `createRevision`: Revises offer
- `createPurchase`: Submits purchase
- `getOffers`: Lists tenant offers
- `getOfferById`: Gets single offer
- `getPurchases`: Lists tenant purchases
- `getPurchaseById`: Gets single purchase
- `createInvite`: Sends buyer invitation
- `createStaff`: Adds staff member
- `getStaff`: Lists staff members

### buyer.controller.ts

Handles buyer operations.

**Endpoints:**
- `signup`: Validates invite token, creates buyer account
- `getAppraisals`: Lists sector appraisals
- `getAppraisalById`: Gets single appraisal
- `createOffer`: Places offer
- `createRevision`: Revises offer
- `createPurchase`: Submits purchase
- `getOffers`: Lists buyer offers
- `getOfferById`: Gets single offer
- `getPurchases`: Lists buyer purchases
- `getPurchaseById`: Gets single purchase

### appraisal.controller.ts

Handles appraisal CRUD operations.

**Endpoints:**
- `createAppraisal`: Creates new appraisal
- `getAppraisals`: Lists appraisals with filters
- `getAppraisalById`: Gets appraisal details
- `updateAppraisal`: Updates appraisal
- `addPhotos`: Adds photos
- `getOffers`: Lists offers
- `getPurchase`: Gets purchase

### offer.controller.ts

Handles offer status management.

**Endpoints:**
- `updateStatus`: Accepts/declines offer

### sector.controller.ts

Handles sector operations.

**Endpoints:**
- `createSector`: Creates sector
- `getAllSectors`: Lists sectors

### invitation.controller.ts

Handles invitation validation.

**Endpoints:**
- `validateInvite`: Validates token and returns invitation details

### staff.controller.ts

Handles staff management.

**Endpoints:**
- `createStaff`: Creates staff member
- `getStaff`: Lists staff for tenant

---

## 12. Middleware

### auth.middleware.ts

**Functions:**

#### generateToken(payload)
Creates JWT token with 7-day expiration.

**Parameters:**
- `payload`: { id, role, email }

**Returns:** JWT string

#### authenticate(req, res, next)
Verifies JWT from Authorization header.

**Process:**
1. Extracts Bearer token from header
2. Verifies JWT signature and expiration
3. Attaches decoded user to `req.user`
4. Returns 401 on failure

#### requireRole(...roles)
Returns middleware that checks user role.

**Process:**
1. Checks `req.user` exists
2. Verifies role is in allowed list
3. Returns 403 on failure

---

## 13. Utilities

### mailer.ts

Email sending utility using Nodemailer.

**Configuration:**
- SMTP settings from environment variables
- Supports Gmail and other providers

**Functions:**
- `sendInvitationEmail(email, token, sectorName, description)`: Sends invitation email to buyer
  - Includes signup link with token
  - Includes sector name and description
  - Async operation, errors logged but don't fail API response

---

## 14. Configuration

### Environment Variables (.env)

| Variable | Description | Example |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://user:pass@localhost:5432/dbname` |
| `PORT` | Server port | `3000` |
| `JWT_SECRET` | JWT signing secret | `your-secret-key` |
| `SMTP_HOST` | SMTP server host | `smtp.gmail.com` |
| `SMTP_PORT` | SMTP server port | `465` |
| `SMTP_USER` | SMTP username | `email@gmail.com` |
| `SMTP_PASS` | SMTP password/app password | `app-password` |
| `SMTP_SECURE` | Use TLS | `true` |

### TypeScript Configuration (tsconfig.json)

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "outDir": "./dist",
    "rootDir": "./src",
    "sourceMap": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules"]
}
```

### Prisma Configuration (prisma.config.ts)

- Schema location: `prisma/schema.prisma`
- Output: `src/generated/prisma`
- Datasource: PostgreSQL

---

## 15. Setup & Installation

### Prerequisites

- Node.js >= 18
- PostgreSQL database
- npm or yarn

### Installation Steps

1. **Clone repository**
   ```bash
   git clone <repository-url>
   cd bizhub
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment**
   ```bash
   cp .env.example .env
   # Edit .env with your database and SMTP settings
   ```

4. **Setup database**
   ```bash
   npm run db:generate   # Generate Prisma client
   npm run db:migrate    # Run migrations
   # OR
   npm run db:push       # Push schema directly (development)
   ```

5. **Start server**
   ```bash
   npm run dev    # Development with hot-reload
   # OR
   npm start      # Production
   ```

6. **Access API**
   - Server runs at `http://localhost:3000`
   - API routes at `http://localhost:3000/api`
   - Prisma Studio at `npm run db:studio`

---

## 16. Development Workflow

### Available Scripts

| Script | Command | Description |
|--------|---------|-------------|
| `start` | `tsx src/server.ts` | Run production server |
| `dev` | `tsx --watch src/server.ts` | Development with hot-reload |
| `db:generate` | `prisma generate` | Generate Prisma client |
| `db:migrate` | `prisma migrate dev` | Run migrations with migration files |
| `db:push` | `prisma db push` | Push schema to database (dev only) |
| `db:studio` | `prisma studio` | Open Prisma Studio GUI |
| `postinstall` | `prisma generate` | Auto-generate Prisma client after npm install |

### Code Organization

- **Controllers**: Handle HTTP request/response, validate input
- **Services**: Business logic, database operations
- **Routes**: URL routing, middleware composition
- **Middleware**: Authentication, authorization
- **Validation**: Zod schemas for input validation
- **Utils**: Helper functions (email, etc.)

### Adding New Features

1. Define database model in `prisma/schema.prisma`
2. Run `npm run db:generate` and `npm run db:migrate`
3. Create validation schema in `src/validation/schemas.ts`
4. Create service in `src/services/`
5. Create controller in `src/controllers/`
6. Create routes in `src/routes/`
7. Register routes in `src/routes/index.ts`

---

## 17. Security Considerations

### Implemented Security Measures

1. **Password Hashing**: bcryptjs with 10 salt rounds
2. **JWT Authentication**: Token-based auth with 7-day expiration
3. **Role-Based Access Control**: Middleware enforces role restrictions
4. **Input Validation**: Zod schemas validate all user input
5. **Password Stripping**: Passwords excluded from API responses
6. **Secure Invite Tokens**: 64-char hex tokens with expiration
7. **Database Constraints**: Unique constraints prevent duplicates
8. **Cascade Deletes**: Proper referential integrity

### Security Recommendations

1. **Change JWT_SECRET**: Use a strong, unique secret in production
2. **Rate Limiting**: Implement rate limiting on auth endpoints
3. **HTTPS**: Use HTTPS in production
4. **Input Sanitization**: Add XSS sanitization middleware
5. **Error Handling**: Implement global error handler (currently per-controller)
6. **Logging**: Replace console.log with structured logging
7. **CORS**: Configure CORS for production domains
8. **Helmet**: Add security headers middleware

---

## 18. Known Limitations

### Current Limitations

1. **No Test Framework**: No automated tests configured
2. **No README.md**: Documentation only in API_DOCS.md
3. **No Global Error Handler**: Errors handled per-controller
4. **No Input Sanitization**: Beyond Zod validation, no XSS protection
5. **No Rate Limiting**: API endpoints unprotected from abuse
6. **No Logging Framework**: Only console.log used
7. **URL-Based Photos**: No file upload handling, only URL storage
8. **Simulated Payments**: No real payment gateway integration
9. **No Email Templates**: Invitation emails are hardcoded
10. **No Pagination**: List endpoints return all records
11. **No Search/Filtering**: Limited filtering on list endpoints
12. **No Soft Deletes**: All deletes are permanent
13. **No Audit Trail**: No tracking of who changed what
14. **No Webhook Support**: No external integrations
15. **No API Versioning**: Single API version

### Potential Enhancements

1. Add file upload support for photos (S3, etc.)
2. Implement real payment gateway (Stripe, etc.)
3. Add email templates with HTML rendering
4. Implement pagination and advanced filtering
5. Add soft deletes with recovery
6. Implement audit logging
7. Add WebSocket support for real-time notifications
8. Implement API versioning
9. Add caching layer (Redis)
10. Implement request logging (Winston, Morgan)
11. Add rate limiting (express-rate-limit)
12. Implement CORS configuration
13. Add security headers (helmet)
14. Implement OpenAPI/Swagger documentation
15. Add comprehensive test suite

---

## Appendix A: Entity Relationship Diagram

```
Sector (1) ────< (N) Tenant (1) ────< (N) Staff
   │                                    │
   │                                    ├───< (N) CarAppraisal >──── AppraisalPhoto
   │                                    │              │
   │                                    │              └───< (N) AppraisalOffer >──── OfferRevision
   │                                    │              │              │
   │                                    │              │              └─── (1) CarPurchase
   │                                    │              │
   │                                    │              └─── (1) CarPurchase
   │                                    │
   │                                    ├───< (N) BuyerInvitation
   │                                    │
   │                                    └───< (N) Notification
   │
   └───< (N) Buyer (1) ────< (N) AppraisalOffer
               │                       │
               ├───< (N) CarPurchase   │
               │                       └───< (N) OfferRevision
               ├───< (N) Notification
               │
               └───< (N) BuyerStaffAssignment >─── (N) Staff
```

---

## Appendix B: Status Flow Diagrams

### Appraisal Status Flow

```
pending ──> distributed ──> reviewed ──> completed
  │                              │
  └── (photos being uploaded)    └── (car sold)
```

### Offer Status Flow

```
pending ──> accepted ──> purchase created
   │           │
   │           └──> declined
   │
   └── (can be revised multiple times)
```

### Invitation Status Flow

```
PENDING ──> ACCEPTED (buyer signs up)
   │
   └──> EXPIRED (48 hours passed)
```

### Subscription Status Flow

```
trialling ──> active ──> expired
```

---

## Appendix C: Role Permission Matrix

| Action | Tenant | Staff | Buyer |
|--------|--------|-------|-------|
| Login | ✓ | ✓ | ✓ |
| Create Appraisal | ✓ | ✓ | ✗ |
| View Appraisals | ✓ | ✓ | ✓ (sector only) |
| Update Appraisal | ✓ | ✓ | ✗ |
| Add Photos | ✓ | ✓ | ✗ |
| Place Offer | ✓ | ✓ | ✓ |
| Revise Offer | ✓ | ✓ | ✓ |
| Accept/Decline Offer | ✓ | ✗ | ✗ |
| Create Purchase | ✓ | ✗ | ✓ |
| View Offers | ✓ | ✗ | ✓ (own only) |
| View Purchases | ✓ | ✗ | ✓ (own only) |
| Invite Buyers | ✓ | ✗ | ✗ |
| Manage Staff | ✓ | ✗ | ✗ |
| View Staff | ✓ | ✗ | ✗ |
| Update Subscription | ✓ | ✗ | ✗ |
| Pay Subscription | ✓ | ✗ | ✗ |
| Create Sector | ✗ | ✗ | ✗ (platform admin) |
| View Sectors | ✓ | ✓ | ✓ |

---

*Documentation generated on 2026-04-01*
*Project Version: 1.0.0*
