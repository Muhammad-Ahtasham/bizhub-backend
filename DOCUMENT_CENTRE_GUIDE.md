# 📂 Document Centre Module — Master Documentation

This document provides a complete technical and functional walkthrough of the **Document Centre** module in the BizHub platform.

---

## 🏗️ 1. Module Architecture

The Document Centre follows a hierarchical structure with infinite nesting support:

**Folders** ⇄ **Sub-Folders** ⇄ **Files**

- **Folder**: A container for files and other folders.
- **File**: Individual documents (PDF, JPG, PNG, etc.) stored in AWS S3.
- **Internal Share**: Permissions for logged-in Staff members.
- **External Share**: Non-JWT token access for guest users.

---

## 🔒 2. Security & Isolation

### Multi-Tenancy
Every request is filtered by `tenant_id`. You cannot see folders or files belonging to another company (Tenant).

### Mock Mode (For Testing)
If AWS S3 is not configured in your `.env`, the system will generate a **Mock URL**. This allows you to test the entire logic (Creation, Deletion, Sharing) without an AWS account.

---

## 🚀 3. API Endpoint Reference (Postman Guide)

Use `http://localhost:3000/api/documents` as your base URL.

### 📁 A. Folder Operations

#### 1. Create a Folder
*   **Method**: `POST`
*   **URL**: `{{baseUrl}}/api/documents/folders`
*   **Role**: Admin
*   **Postman Body (JSON)**:
    ```json
    {
        "name": "HR Policies",
        "parent_id": null
    }
    ```
*   **Description**: Creates a new top-level folder. To create a sub-folder, pass the ID of the parent in `parent_id`.

#### 2. List Folders (Dashboard)
*   **Method**: `GET`
*   **URL**: `{{baseUrl}}/api/documents/folders`
*   **Query Params**: `parentId` (Optional - UUID)
*   **Description**: Returns a list of all folders at the specified level. If no `parentId` is provided, it returns top-level folders.

#### 3. Get Folder Contents (Full View)
*   **Method**: `GET`
*   **URL**: `{{baseUrl}}/api/documents/folders/:folderId`
*   **Description**: Returns the folder details, including all its **sub-folders** and all **files** inside it.

#### 4. Rename Folder
*   **Method**: `PATCH`
*   **URL**: `{{baseUrl}}/api/documents/folders/:folderId`
*   **Postman Body (JSON)**:
    ```json
    {
        "name": "Updated Policies 2024"
    }
    ```

#### 5. Delete Folder (Hard Delete)
*   **Method**: `DELETE`
*   **URL**: `{{baseUrl}}/api/documents/folders/:folderId`
*   **Description**: Recursively deletes the folder, all its sub-folders, all its files, and the corresponding AWS S3 objects.

---

### 📄 B. File Operations

#### 6. Upload Single File
*   **Method**: `POST`
*   **URL**: `{{baseUrl}}/api/documents/folders/:folderId/files`
*   **Body Type**: `form-data`
*   **Fields**:
    *   `file`: (File) Select any document from your PC.
    *   `name`: (Text - Optional) Custom display name.
*   **Description**: Uploads a document to a specific folder.

#### 7. Recursive Folder Upload
*   **Method**: `POST`
*   **URL**: `{{baseUrl}}/api/documents/folders/:folderId/upload-folder`
*   **Body Type**: `form-data`
*   **Fields**:
    *   `files`: (Files - Array) Select multiple files.
    *   `paths`: (Text - Array) The relative paths (e.g., `Docs/A.pdf`, `Docs/Images/B.png`).
*   **Description**: Recreates a local folder structure in the cloud.

#### 8. Download Folder as ZIP
*   **Method**: `GET`
*   **URL**: `{{baseUrl}}/api/documents/folders/:folderId/download`
*   **Description**: Generates a ZIP file containing the entire folder hierarchy and streams it to the user.

#### 9. Delete File
*   **Method**: `DELETE`
*   **URL**: `{{baseUrl}}/api/documents/files/:fileId`
*   **Description**: Deletes the file from the database and AWS S3.

---

### 🤝 C. Sharing & Permissions

#### 10. Share Internally with Staff
*   **Method**: `POST`
*   **URL**: `{{baseUrl}}/api/documents/share/internal/:type/:id`
    *   `:type`: `folder` or `file`
*   **Postman Body (JSON)**:
    ```json
    {
        "staff_ids": ["uuid-of-staff-1", "uuid-of-staff-2"]
    }
    ```
*   **Description**: Grants specific staff members access to view this item.

#### 11. Create External Share Link
*   **Method**: `POST`
*   **URL**: `{{baseUrl}}/api/documents/share/external/:type/:id`
    *   `:type`: `folder` or `file`
*   **Postman Body (JSON)**:
    ```json
    {
        "emails": ["client@partner.com", "manager@external.com"]
    }
    ```
*   **Description**: Generates a unique secure token for guest access. The response will contain a `token` you can use in the next API.

#### 12. View Shared Item (Guest Access)
*   **Method**: `GET`
*   **URL**: `{{baseUrl}}/api/documents/external/:token`
*   **Auth**: **None** (Public Access via Token)
*   **Description**: Allows a client/guest to see the shared folder/file without logging into the portal.

---

## 🛠️ 4. Technical Troubleshooting

### Data Isolation
All Document Centre queries are filtered by `tenant_id` via the `resolveTenantId` middleware. If you try to access a `folderId` belonging to another company, you will receive a `404 Not Found`.

### S3 Path Conventions
- **Files**: `tenants/{tenantId}/documents/folders/{folderId}/{filename}`

---

**Last Updated**: April 2024  
**Module Developer**: Antigravity AI
