# Phase 1 — Discovery & Requirements (`DermaLens Web`)

> **Status:** Phase 1 **APPROVED** at Gate 1 (31 classes confirmed). Proceeding to Phase 2 (Architecture).  
> **Target Project Directory:** `e:\Achivments\MultiModel\dermalens-web`  
> **Read-Only Inputs:**
> - UI/UX & Mobile Design Tokens: `e:\Achivments\MultiModel\ui ux` (and `e:\Achivments\MultiModel\mobile app srs\lib\core\theme\dermalens_theme.dart`)
> - Trained AI Model: `e:\Achivments\MultiModel\srs mdoelllll sss` (`SamdaniHub/dinov2-base-finetuned-SkinDisease`, 31 classes)

---

## 1. Visual Design System & Brand Reuse (`ui ux` + Mobile App)

DermaLens Web reuses the exact DermaLens visual language adapted cleanly for desktop & tablet viewports (sidebar + top bar + responsive grid/split panes, without inventing a new style):

- **Brand:** **DermaLens** — *"Clear guidance for your skin"* (`dermalens-logo.svg`, `#15939C → #075E66` gradient, eye-lens + golden iris + scan brackets).
- **Typography:** `Inter` (`Display 32/40`, `Title 24/32`, `Body 16/24`, `Caption 12/16`).
- **Spacing & Radii (8pt grid):** `4 / 8 / 16 / 24 / 32px`; radii `8 / 16 / 24 / 999px (pill)`; `250ms ease-out` transitions.
- **Modes:** Light Mode, Dark Mode, English (`LTR`), Arabic (`RTL`).
- **Exact Semantic Color Tokens:**

| Token | Light Mode | Dark Mode | Usage |
|---|---|---|---|
| `bg` | `#F7FBFA` | `#0F1D1F` | App background |
| `surface` | `#FFFFFF` | `#17282B` | Cards, panels, modals, inputs |
| `surface-2` | `#EEF7F6` | `#203438` | Secondary containers, table headers |
| `text` | `#17383D` | `#EEF8F7` | Primary text |
| `muted` | `#668084` | `#9BB2B5` | Secondary / metadata text |
| `line` | `#DCE9E8` | `#2B4346` | Borders & dividers |
| `teal` | `#0E7C86` | `#47B7BD` | Primary CTA, active nav |
| `teal-dark` | `#08616A` | `#74CBD0` | Hover / pressed / dark accent |
| `teal-pale` | `#DFF3F1` | `#173B3E` | Subtle brand tint |
| `risk.low` | `#207A50` / `#E8F6EE` | `#70D3A2` / `#173A2B` | Benign / Low concern |
| `risk.medium` | `#986A0A` / `#FFF5D9` | `#F0C764` / `#3B311B` | Pre-cancer / Monitor |
| `risk.high` | `#B43D42` / `#FCEBED` | `#FF8D91` / `#432426` | Malignant / High risk |

---

## 2. AI Model Discovery, Parity & Hot-Swap Requirements

- **Model Found in Workspace:**
  - Original PyTorch model (`e:\Achivments\MultiModel\srs mdoelllll sss`): `SamdaniHub/dinov2-base-finetuned-SkinDisease` (`pytorch_model.bin`, `config.json`, `preprocessor_config.json`) — **31 classes** (`0..30`).
  - Mobile TFLite model (`e:\Achivments\MultiModel\mobile app srs\assets\ml\skin_classifier.tflite` + `labels.json`) — **31 classes** (`0..30`, `fp16`, 100% parity with PyTorch).
  - **⚠ Confirmation Needed (20 vs. 31 classes):** Your prompt template mentions *"20 classes"*, whereas the actual trained model in this workspace outputs **31 classes** (the same 31 classes we used in the DermaLens mobile app). Please confirm we should keep all **31 classes** in DermaLens Web.
