# BizHub Full API Documentation

**Base URL**: `http://localhost:3000/api`

**Authentication**: Most endpoints require a JWT Bearer token. Login first to get a token, then include in all requests:
```
Authorization: Bearer <your-jwt-token>
```

---

## 1. Auth (Public)

### Login
- **URL**: `POST /auth/login`
- **Auth**: None
- **Body**:
  ```json
  {
    "email": "admin@example.com",
    "password": "password123"
  }
  ```
- **Response**:
  ```json
  {
    "message": "Login successful",
    "token": "eyJhbGciOi...",
    "role": "tenant",
    "user": { "id": "uuid", "email": "admin@example.com", "full_name": "Admin" }
  }
  ```
- **Note**: Save the `token` from the response. Use it as `Bearer <token>` in all protected requests.

---

## 2. Sectors (Public)

### Create a Sector
- **URL**: `POST /sectors`
- **Auth**: None
- **Body**:
  ```json
  {
    "name": "Automotive",
    "base_price": 99.99
  }
  ```

### List Sectors
- **URL**: `GET /sectors`
- **Auth**: None

---

## 3. Tenant Registration (Public)

### Register a Tenant (Admin Signup)
- **URL**: `POST /tenants`
- **Auth**: None
- **Body**:
  ```json
  {
    "name": "AutoDeals Pvt Ltd",
    "full_name": "Ahmed Khan",
    "email": "admin@autodeals.com",
    "password": "password123",
    "phone_number": "+92 300 1234567",
    "sector_id": "<sector-uuid>"
  }
  ```

---

## 4. Tenant Dashboard (Requires: Tenant Token)

> All endpoints below require:
> ```
> Authorization: Bearer <tenant-token>
> ```

### Pay for Subscription
- **URL**: `POST /tenants/<tenant-id>/pay`
- **Body**:
  ```json
  { "amount": 100 }
  ```

### Update Subscription Status
- **URL**: `PATCH /tenants/<tenant-id>/subscription`
- **Body**:
  ```json
  { "status": "active" }
  ```

---

## 5. Staff Management (Requires: Tenant Token)

### Add a Staff Member
- **URL**: `POST /tenants/staff`
- **Body**:
  ```json
  {
    "full_name": "John Staff",
    "email": "john@example.com",
    "password": "password123",
    "phone_number": "+123456789",
    "accessible_features": ["TASK_MANAGEMENT", "CHAT", "APPRAISAL_DASHBOARD"]
  }
  ```
- **Available Features**: `TASK_MANAGEMENT`, `MEETING_CALENDAR`, `CHAT`, `TRAINING`, `DOCUMENT_CENTRE`, `E_SIGN`, `HR_MODULE`, `INVOICING`, `XERO`, `SHIFT_CHECK_IN`, `ANNUAL_LEAVE`, `APPRAISAL_DASHBOARD`

### List Staff Members
- **URL**: `GET /tenants/staff`

---

## 6. Secure Invites & Buyer Signup

### Tenant Sends an Invite to a Buyer (Requires: Tenant Token)
- **URL**: `POST /tenants/invites`
- **Body**:
  ```json
  {
    "email": "newbuyer@example.com",
    "description": "Please join my sector to bid on these cars."
  }
  ```
- **Response**: Returns `magic_link` and `raw_token`.

### Validate Invite Token (Public)
- **URL**: `GET /invites/validate/<token>`
- **Auth**: None
- **Response**: Returns email, sector, tenant sender info for frontend prefill.

### Buyer Signup (Public)
- **URL**: `POST /buyer/signup`
- **Auth**: None
- **Body**:
  ```json
  {
    "full_name": "Test Buyer",
    "email": "newbuyer@example.com",
    "password": "mySecurePassword123",
    "phone_number": "+92 321 0000000",
    "token": "<the-long-hex-token-from-invite>"
  }
  ```

---

## 7. Appraisals — Admin/Staff (Requires: Tenant or Staff Token)

### Create an Appraisal
- **URL**: `POST /appraisals`
- **Body** (as Tenant):
  ```json
  {
    "make": "Toyota",
    "model": "Camry",
    "year": 2023,
    "vin": "12345678901234567",
    "engine_number": "ENG-12345",
    "color": "Silver",
    "odometer": 45000,
    "transmission": "AUTOMATIC",
    "condition": "GOOD",
    "service_history": "FULL",
    "keys": 2,
    "known_damage": "Minor scratch on rear bumper",
    "valuation_price": 25000,
    "internal_notes": "Customer wants quick sale"
  }
  ```
