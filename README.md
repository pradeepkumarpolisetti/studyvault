# StudyVault

StudyVault is a student-powered academic resource platform built to help engineering students discover, share, and understand study materials in one organized place instead of scattered WhatsApp groups and random drives.

It focuses strictly on student-created and academic preparation materials:
- **Class Notes**
- **Solved Questions & Solutions**
- **Previous-Year Question Papers (PYQs)**
- **Study Guides**
- **Assignments**

*(Textbooks and commercial workbooks are excluded.)*

---

## Key Features

1. **Structured Academic Catalog & Filtering**
   - Browse and filter resources by **College** (demo campus structure), **Branch** (`CSE`, `CSE (AI & ML)`, `CSE (AI & DS)`, `Information Technology`, `ECE`, `EEE`, `Mechanical Engineering`, `Civil Engineering`), **Specialization**, **Academic Year** (`Year 1`–`Year 4`), **Semester** (`Semester 1`–`Semester 8`), **Subject**, and **Category**.
   - Search by title, subject, description, or keywords, and sort by **Newest** or **Highest-rated**.
   - Clear separation between preloaded `DEMO CONTENT` samples (`DEMO SAMPLE — NOT AN OFFICIAL QUESTION PAPER`) and real student uploads stored in Firestore.

2. **Real PDF Upload, SHA-256 Duplicate Detection & PII Screening**
   - Accepts PDF files only (up to **15 MB**), validated on both client and server (`%PDF-` magic header check).
   - Preserves original PDFs cleanly without converting pages into images or zipping.
   - **SHA-256 Exact Duplicate Detection**: Computes file hashes on client and server and enforces uniqueness atomically via Firestore `resourceHashes` transactions.
   - **Automated Personal Information Screening**: Scans extracted PDF text on the server for emails, phone numbers, and common identity/roll numbers before upload to Firebase Storage. Publication is blocked if likely PII is detected, showing only category, count, and page numbers (never raw sensitive values).

3. **Firebase Authentication, Bookmarks, Ratings & Private Moderation**
   - Google Sign-In via Firebase Auth (`signInWithPopup`).
   - Visitors can explore approved resources and preview/download PDFs; authenticated verified users can upload, save bookmarks (`My Library`), manage their own uploads (edit metadata / delete), rate and review (1 editable review per user per resource), and submit private reports (`reports` collection visible only to the reporter and admins).

4. **Retrieval-Grounded AI Study Assistant (Server-Side Gemini)**
   - Extracts page-numbered text chunks (`pdfjs-dist`) on upload and stores approved chunks in Firestore `documentChunks`.
   - Scores and selects the top keyword-matched excerpts for the selected scope and sends only those excerpts to Gemini (`@google/genai` via `POST /api/assistant/ask`) on the server.
   - Treats PDF text strictly as untrusted reference excerpts, separates direct statements from inferred explanations, declines honestly when excerpts lack evidence, and provides clickable source citations with verified page numbers.

---

## Architecture Overview

- **Frontend (`src/`)**: React 19 + TypeScript SPA built with Vite 8 and Tailwind CSS v4.
  - `src/contexts/AuthContext.tsx`: Firebase Google Auth & `/users/{uid}` profile sync.
  - `src/contexts/VaultDataContext.tsx`: Real-time Firestore listeners (`resources`, `feedback`, `documentChunks`, user `savedResources`, private `reports`) + Storage upload pipeline + SHA-256 transaction lock.
  - `src/pages/*` & `src/components/*`: Home, Explore, Upload, AI Study Assistant, My Library, and Resource Detail Modal (inline PDF reader, ratings, edit/delete, private reporting).
- **Backend (`server.ts` & `src/server/*`)**: Express server running Vite middleware in development and serving `dist/` in production.
  - `POST /api/pdfs/inspect`: Authenticated (`firebase-admin` `verifyIdToken`) PDF validation, SHA-256 digest, `pdfjs-dist` text extraction, PII screening, and chunk generation.
  - `POST /api/assistant/ask`: Keyword-matched excerpt retrieval + server-side Gemini grounded Q&A (`GEMINI_API_KEY` stays strictly on the server).
  - `GET /api/demo-pdfs/:resourceId`: Pure Node PDF 1.4 generator serving readable, watermarked sample PDFs for all preloaded `DEMO CONTENT` items.
  - `GET /api/health`: Server health endpoint.

