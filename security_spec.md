# Security Specification: HPV DNA Test Screening System

## 1. Data Invariants
1. **Screening Records (`/screenings/{screeningId}`)**:
   - Every record MUST pass `isValidScreening(incoming())` with strict key whitelisting (`hasAll` + `hasOnly`), type validation, and `.size()` caps on every string.
   - `nationalId` MUST be exactly 13 numeric digits (`^[0-9]{13}$`).
   - `createdAt` and `updatedAt` MUST equal `request.time` on creation; `createdAt` and `submittedByUid` are immutable on update.
   - Unauthenticated intake submissions (`request.auth == null`) are restricted to `create` ONLY with `submittedByUid == ''`, `staffStatus == 'pending'`, and empty staff signature fields. Unauthenticated users can NEVER `get`, `list`, `update`, or `delete` any screening record (zero PII exposure).
   - Authenticated non-admin users can only `get`, `list`, or `update` (non-terminal fields) records where `resource.data.submittedByUid == request.auth.uid`.
   - Only verified clinic staff/admins (`isAdmin()`) can list all screenings, update staff fields (`authenCode`, `hn`, `staffStatus`, `staffSignatureStrokes`), or delete records.
2. **Clinic Settings (`/settings/clinic`)**:
   - Only the single `clinic` document ID is readable (`get`) for public display of clinic name and QR code URLs (zero PII).
   - Only verified admins (`isAdmin()`) can create or update `/settings/clinic`, with `updatedAt == request.time` and `updatedBy == request.auth.token.email`.
3. **Staff Directory (`/staff/{staffUid}`)**:
   - Only verified admins (`isAdmin()`) can create, update, delete, or list staff records. A signed-in verified user can `get` only their own `/staff/{uid}` doc.

## 2. Dirty Dozen Adversarial Payloads
1. **Unauthenticated PII Read**: Unauthenticated `get` or `list` on `/screenings` -> `PERMISSION_DENIED`.
2. **Cross-User PII Read**: Non-admin authenticated user attempts `get` on another user's `/screenings/{id}` -> `PERMISSION_DENIED`.
3. **Unauthenticated Staff Forgery**: Unauthenticated `create` on `/screenings/{id}` with `staffStatus: "sent_to_lab"` or non-empty `staffSignatureStrokes` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: `create` on `/screenings/{id}` including an extra ghost key `isAdminApproved: true` -> `PERMISSION_DENIED`.
5. **Invalid Thai National ID**: `create` on `/screenings/{id}` with `nationalId: "12345"` or `"123456789012a"` -> `PERMISSION_DENIED`.
6. **Client Timestamp Spoofing**: `create` on `/screenings/{id}` with custom past `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
7. **Immutable Field Mutation**: `update` on `/screenings/{id}` changing `createdAt` or `submittedByUid` -> `PERMISSION_DENIED`.
8. **Terminal State Bypass**: Non-admin user attempts to `update` a record whose `staffStatus == "sent_to_lab"` -> `PERMISSION_DENIED`.
9. **Signature Payload Exhaustion**: `create` with `patientSignatureStrokes` exceeding 8000 characters -> `PERMISSION_DENIED`.
10. **Path ID Poisoning**: `create` at `/screenings/invalid$id..` -> `PERMISSION_DENIED`.
11. **Unverified Email Admin Spoof**: User with `email_verified: false` attempting admin operations -> `PERMISSION_DENIED`.
12. **Unauthorized Clinic Settings Tampering**: Non-admin user attempting to overwrite `/settings/clinic` QR URLs -> `PERMISSION_DENIED`.
13. **Orphaned Notification Spam**: Unauthenticated user creating `/notifications/{id}` without atomically creating a matching `/screenings/{screeningId}` in the same batch -> `PERMISSION_DENIED`.
14. **Notification PII Read Leak**: Unauthenticated or non-admin user attempting `get` or `list` on `/notifications` -> `PERMISSION_DENIED`.
15. **Notification Immutability Tampering**: Admin updating `customerName` or `screeningId` on an existing notification instead of only `isRead` / `readBy` -> `PERMISSION_DENIED`.
16. **Admin Notification Settings Leak**: Unauthenticated or non-admin user reading or writing `/adminSettings/notifications` -> `PERMISSION_DENIED`.

## 3. Additional Data Invariants (Notifications)
4. **Team Notifications (`/notifications/{notificationId}`)**:
   - Strictly `isAdmin()` for `get`, `list`, `update`, and `delete`.
   - `create` MUST pass `isValidNotification(incoming())`, enforce `isRead == false`, `readBy == ''`, `createdAt == request.time`, and atomically verify the referenced `/screenings/{screeningId}` exists after the batch via `existsAfter` / `getAfter` with matching `customerName`, `collectionMethod`, and `highRiskFlag` for non-admin/public submissions.
   - `update` allows only `isRead` and `readBy` mutations while keeping all event metadata immutable.
5. **Notification Settings (`/adminSettings/notifications`)**:
   - Strictly `isAdmin()` for `get`, `create`, and `update` (zero public read, `list` denied, `delete` denied).
   - `updatedAt == request.time` and `updatedBy == request.auth.token.email`.