- **Required fields**: `make`, `model`, `year`, `engine_number`, `color`
- **Optional fields**: `vin`, `odometer`, `transmission`, `condition`, `service_history`, `keys`, `known_damage`, `valuation_price`, `internal_notes`, `pdf_url`
- **Enum values**:
  - `transmission`: `AUTOMATIC`, `MANUAL`, `CVT`
  - `condition`: `EXCELLENT`, `GOOD`, `FAIR`, `POOR`
  - `service_history`: `FULL`, `PARTIAL`, `NONE`
- **Note**: `tenant_id` is automatically set from your JWT token. No need to pass it.

### Upload Photos to Appraisal
- **URL**: `POST /appraisals/<appraisal-id>/photos`
- **Body**:
  ```json
  { "photos": ["https://img.com/car-front.jpg", "https://img.com/car-back.jpg"] }
  ```

### List All Appraisals
- **URL**: `GET /appraisals`
- **Query Params** (optional): `?tenant_id=<uuid>&status=pending`

### View Single Appraisal
- **URL**: `GET /appraisals/<appraisal-id>`

### Update Appraisal (Status/Price)
- **URL**: `PATCH /appraisals/<appraisal-id>`
- **Body**:
  ```json
  { "status": "completed" }
  ```
  or
  ```json
  { "valuation_price": 25000 }
  ```

### View All Offers for an Appraisal (Admin)
- **URL**: `GET /appraisals/<appraisal-id>/offers`

### View Purchase Details for an Appraisal (Admin)
- **URL**: `GET /appraisals/<appraisal-id>/purchase`

---

## 8. Tenant Bidding & Workflow (Requires: Tenant Token)

### View Sector Appraisals
- **URL**: `GET /tenants/appraisals?sector_id=<sector-uuid>`

### View Single Appraisal
- **URL**: `GET /tenants/appraisals/<appraisal-id>`

### Place an Offer
- **URL**: `POST /tenants/appraisals/<appraisal-id>/offers`
- **Body**:
  ```json
  { "price_offered": 5500 }
  ```

### Revise an Offer
- **URL**: `POST /tenants/offers/<offer-id>/revisions`
- **Body**:
  ```json
  { "price_offered": 5700, "note": "Can go higher" }
  ```

### Submit Purchase (After Offer Accepted)
- **URL**: `POST /tenants/offers/<offer-id>/purchase`
- **Body**:
  ```json
  {
    "full_name": "AutoDeals Pvt Ltd",
    "email": "info@autodeals.com",
    "phone_number": "+92 300 9876543",
    "delivery_address": "Shop 5, Auto Market, Lahore",
    "notes": "Weekday delivery only"
  }
  ```

### View My Offers
- **URL**: `GET /tenants/offers`

### View Single Offer
- **URL**: `GET /tenants/offers/<offer-id>`

### View My Purchases
- **URL**: `GET /tenants/purchases`

### View Single Purchase
- **URL**: `GET /tenants/purchases/<purchase-id>`

---

## 9. Buyer Dashboard (Requires: Buyer Token)

> All endpoints below require:
> ```
> Authorization: Bearer <buyer-token>
> ```

### View Sector Appraisals
- **URL**: `GET /buyer/appraisals?sector_id=<sector-uuid>`

### View Single Appraisal
- **URL**: `GET /buyer/appraisals/<appraisal-id>`

### Place an Offer
- **URL**: `POST /buyer/appraisals/<appraisal-id>/offers`
- **Body**:
  ```json
  { "price_offered": 5000 }
  ```

### Revise an Offer
- **URL**: `POST /buyer/offers/<offer-id>/revisions`
- **Body**:
  ```json
  { "price_offered": 5200, "note": "Revised after inspection" }
  ```

### Submit Purchase (After Offer Accepted)
- **URL**: `POST /buyer/offers/<offer-id>/purchase`
- **Body**:
  ```json
  {
    "full_name": "Ahmed Khan",
    "email": "ahmed@email.com",
    "phone_number": "+92 300 1234567",
    "delivery_address": "House 12, Block B, Faisalabad",
    "notes": "Call before delivery"
  }
  ```

### View My Offers
- **URL**: `GET /buyer/offers`

