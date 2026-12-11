# Phase 2 — Architecture (`DermaLens Web`)

> **Status:** Phase 2 **APPROVED** at Gate 2. Proceeding to Phase 3 (Build).

---

## 1. System Topology & Directory Structure

```text
e:\Achivments\MultiModel\dermalens-web\
├── web/                        # Next.js 15 (App Router, TypeScript, Tailwind CSS v4)
│   ├── prisma/
│   │   ├── schema.prisma       # PostgreSQL schema (User, Session, Patient, Analysis, AuditLog, SystemSetting)
│   │   └── seed-admin.ts       # Generates random strong Admin password -> ADMIN_CREDENTIALS.md (gitignored)
│   ├── src/
│   │   ├── app/                # Pages & /api/* Route Handlers
│   │   ├── components/         # DermaLens UI components (exact ui ux + mobile tokens)
│   │   ├── lib/                # auth, argon2id, rate-limit, audit, storage, pdf (@react-pdf/renderer), i18n
│   │   └── middleware.ts       # Session cookie + mustChangePassword gate
│   ├── tests/                  # Vitest unit & API role-isolation tests + Playwright E2E
│   └── Dockerfile
├── inference/                  # Python FastAPI AI Inference Service
│   ├── app/
│   │   ├── main.py             # Lifespan startup model load, GET /health, POST /predict
│   │   ├── preprocess.py       # Exact BitImageProcessorPil (256 shortest-edge bicubic -> 224x224 -> ImageNet norm)
│   │   └── model_loader.py     # Hot-swappable loader reading MODEL_PATH + LABELS_PATH from env (zero code changes)
│   ├── model/                  # Mounted/copied model + labels.json (default: 31-class DINOv2)
│   ├── tests/                  # FastAPI unit tests + >=99% parity test vs PyTorch reference
│   └── Dockerfile
├── storage/                    # Gitignored medical photo storage (never exposed as static public files)
├── docker-compose.yml          # postgres + inference + web
├── .env.example                # Documented env vars (no secrets committed)
└── .gitignore                  # Excludes ADMIN_CREDENTIALS.md, .env, storage/, node_modules/, .next/, .venv/
```

---

## 2. Data Model (`PostgreSQL` + `Prisma`)

| Model | Key Fields | Purpose & Isolation Rules |
|---|---|---|
| `User` | `id`, `email` (unique), `name`, `specialty`, `role` (`DOCTOR` \| `ADMIN`), `passwordHash` (`argon2id`), `isActive`, `mustChangePassword`, `createdAt` | Doctors and Admins. Deactivated users (`isActive=false`) are blocked immediately at login and session check. |
| `Session` | `id`, `userId`, `tokenHash` (SHA-256), `expiresAt`, `createdAt` | Server-side revocable HTTP-only cookie sessions. Logout or account deactivation deletes active sessions. |
| `LoginAttempt` | `id`, `key` (`ip:email`), `count`, `windowStart`, `blockedUntil` | Persistent sliding-window rate limiter (`5` failures in `15 min` → `429 Too Many Requests`). |
| `Patient` | `id`, `mrn` (unique), `fullName`, `age`, `sex`, `skinToneIndex` (`1..6`), `notes`, `isArchived`, `doctorId` → `User` | **Strict ownership:** Doctors only query/mutate rows where `doctorId === session.userId`. Admin can view all & reassign `doctorId`. |
| `Analysis` | `id`, `reportId` (unique e.g. `DL-20261210-A1B2`), `patientId`, `doctorId`, `bodyLocation`, `imagePath`, `aiTopClassIndex`, `aiTopLabel`, `aiConfidence`, `aiRiskLevel`, `aiPredictionsJson`, `attentionMapJson`, `isUncertain`, `modelVersion`, `inferenceMs`, `reviewStatus` (`PENDING` \| `CONFIRMED` \| `OVERRIDDEN`), `doctorDecisionLabel`, `doctorNotes`, `reviewedAt`, `reviewedById`, `createdAt` | Stores both AI output (`modelVersion`, top-3 + all-31, `isUncertain`, `16×16` attention map) and Doctor's review decision (`CONFIRM` or `OVERRIDE` + notes). |
| `AuditLog` | `id`, `actorId`, `actorEmail`, `actorRole`, `action`, `targetType`, `targetId`, `detailsJson`, `ipAddress`, `createdAt` | Append-only audit trail of every login, patient read/write/archive/reassign, file access, analysis, review, PDF export, and admin action. |
| `SystemSetting` | `id` (`"singleton"`), `confidenceThreshold` (default `0.50`), `modelVersion` (default `"dinov2-31c-v1.0.0"`), `updatedAt`, `updatedById` | Admin-editable inference uncertainty threshold & active model label. |

---

## 3. Security & Role-Isolation Architecture

1. **Password Hashing:** `argon2id` (`@node-rs/argon2`) for all Doctor & Admin passwords.
2. **Admin Bootstrap (`prisma/seed-admin.ts`):**
   - Generates a random 24-character strong password via `crypto.randomBytes`.
   - Inserts Admin user with `mustChangePassword: true`.
   - Writes `ADMIN_CREDENTIALS.md` (email, password, login URL) in the project root — gitignored and never committed.
   - First login redirects Admin (or any Doctor with `mustChangePassword: true`) to `/change-password` before accessing any portal routes.
