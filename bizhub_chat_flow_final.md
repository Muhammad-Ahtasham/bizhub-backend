# BizHub Chat Flow (Final) - Non-Technical Version

This document explains the final chat flow in simple business terms for Admin, Staff, and Buyer.

---

## 1) Purpose

The chat feature helps people inside one BizHub company communicate quickly during daily work.

- Admin can organize communication by creating groups.
- Staff can collaborate with team members and Buyer.
- Buyer can communicate with Admin and Staff.

Chats are for internal communication within the same company account.

---

## 2) Roles and Permissions

### Admin

- Can create group chats.
- Can name groups however needed (example: "Morning Shift Team", "Used Cars Team", etc.).
- Can add or remove staff in groups.
- Can approve or reject staff requests to create new group chats.
- Can join and participate in all groups if needed.

### Staff

- Can send direct messages.
- Can participate in groups they are added to.
- Can request to create a new group chat.
- Group is only created after Admin approval.

### Buyer

- Can send direct messages where allowed.
- Can participate in groups where added by Admin.
- Buyer does not control group creation.

---

## 3) Group Chat Rules (Final Decision)

1. Groups are not fixed by modules (no separate required groups like "appraisal-only group").
2. Admin has full freedom to create groups and name them as needed.
3. Staff can request a new group, but Admin approval is required before that group becomes active.
4. Admin decides final members of each group.

---

## 4) Daily User Experience

### A) Direct Chat

- User opens chat and selects a person.
- Sends message or file.
- Receiver sees the message in real time (or when they return online).

### B) Group Chat

- Admin creates a group and adds staff/buyer.
- Members can chat in that group.
- Group name is based on business need, chosen by Admin.

### C) Staff Group Request Flow

1. Staff submits a request: "Need a new group for X purpose."
2. Admin reviews request.
3. If approved, Admin creates group and adds members.
4. If rejected, group is not created.

---

## 5) Notification Behavior

- New chat messages should show in-app notification/badge.
- Unread counts should appear in chat list.
- When user opens a chat, those messages become read.

---

## 6) Company Privacy Rule

Users should only communicate with people inside their own company account.

- Staff from one company cannot see groups/chats from another company.
- Buyer only sees chats/groups they are part of in that company.
- Admin controls membership and visibility within the company.

---

## 7) Files and Media in Chat

Users can share files inside chat.

- Example: images, PDFs, documents.
- File opens/downloads from chat when clicked.
- Access should remain private to allowed users.

---

## 8) Recommended Rollout

### Phase 1
- Direct chat
- Admin-created groups
- Staff request -> Admin approval for new groups
- Unread badges and in-app alerts

### Phase 2
- Better search/filter
- File previews

### Phase 3
- Optional push notifications (mobile/browser)

---

## 9) Final Confirmation Summary

This is the approved chat direction:

- Admin creates and names groups freely.
- Staff can request group creation, but only Admin can approve and finalize it.
- Groups are business-driven, not forced by feature modules.
- Chat remains internal to each company account.

---

## 10) Chat API List (Testing Reference)

Base URL:

- `http://localhost:3000/api/chat`
- All APIs require `Authorization: Bearer {{token}}`
- Staff must have `CHAT` in `accessible_features`

### A) Direct Chat APIs

1. **List chat users**
   - `GET http://localhost:3000/api/chat/users`
   - Returns users in the same company that current user can chat with.

2. **List contact inbox**
   - `GET http://localhost:3000/api/chat/contacts`
   - Returns users you already chatted with + last message + unread count.

3. **Get unread direct count**
   - `GET http://localhost:3000/api/chat/unread`
   - Returns total unread direct messages for logged-in user.

4. **Send direct message (text/file metadata)**
   - `POST http://localhost:3000/api/chat/direct`
   - Sends direct message to one user.
   - Validates role and user ID match in same company.

5. **Get direct conversation**
   - `GET http://localhost:3000/api/chat/direct/{{contact_user_id}}?limit=20&skip=0`
   - Returns direct message history with that contact.

6. **Mark direct conversation as read**
   - `POST http://localhost:3000/api/chat/direct/{{contact_user_id}}/read`
   - Marks incoming messages from that contact as read.

7. **Upload chat file**
   - `POST http://localhost:3000/api/chat/upload`
   - `form-data` with key `file`
   - Returns `file_url`, `file_name`, `file_type`, `file_size` for sending as file message.

### B) Group Request APIs (Staff -> Admin)

8. **Staff create group request**
   - `POST http://localhost:3000/api/chat/group-requests`
   - Staff requests a new group with purpose and requested members.

9. **Admin list all group requests**
   - `GET http://localhost:3000/api/chat/group-requests`
   - Optional filter: `?status=PENDING|APPROVED|REJECTED`

10. **Staff list own requests**
    - `GET http://localhost:3000/api/chat/group-requests/mine`
    - Shows request status for that staff user.

11. **Admin review group request**
    - `POST http://localhost:3000/api/chat/group-requests/{{request_id}}/review`
    - Approve or reject request.
    - On approval, group is created and requester is auto-added.

### C) Group Management APIs

12. **Admin create group**
    - `POST http://localhost:3000/api/chat/groups`
    - Creates new group (name must be unique in same company).
    - Creator and tenant admin are auto-added.

13. **List groups**
    - `GET http://localhost:3000/api/chat/groups`
    - Tenant: all groups in company.
    - Staff/Buyer: only groups where they are members.

14. **Get one group**
    - `GET http://localhost:3000/api/chat/groups/{{group_id}}`
    - Returns group details + member list.

15. **Admin rename group**
    - `PATCH http://localhost:3000/api/chat/groups/{{group_id}}`
    - Updates group name (also checks unique name in company).

16. **Admin delete group**
    - `DELETE http://localhost:3000/api/chat/groups/{{group_id}}`
    - Deletes group and its related group messages.

17. **Admin add members**
    - `POST http://localhost:3000/api/chat/groups/{{group_id}}/members`
    - Adds staff/buyer/tenant members from same company.
    - Rejects role mismatch and cross-tenant users.

18. **Admin remove member**
    - `DELETE http://localhost:3000/api/chat/groups/{{group_id}}/members/{{member_user_id}}`
    - Removes member by `user_id` (not member row `id`).
    - Returns clear error if user is not in group.

### D) Group Messaging APIs

19. **Send group message**
    - `POST http://localhost:3000/api/chat/groups/{{group_id}}/messages`
    - Sends text or file message in group (members only).

20. **Get group messages**
    - `GET http://localhost:3000/api/chat/groups/{{group_id}}/messages?limit=20&skip=0`
    - Returns group chat history with read markers.

21. **Mark group messages as read**
    - `POST http://localhost:3000/api/chat/groups/{{group_id}}/read`
    - Marks unread group messages as read for current user.