### View Single Offer
- **URL**: `GET /buyer/offers/<offer-id>`

### View My Purchases
- **URL**: `GET /buyer/purchases`

### View Single Purchase
- **URL**: `GET /buyer/purchases/<purchase-id>`

---

## 10. Admin Offer Management (Requires: Tenant Token)

### Accept or Decline an Offer
- **URL**: `PATCH /offers/<offer-id>/status`
- **Body**:
  ```json
  { "status": "accepted" }
  ```
  or
  ```json
  { "status": "declined" }
  ```

---

## Postman Testing Workflow (Step-by-Step)

Follow these steps in order for a full end-to-end test:

### Step 1: Create a Sector
```
POST http://localhost:3000/api/sectors
Body: { "name": "Automotive", "base_price": 99.99 }
→ Save the sector "id" from the response
```

### Step 2: Register a Tenant
```
POST http://localhost:3000/api/tenants
Body: {
  "name": "AutoDeals Pvt Ltd",
  "full_name": "Admin User",
  "email": "admin@autodeals.com",
  "password": "password123",
  "sector_id": "<sector-id-from-step-1>"
}
→ Save the tenant "id"
```

### Step 3: Login as Tenant
```
POST http://localhost:3000/api/auth/login
Body: { "email": "admin@autodeals.com", "password": "password123" }
→ Save the "token" from the response
→ Use this token as: Authorization: Bearer <token>
```

### Step 4: Pay for Subscription
```
POST http://localhost:3000/api/tenants/<tenant-id>/pay
Headers: Authorization: Bearer <tenant-token>
Body: { "amount": 100 }
```

### Step 5: Add a Staff Member
```
POST http://localhost:3000/api/tenants/staff
Headers: Authorization: Bearer <tenant-token>
Body: {
  "full_name": "John Staff",
  "email": "john@example.com",
  "password": "password123",
  "accessible_features": ["TASK_MANAGEMENT", "CHAT"]
}
```

### Step 6: Invite a Buyer
```
POST http://localhost:3000/api/tenants/invites
Headers: Authorization: Bearer <tenant-token>
Body: { "email": "buyer@example.com", "description": "Join to bid on cars" }
→ Save the "raw_token" from response
```

### Step 7: Buyer Signup
```
POST http://localhost:3000/api/buyer/signup
Body: {
  "full_name": "Test Buyer",
  "email": "buyer@example.com",
  "password": "password123",
  "token": "<raw_token-from-step-6>"
}
```

### Step 8: Login as Buyer
```
POST http://localhost:3000/api/auth/login
Body: { "email": "buyer@example.com", "password": "password123" }
→ Save the buyer "token"
```

### Step 9: Create an Appraisal (as Tenant)
```
POST http://localhost:3000/api/appraisals
Headers: Authorization: Bearer <tenant-token>
Body: {
  "make": "Toyota", "model": "Camry", "year": 2023,
  "engine_number": "ENG-12345", "color": "Silver",
  "odometer": 45000, "transmission": "AUTOMATIC",
  "condition": "GOOD", "service_history": "FULL",
  "keys": 2, "known_damage": "Minor scratch on rear bumper",
  "valuation_price": 25000, "internal_notes": "Customer wants quick sale"
}
→ Save the appraisal "id"
```


### Step 10: Buyer Places an Offer
```
POST http://localhost:3000/api/buyer/appraisals/<appraisal-id>/offers
Headers: Authorization: Bearer <buyer-token>
Body: { "price_offered": 5000 }
→ Save the offer "id"
```

### Step 11: Admin Accepts the Offer
```
PATCH http://localhost:3000/api/offers/<offer-id>/status
Headers: Authorization: Bearer <tenant-token>
Body: { "status": "accepted" }
```

### Step 12: Buyer Completes Purchase
```
POST http://localhost:3000/api/buyer/offers/<offer-id>/purchase
Headers: Authorization: Bearer <buyer-token>
Body: {
  "full_name": "Test Buyer",
  "email": "buyer@example.com",
  "phone_number": "+92 321 0000000",
  "delivery_address": "House 12, Faisalabad",
  "notes": "Call before delivery"
}
```

### Step 13: Admin Marks Appraisal as Completed
```
PATCH http://localhost:3000/api/appraisals/<appraisal-id>
Headers: Authorization: Bearer <tenant-token>
Body: { "status": "completed" }
```
