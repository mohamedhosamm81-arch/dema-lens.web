# DermaLens Web — Feature Matrix

> Every UI element and backend function below will be implemented and verified (Unit, API Role-Isolation, and Playwright E2E) before completion.

## 1. Authentication, Security & Profile

| ID | Feature / UI Element | Role | Verification Target | Status |
|---|---|---|---|---|
| `AUTH-01` | Login page (`/login`) with email, password, show/hide toggle, error banner | All | Playwright E2E + Unit | 📋 Planned |
| `AUTH-02` | `argon2id` password hashing & verification | Backend | Unit test | 📋 Planned |
| `AUTH-03` | Login rate limiting (IP + email sliding window, HTTP 429) | Backend | API test | 📋 Planned |
| `AUTH-04` | Signed HTTP-only session cookie + server-side role guard | Backend | API role-isolation test | 📋 Planned |
| `AUTH-05` | Forced password change on first login (`mustChangePassword`) | Doctor, Admin | Playwright E2E + API test | 📋 Planned |
| `AUTH-06` | Sign out button & session invalidation | Doctor, Admin | Playwright E2E | 📋 Planned |
| `AUTH-07` | Profile page (`/profile`): edit name/specialty + change password | Doctor, Admin | Playwright E2E + API test | 📋 Planned |

## 2. Doctor Portal (Strict Patient Ownership)

| ID | Feature / UI Element | Role | Verification Target | Status |
|---|---|---|---|---|
| `DOC-01` | Doctor Dashboard (`/dashboard`): KPI cards (my patients, recent analyses, needs review) | Doctor | Playwright E2E | 📋 Planned |
| `DOC-02` | Needs-review queue table with quick jump to analysis review | Doctor | Playwright E2E | 📋 Planned |
| `DOC-03` | Recent analyses feed (scoped strictly to `doctorId`) | Doctor | API role-isolation + E2E | 📋 Planned |
| `PAT-01` | Patients list (`/patients`) with search input & status filter (Active / Archived / Needs Review) | Doctor | Playwright E2E | 📋 Planned |
| `PAT-02` | Create Patient modal/form (Full name, DOB/Age, Sex, Skin tone, MRN, Notes) | Doctor | Playwright E2E + API | 📋 Planned |
| `PAT-03` | Edit Patient details | Doctor | Playwright E2E + API | 📋 Planned |
| `PAT-04` | Archive / Unarchive Patient | Doctor | Playwright E2E + API | 📋 Planned |
| `PAT-05` | Server-side isolation: Doctor A cannot read/edit/analyze/export Doctor B's patients | Backend | API role-isolation test | 📋 Planned |
| `ANL-01` | New Analysis page (`/patients/[id]/analyze`): photo upload (1+ photos), body location selector | Doctor | Playwright E2E | 📋 Planned |
| `ANL-02` | FastAPI `/health` + `/predict` loaded once at startup, hot-swappable model+labels with zero code changes, exact preprocessing | Backend | FastAPI unit + `>= 99%` parity test | 📋 Planned |
| `ANL-03` | Top-3 conditions display with confidence %, risk badge (Low/Medium/High), `"uncertain"` banner when `< confidenceThreshold`, and saved `modelVersion` | Doctor | Playwright E2E + API | 📋 Planned |
| `ANL-04` | AI Focus Map (`16×16` attention overlay toggle) | Doctor | Playwright E2E | 📋 Planned |
| `ANL-05` | Persistent medical disclaimer banner on analysis & results | Doctor | Playwright E2E | 📋 Planned |
| `REV-01` | Doctor Review panel: Confirm AI result button | Doctor | Playwright E2E + API | 📋 Planned |
| `REV-02` | Doctor Review panel: Override AI result (select from 31 classes) | Doctor | Playwright E2E + API | 📋 Planned |
| `REV-03` | Clinical notes textarea + save both AI prediction & doctor decision | Doctor | Playwright E2E + API | 📋 Planned |
| `FIL-01` | Patient File (`/patients/[id]`): patient summary + chronological analyses timeline | Doctor | Playwright E2E | 📋 Planned |
| `FIL-02` | Filter timeline by body location | Doctor | Playwright E2E | 📋 Planned |
| `FIL-03` | Same-lesion side-by-side comparison view (photo, date, AI prediction, confidence delta) | Doctor | Playwright E2E | 📋 Planned |
| `PDF-01` | Single-analysis PDF export (`react-pdf`) with patient info, photo, AI result, doctor decision, disclaimer, Report ID | Doctor | API + Playwright download | 📋 Planned |
| `PDF-02` | Full patient-file PDF export (`react-pdf`) with all scans, timeline, decisions, disclaimer, Report ID | Doctor | API + Playwright download | 📋 Planned |

## 3. Admin Portal

| ID | Feature / UI Element | Role | Verification Target | Status |
|---|---|---|---|---|
| `ADM-01` | Seed script generating random strong Admin password & writing gitignored `ADMIN_CREDENTIALS.md` | CLI / Seed | Unit + CLI check | 📋 Planned |
| `ADM-02` | Admin Overview (`/admin`): clinic-wide KPIs & risk/agreement analytics | Admin | Playwright E2E | 📋 Planned |
| `ADM-03` | Manage Doctors (`/admin/doctors`): create doctor with temp password (`mustChangePassword`) | Admin | Playwright E2E + API | 📋 Planned |
| `ADM-04` | Deactivate / Reactivate doctor account (blocks login immediately) | Admin | API + Playwright E2E | 📋 Planned |
| `ADM-05` | Reset doctor password | Admin | API + Playwright E2E | 📋 Planned |
| `ADM-06` | All Patients & Analyses view (`/admin/patients`) across all doctors | Admin | Playwright E2E | 📋 Planned |
| `ADM-07` | Reassign patient from one doctor to another | Admin | API + Playwright E2E | 📋 Planned |
| `ADM-08` | Audit Log viewer (`/admin/audit`) recording every access/mutation on patient data | Admin | API + Playwright E2E | 📋 Planned |
| `ADM-09` | Audit Log CSV export endpoint & download button | Admin | API + Playwright E2E | 📋 Planned |
| `ADM-10` | System Settings (`/admin/settings`): confidence threshold & model version | Admin | API + Playwright E2E | 📋 Planned |
| `ADM-11` | Server-side isolation: Doctors receive `403 Forbidden` on all `/api/admin/*` routes | Backend | API role-isolation test | 📋 Planned |

## 4. Shared UI/UX & Deployment

| ID | Feature / UI Element | Role | Verification Target | Status |
|---|---|---|---|---|
| `UX-01` | Responsive desktop & tablet sidebar/topbar shell reusing `ui ux` tokens | All | Playwright E2E | 📋 Planned |
| `UX-02` | Light / Dark theme toggle matching `DermaLensColors` | All | Playwright E2E | 📋 Planned |
| `UX-03` | EN (`LTR`) / AR (`RTL`) language & direction toggle | All | Playwright E2E | 📋 Planned |
| `DEP-01` | `Dockerfile`s (`web`, `inference`) + `docker-compose.yml` (`postgres`, `inference`, `web`) | Infra | Build / config check | 📋 Planned |