3. **Server-Side Authorization Guards (`src/lib/auth.ts`):**
   - `requireSession()`: validates HTTP-only session cookie against `Session` + `User.isActive`.
   - `requireRole('ADMIN')`: returns `403 Forbidden` for Doctors on all `/api/admin/*` and `/admin/*` routes.
   - `requirePatientAccess(patientId, user)`: allows `ADMIN` or `DOCTOR` only if `patient.doctorId === user.id`; otherwise logs unauthorized attempt and returns `403`.
4. **Protected File Storage:**
   - Uploaded photos are saved outside `public/` in `STORAGE_DIR` with UUID filenames.
   - Served exclusively via `GET /api/files/[analysisId]` after `requirePatientAccess()` + `AuditLog(FILE_ACCESS)`.

---

## 4. FastAPI Inference Service (`inference/`)

- **Startup (`lifespan`):** Loads `MODEL_PATH` (`skin_classifier.tflite` or PyTorch checkpoint) and `LABELS_PATH` (`labels.json`) **once** into memory.
- **Hot-Swap Without Code Changes:** All class names, class count, risk badges, and preprocessing parameters (`resizeShortestEdge`, `cropWidth`, `cropHeight`, `mean`, `std`) are read dynamically from `labels.json`. Swapping in a retrained model only requires replacing the model file and `labels.json` and restarting the service.
- **Endpoints:**
  - `GET /health` → `{ "status": "ok", "modelLoaded": true, "numClasses": 31, "modelVersion": "..." }`
  - `POST /predict` (protected by internal `X-Inference-Key` header) → accepts multipart image + optional `confidenceThreshold`, runs exact `BitImageProcessorPil` preprocessing, returns:
    - `top3` & `allPredictions` (`index`, `id`, `displayName`, `probability`, `riskLevel`, `riskBadge`, `summary`)
    - `isUncertain` (`top1 < confidenceThreshold || (top1 - top2) < 0.10`)
    - `attentionGrid` (`16×16` normalized `[0..1]`)
    - `inferenceMs`, `modelVersion`.
- **Parity Requirement:** `inference/tests/test_parity.py` runs the 15-image ISIC reference set through both the original PyTorch model (`e:\Achivments\MultiModel\srs mdoelllll sss`) and the FastAPI `/predict` endpoint, asserting **≥ 99% top-1 agreement**.

---

## 5. Responsive UI/UX & PDF Architecture

- **Design Tokens (`web/src/app/globals.css`):** Exact `DermaLensColors.light` & `DermaLensColors.dark`, `Inter` font (`next/font/google`), 8pt spacing, `8/16/24/999px` radii, and `dermalens-logo.svg` in `web/public/brand/`.
- **Navigation Shell:**
  - **Desktop (`≥1024px`):** Fixed 248px sidebar + sticky top bar (page title, Light/Dark toggle, EN `LTR` / AR `RTL` toggle, user badge) + main content container.
  - **Tablet/Mobile (`<1024px`):** Responsive slide-over drawer + compact header.
- **Key Routes:**
  - `/login`, `/change-password`, `/profile`
  - `/dashboard` (Doctor KPIs, Needs Review queue, Recent Analyses)
  - `/patients` (Search, Filter Active/Archived/Needs Review, Create/Edit/Archive)
  - `/patients/[id]` (Patient File: Timeline, Body-Location Filter, Same-Lesion Side-by-Side Comparison, Full Patient PDF button)
  - `/patients/[id]/analyze` (Upload photo + Body Location → FastAPI Inference → Top-3 + Risk + AI Focus Map + Persistent Disclaimer → Confirm/Override + Clinical Notes → Single-Analysis PDF button)
  - `/admin` (Clinic Analytics), `/admin/doctors` (Create/Deactivate/Reset Password), `/admin/patients` (All Patients + Reassign Doctor), `/admin/audit` (Audit Log + CSV Export), `/admin/settings` (Confidence Threshold + Model Version).
- **PDF Generation (`@react-pdf/renderer`):**
  - Server-side `renderToBuffer()` in `/api/reports/analysis/[id]/pdf` and `/api/reports/patient/[id]/pdf` generating A4 clinical PDFs with DermaLens header, unique `reportId`, patient details, embedded scan photo(s), AI Top-3 result + `modelVersion`, Doctor's Confirm/Override decision + notes, and medical disclaimer.

---

## 6. Verification Plan (Phase 4)

1. **Lint & Typecheck:** `npm run lint` + `tsc --noEmit` (0 errors) and `ruff`/`pytest` on `inference/`.
2. **Unit Tests:** `argon2id` hashing, rate limiter, report ID & uncertainty logic, `BitImageProcessorPil` preprocessing parity.
3. **API Role-Isolation Tests:** Doctor A vs Doctor B patient/file/analysis/PDF isolation (`403`), Doctor blocked from `/api/admin/*` (`403`), deactivated user blocked, rate limiter (`429`), AuditLog written on every access.
4. **Inference Parity Test:** `>= 99%` top-1 agreement between original PyTorch model and FastAPI `/predict`.
5. **Playwright E2E:** Full Doctor & Admin flows (seeded Admin first-login password change → create Doctor → Doctor login → create Patient → upload & analyze real skin photo → Confirm/Override + notes → same-lesion comparison → PDF download → Admin reassign, audit CSV export, settings update, Light/Dark & EN/AR toggles).