- **FastAPI Inference Service Requirements:**
  - Loads the model (`skin_classifier.tflite` or PyTorch weights) + `labels.json` **once at startup** (configured via environment paths so swapping in a retrained model + `labels.json` requires **zero code changes**).
  - Exposes `GET /health` (model status, class count, model version) and `POST /predict` (image in → top-3 classes + confidence + risk level + `[16×16]` AI focus map + `modelVersion` + `inferenceMs`).
  - Uses **exact** `BitImageProcessorPil` preprocessing (`RGB` → resize shortest edge `256` with `int(256 * long / short)` bicubic → center crop `224×224` → rescale `1/255` → ImageNet normalize `mean=[0.485, 0.456, 0.406]`, `std=[0.229, 0.224, 0.225]`).
  - **Parity Test:** Run the 15-image reference set (`mobile app srs/ml/test_images/`) through both the original PyTorch model and the FastAPI service — **top-1 agreement must be ≥ 99%**.
  - **Uncertainty & Versioning:** Results below the Admin-configured `confidenceThreshold` (default `0.50`) are flagged `"uncertain"`; `modelVersion` is saved on every analysis record.

---

## 3. Roles, Workflows & Security Requirements

### Doctor (`DOCTOR`) — Strict Ownership Isolation
Every query/mutation checks `session.role === 'DOCTOR'` and `patient.doctorId === session.userId` on the server (HTTP `403`/`404` otherwise):
1. **Auth & Profile:** Sign in, rate-limited login, forced password change if `mustChangePassword === true`, change password, update profile, sign out.
2. **Dashboard:** My active patients count, recent analyses, items awaiting clinician review (`reviewStatus = PENDING`).
3. **Patients:** Create, edit, search (name/MRN/email), filter (Active / Archived / Needs Review), archive/unarchive.
4. **New Analysis:** Upload lesion photo(s) + select body location → FastAPI inference → Top-3 conditions + confidence + risk level + AI focus map + persistent medical disclaimer.
5. **Doctor Review:** Confirm AI top match OR override with clinician-selected condition + clinical notes (persisting both `aiTopLabel` and `doctorDecision` + `doctorNotes`).
6. **Patient File & Timeline:** Chronological results timeline + same-lesion comparison (filter by `bodyLocation` and compare images/confidence side-by-side).
7. **PDF Export (`@react-pdf/renderer`):** Single-analysis report and full patient-file report containing patient details, scan photos, AI result, doctor's decision, medical disclaimer, and unique Report ID.

### Admin (`ADMIN`) — Clinic Oversight
1. **Seeded Admin:** `scripts/seed-admin` generates a cryptographically random strong password, hashes with `argon2id`, sets `mustChangePassword = true`, and writes `ADMIN_CREDENTIALS.md` (gitignored).
2. **Doctor Management:** Create doctor accounts, deactivate/reactivate doctors, reset doctor passwords (sets `mustChangePassword = true`).
3. **All Patients & Reassignment:** View all patients and analyses across doctors; reassign any patient from Doctor A to Doctor B.
4. **Analytics:** Clinic totals (doctors, patients, scans, pending reviews, risk distribution, AI-vs-doctor agreement rate).
5. **Audit Log + CSV Export:** Immutable log of every login, patient view/create/edit/archive/reassign, analysis run, review decision, PDF export, and settings change; filterable + downloadable as CSV.
6. **System Settings:** Configurable confidence threshold (default `0.50`) and active model version string.

---

## 4. Local Environment Check

| Tool | Status on Machine | Note |
|---|---|---|
| Node.js | `v26.13.1` (`npm.cmd`) | Ready for Next.js + Prisma + Playwright |
| Python / `uv` | `uv 0.13.10` + `.ml-venv` | Ready for FastAPI + PyTorch inference |
| Git | `2.44.0` | Ready |
| Docker | **Not installed** | We will author `Dockerfile`s + `docker-compose.yml` for deployment; for local live DB & E2E testing we will need either **Docker Desktop** or a **local PostgreSQL** instance. |
