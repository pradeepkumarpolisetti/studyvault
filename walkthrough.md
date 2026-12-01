# Security Summary & QA Walkthrough

## Security Audit Scope
Completed full review of `server.ts`, `src/server/*`, `src/contexts/*`, `src/pages/*`, `src/components/*`, `firestore.rules`, `storage.rules`, `package.json`, and `.gitignore`.

## Key Controls Verified
- **Server-Side Secrets**: `GEMINI_API_KEY` is accessed exclusively in `src/server/geminiAssistant.ts` on Node.js and never referenced or bundled in `src/` client code (`VITE_*` variables contain no secrets).
- **Authentication & Authorization**:
  - `POST /api/pdfs/inspect` enforces Firebase ID token verification (`verifyBearerFirebaseToken`) and requires `email_verified === true`.
  - `firestore.rules` enforces default-deny, `isVerifiedUser()`, `uploaderUid == request.auth.uid`, immutable file metadata fields on owner updates, deterministic 1-per-user feedback IDs (`${resourceId}__${uid}`), private `reports` readable only by `reporterUid` or admins, and owner/admin isolation for `users/{uid}`.
  - `storage.rules` enforces path-scoped uploads (`/resources/{uploaderUid}/{resourceId}/{fileName}`), `email_verified == true`, `application/pdf` content type, and `<= 15 MB` size limit.
- **File Validation & PII Screening**:
  - `inspectPdfBuffer` validates non-empty payload, `<= 15 MB` size, `%PDF-` signature, and scans extracted text for emails, phone numbers, and ID/roll patterns before returning `piiBlocked` without raw PII values.
- **Prompt Injection Defense**:
  - `askGroundedStudyAssistant` escapes `<` and `>` delimiters inside untrusted excerpt metadata and body text before wrapping in `<untrusted_reference_excerpt>` blocks, instructs Gemini to treat excerpts as passive untrusted reference data, and filters returned citations against verified `(resourceId, pageNumber)` pairs.

## Vulnerabilities / Bugs Fixed During QA
1. **XML Delimiter Breakout Hardening (`src/server/geminiAssistant.ts`)**: Escaped `<` and `>` inside untrusted PDF chunk text/title/subject so uploaded document text cannot prematurely close `<untrusted_reference_excerpt>` tags.
2. **Concurrent Duplicate Error Parsing (`src/contexts/VaultDataContext.tsx`)**: Replaced fragile `split(':')` error encoding (which broke when existing academic titles contained colons) with structured `CONCURRENT_DUPLICATE_JSON:` serialization.
3. **PDF Parser Cleanup (`src/server/pdfInspector.ts`)**: Moved `loadingTask.destroy()` into a `finally` block so invalid or oversized-page-count PDFs never leak worker state.
4. **Safe Response Parsing (`src/contexts/VaultDataContext.tsx`, `src/pages/AssistantPage.tsx`)**: Switched from raw `.json()` calls to `.text()` + `try/catch JSON.parse` so non-JSON proxy/payload errors (e.g., HTTP 413) produce clear error messages.
5. **UI State & Ownership Polish (`src/App.tsx`, `src/components/ResourceDetailModal.tsx`, `src/pages/LibraryPage.tsx`, `src/pages/AssistantPage.tsx`)**: Synced open modal state with live Firestore updates, added inline delete confirmation + error handling in `My Library` and modal, added orphaned bookmark removal, fixed `__all_uploaded__` assistant scope isolation, and added JSON 404 handling for unmatched `/api/*` routes.

## Dependency Audit (`bun audit`)
- Audited lockfile via `bun audit`: 2 advisories reported on transitive `@grpc/grpc-js` (`1.9.16`, `1.14.7`) via `firebase > @firebase/firestore-compat` and `firebase-admin > @google-cloud/firestore`. Neither code path is invoked at runtime (client uses modular `firebase/firestore` Web SDK; server uses only `firebase-admin/auth` for `verifyIdToken`).
- Removed unused `motion` dependency from `package.json`.

## PoC Verification
- Verified `GET /api/health` returns `200 OK` with demo resource count.
- Verified `GET /api/demo-pdfs/demo_cse_os_sync` returns valid `application/pdf` starting with `%PDF-1.4` and stamped `DEMO SAMPLE - NOT AN OFFICIAL QUESTION PAPER`.
- Verified `POST /api/pdfs/inspect` rejects unauthenticated calls with `401 Unauthorized`.
- Verified `inspectPdfBuffer` accepts clean PDFs, returns `no_text_ocr_needed` on image/empty-text PDFs, rejects invalid file signatures, and blocks PDFs containing email/phone/ID strings without returning raw PII values.
- Verified `POST /api/assistant/ask` answers grounded study questions with verified citations, returns `sufficientInfo: false` for unrelated questions, and ignores prompt-injection instructions embedded inside untrusted excerpts.
