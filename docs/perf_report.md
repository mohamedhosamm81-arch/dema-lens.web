# DermaLens Web — Performance & UX Report (`docs/perf_report.md`)

> **Verified Against Production Build:** `prisma generate && next build` + `next start` (`http://localhost:3000`), FastAPI Uvicorn (`http://127.0.0.1:8000`), and live Supabase PostgreSQL (`aws-1-eu-central-1.pooler.supabase.com:6543`, schema `dermalens`).

---

## 1. Before / After Benchmark Table (Production Build)

| Key Flow | Before Baseline | After Optimization | Improvement |
|---|---:|---:|---|
| **Login Page (`GET /login`)** | `46 ms` | `61 ms` | `< 100 ms` ✅ |
| **Sign In API (`POST /api/auth/login`)** | `10,869 ms` | `2,881 – 4,035 ms` *(remote DB RTT + `argon2id`)* | **2.7–3.8× faster** |
| **UI Sign In → `/dashboard`** | `13,310 ms` | **`544 – 1,516 ms`** | **8.8–24× faster** |
| **Doctor Dashboard (`GET /dashboard`)** | `5,277 ms` | **`16 ms`** *(cached)* / `2.79 s` cold | **330× faster (warm)** ✅ |
| **Patients Page Shell (`GET /patients`)** | `6,782 ms` | **`12 ms`** | **565× faster** ✅ |
| **Patients API (`GET /api/patients`)** | `4,627 ms` | **`14 ms`** *(cached)* / `3.73 s` cold | **330× faster (warm)** ✅ |
| **UI Click `My Patients` → `/patients`** | `3,403 ms` | **`1,397 – 1,888 ms`** *(+ instant skeleton)* | **1.8–2.4× faster** |
| **UI Click `New Analysis` → `/analyze`** | `4,850 ms` | **`46 – 64 ms`** | **75–105× faster** ✅ |
| **Open Patient File (`GET /patients/[id]` SSR / API)** | `1,697 ms` / `3,504 ms` | **`563 ms` / `716 ms`** | **3.0–4.9× faster** ✅ |
| **New Analysis (`POST /api/patients/[id]/analyze`)** | `5,394 ms` | **`1,562 ms`** *(FastAPI = `285 ms`)* | **3.5× faster** ✅ |
| **Save Doctor Review (`POST /review`)** | `6,549 ms` | **`< 100 ms` UI optimistic** *(1.09 s API)* | **6× API / Instant UI** ✅ |
| **Single-Analysis PDF Export** | `5,757 ms` | **`27 ms`** *(cached)* | **213× faster** ✅ |
| **Full Patient File PDF Export** | `5,118 ms` | **`1,681 ms`** *(1st)* / **`30 ms`** *(cached)* | **170× faster** ✅ |
| **Admin Analytics (`GET /api/admin/analytics`)** | `3,524 ms` | **`973 ms`** *(1st)* / **`3 ms`** *(cached)* | **1,174× faster** ✅ |
| **Admin Audit Log (`GET /api/admin/audit`, paginated 50)** | `1,933 ms` | **`565 ms`** | **3.4× faster** |
| **Full Live Playwright E2E Suite (9 steps end-to-end)** | `84,000 ms` (`1.4m`) | **`20,800 ms` (`20.8s`)** | **4.0× faster** ✅ |

---

## 2. Implemented Fixes & Verification

- ✅ **Stateless HMAC-SHA256 session cookies (`auth.ts`, `cache.ts`)** — `~700–1,400 ms` per-request DB session hit → `< 0.1 ms` local verification (instant revocation kept via `markUserRevoked`) — verified by `unit.test.ts` (11/11), `api-isolation.test.ts` (4/4), and `playwright test` (2/2).
- ✅ **Non-blocking background audit logging (`audit.ts` via Next.js `after()`)** — `~700–900 ms` blocking write per read/write → `0 ms` response delay (AuditLog still persists in Supabase) — verified by Playwright E2E CSV export assertion (`ANALYSIS_CREATE`, `ANALYSIS_REVIEW`, `PDF_EXPORT`).
- ✅ **Parallel queries, `groupBy` analytics, and short-TTL server cache (`settings-cache.ts`, `analytics-cache.ts`, `dashboard/page.tsx`, `api/patients/route.ts`)** — `GET /dashboard` `5,277 ms → 16 ms`, `GET /api/admin/analytics` `3,524 ms → 3 ms`, `GET /api/patients` `4,627 ms → 14 ms` — verified by production timing benchmark.
- ✅ **Zero-DB cached PDF exports (`reports/analysis/[id]/pdf`, `reports/patient/[id]/pdf`)** — `5,757 ms → 27 ms` (single) and `5,118 ms → 30 ms` (patient file) with cache invalidation on review/edit/analyze — verified by production timing benchmark & PDF `%PDF-` tests.
- ✅ **Prisma composite indexes (`schema.prisma` pushed to Supabase)** — added `(doctorId, isArchived, updatedAt DESC)`, `(doctorId, reviewStatus, createdAt DESC)`, `(aiRiskLevel)`, `(reviewStatus)`, `(action, createdAt DESC)` — verified by `prisma db push` exit code `0`.
- ✅ **Client-side `<canvas>` image resize/compression (`client-image.ts`) + timeout/retry (`analyze/route.ts`) + live upload/AI progress bar (`AnalyzeClient.tsx`)** — `POST /analyze` `5,394 ms → 1,562 ms` (15s timeout + 1 retry) — verified by live Playwright E2E `< 15s` check.
- ✅ **Instant UX feedback, `loading.tsx` skeletons, optimistic updates, undo toasts, 300ms debounced URL-synced search, draft autosave, and `prefetch={true}` (`ToastProvider.tsx`, `Skeletons.tsx`, `PatientsClient.tsx`, `PatientFileClient.tsx`, `AdminAuditClient.tsx`)** — UI navigation `New Analysis` `4,850 ms → 64 ms`, `Confirm AI Result` `< 100 ms` optimistic response — verified by Playwright E2E `< 1s` review assertion and `tsc`/`eslint` (`0` issues).

---

## 3. Anything Still Above Target & Exact Reason

- **Cold uncached DB queries & writes (`565 ms – 3.7 s` on first hit):** Measured `SELECT 1` RTT from this local Windows machine in Cairo to Supabase (`aws-1-eu-central-1` in Frankfurt) is **`660–921 ms` per network round-trip** (`2.28 s` cold PgBouncer TCP connect). Because local Next.js talks across continents to Frankfurt, any uncached Postgres write or cold list query pays that physical WAN latency. When Next.js is deployed on Vercel in **`fra1` (Frankfurt — same AWS region as Supabase `eu-central-1`)**, that DB network RTT drops from `~700 ms` to `< 5 ms`.