---

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide React
- **Backend Runtime**: Node.js (v22+) with Express 4 and `tsx` (dev) / native `node server.ts` (prod)
- **AI**: Google Gemini API via `@google/genai` (server-side only)
- **PDF Processing**: `pdfjs-dist` (server-side text extraction) + custom Node PDF 1.4 generator for demo sample PDFs
- **Auth, Database & Storage**: Firebase Authentication (Google Sign-In), Cloud Firestore (`firestore.rules`), Firebase Storage (`storage.rules`), `firebase-admin` (Bearer token verification)

---

## Setup & Deployment Instructions

### 1. Environment & Secrets
- **Never commit `.env`, service account JSON files, or API keys.**
- Copy `.env.example` if running outside AI Studio locally and set:
  - `GEMINI_API_KEY`: Your Gemini API key (configured via **Settings > Secrets** in Google AI Studio).
  - `APP_URL`: Application URL (automatically injected by AI Studio in Cloud Run).
- `firebase-applet-config.json` contains public Firebase Web SDK identifiers (not server secrets). Keep `firestore.rules` and `storage.rules` configured in your Firebase project.

### 2. Firebase Services Configuration
1. **Authentication**: Ensure **Google** sign-in provider is enabled in Firebase Authentication > Sign-in method, and your preview/production domain is added under **Authorized domains**.
2. **Cloud Firestore**: Rules are defined in `firestore.rules` and linted with `@firebase/eslint-plugin-security-rules`:
   ```bash
   npx eslint firestore.rules
   ```
3. **Firebase Storage (Manual Firebase Console Step)**:
   - Open your Firebase Console (`virtual-conquest-p4cnq`) > **Storage** and click **Get Started** to activate the default Cloud Storage bucket (`virtual-conquest-p4cnq.firebasestorage.app`).
   - Copy the contents of `storage.rules` into **Storage > Rules** and click **Publish**.
   - *(Until Storage is activated and `storage.rules` are published, PDF file uploads to Firebase Storage will return a permission/bucket error.)*

### 3. Local / Production Commands
```bash
# Run development server (Express + Vite middleware on port 3000)
npm run dev

# Type-check TypeScript
npm run lint

# Build frontend bundle for production
npm run build

# Start production server on port 3000
NODE_ENV=production npm start
```

### 4. Demo Walkthrough for Judges
1. **Home**: View the `DEMO CONTENT` notice, search bar, 5 allowed academic categories, and branch quick-filters.
2. **Explore & Preview**: Filter by branch/semester/category, open any demo resource, preview the generated `DEMO SAMPLE — NOT AN OFFICIAL QUESTION PAPER` PDF inline or download it.
3. **Sign In & Upload**: Sign in with Google on **Upload**, submit a clean PDF (<= 15 MB) to see SHA-256 hashing, server PII screening, Storage upload, Firestore persistence, and chunk indexing.
4. **Duplicate & Privacy Checks**:
   - Re-uploading the same PDF is blocked by SHA-256 duplicate detection.
   - Uploading a PDF containing emails, phone numbers, or ID/roll numbers is blocked before public publication without leaking sensitive values.
5. **AI Study Assistant**: Ask a question scoped to an uploaded PDF or demo resource, inspect the direct statements vs. inferred explanation, and click a source citation (`· p.N`) to open the referenced document.
6. **My Library & Reviews**: Rate/update a review on a resource, bookmark items, edit/delete your own upload, and verify private report submission.

### 5. GitHub Sync & Publishing via Google AI Studio
1. Connect your repository in Google AI Studio using **Save to GitHub** / **GitHub integration** (`.gitignore` excludes `.env*`, private keys, `node_modules/`, and `dist/`).
2. In Google AI Studio, verify `GEMINI_API_KEY` is added in **Settings > Secrets**.
3. Use **Deploy / Publish** in Google AI Studio to deploy the full-stack Cloud Run service running `npm run build` and `npm start` (`node server.ts` on port 3000).
4. Add your deployed `.run.app` domain to **Firebase Console > Authentication > Settings > Authorized domains** so Google Sign-In works on the live URL.
