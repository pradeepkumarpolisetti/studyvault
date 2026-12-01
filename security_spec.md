# StudyVault Firestore Security Specification (MVP)

## 1. Data Invariants
1. **Owner-Only PII Isolation**: Student profile documents at `/users/{userId}` are readable/writable only by `userId` or a verified admin.
2. **Approved Public Resources**: Public visitors may read `/resources` and `/documentChunks` ONLY where `status == 'approved'`.
3. **Atomic SHA-256 Deduplication**: `/resourceHashes/{sha256Hash}` requires `sha256Hash` as its document ID and `existsAfter(/resources/$(resourceId))`, and `/resources/{resourceId}` requires `existsAfter(/resourceHashes/$(sha256Hash))` on create.
4. **One Rating Per User Per Resource**: `/feedback/{feedbackId}` requires `feedbackId == resourceId + '__' + request.auth.uid` on create, preventing duplicate ratings while allowing users to update or delete their own rating.
5. **Private Moderation Reports**: `/reports/{reportId}` restricts `get` and `list` strictly to `reporterUid == request.auth.uid` or `isAdmin()`. No public list queries are permitted.
6. **Verified Auth & Ownership**: All mutations require verified Google Sign-In (`email_verified == true`), and updates/deletes on resources, feedback, and chunks verify `uploaderUid`/`authorUid == request.auth.uid` (or `isAdmin()`).

## 2. Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated write to `/resources`, `/feedback`, `/reports`, or `/documentChunks`.
2. Spoofed `uploaderUid` on `/resources` or `/documentChunks`.
3. Creating `/resources/{id}` without matching `/resourceHashes/{sha256Hash}` in the same transaction.
4. Creating `/resources/{id}` with `fileSizeBytes > 15728640` (15 MB) or `fileMimeType != 'application/pdf'`.
5. Creating `/resources/{id}` with `storagePath` pointing to another user's directory.
6. Creating `/feedback/{randomId}` not matching `${resourceId}__${uid}` to spam multiple ratings.
7. Updating someone else's resource or feedback.
8. Reading `/reports` submitted by another user.
9. Creating `/resources` with `piiScanStatus != 'passed'` or `isDemo == true`.
10. Injecting shadow fields (`isAdmin: true`) into `/users/{uid}` or `/resources/{id}`.
11. Unbounded `keywords` array (>20 items) on `/documentChunks`.
12. Client-forged `createdAt`/`updatedAt` timestamps not matching `request.time`.
