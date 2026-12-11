# DermaLens Web — Step 1 Performance Baseline (`docs/perf_baseline.md`)

> **Measured Against:** Production build (`next build` + `next start` on `http://localhost:3000`, FastAPI Uvicorn on `http://127.0.0.1:8000`, Supabase PostgreSQL at `aws-1-eu-central-1.pooler.supabase.com:6543` in schema `dermalens`).  
> **Rule:** Every number below was directly measured on the live production system before any optimization edits.

---

## 1. Key Flow Baseline Timings (Production Build)

| Flow / Endpoint | Baseline Measured | Target | Gap vs Target |
|---|---:|---:|---|
| **Login (`GET /login`)** | `46 ms` (HTTP), `588 ms` (Playwright load), `LCP 548 ms`, `CLS 0` | `< 1,000 ms` | ✅ Fast (static) |
| **Sign In (`POST /api/auth/login` → `/dashboard` UI)** | **`10,869 ms`** (API), **`13,310 ms`** (UI end-to-end) | `< 300 ms` API / `< 1,000 ms` nav | ❌ **36× slower than target** |
| **Doctor Dashboard (`GET /dashboard`)** | **`5,277 ms`** (SSR) | `< 1,000 ms` | ❌ **5.3× slower** |
| **Patients Page (`GET /patients` HTML + Playwright nav)** | **`6,782 ms`** (HTTP), **`3,403 ms`** (client nav) | `< 1,000 ms` | ❌ **3.4–6.8× slower** |
| **Patients API (`GET /api/patients?status=active`, 2 rows)** | **`4,627 ms`** | `< 300 ms` | ❌ **15.4× slower** |
| **Open Patient File (`GET /patients/[id]` SSR / API)** | **`1,697 ms`** (SSR) / **`3,504 ms`** (API) | `< 1,000 ms` / `< 300 ms` | ❌ **11.7× slower** |
| **New Analysis Nav (`Click 'New Analysis'` → `/analyze`)** | **`4,850 ms`** | `< 1,000 ms` | ❌ **4.8× slower** |
| **New Analysis End-to-End (`POST /api/patients/[id]/analyze`)** | **`5,394 ms`** (of which FastAPI = **`279 ms`**!) | `< 5,000 ms` | ❌ **5.1 s overhead outside AI** |
| **Save Doctor Review (`POST /api/analyses/[id]/review`)** | **`6,549 ms`** | `< 300 ms` | ❌ **21.8× slower** |
| **PDF Export — Single Analysis (`1,610.1 KB`)** | **`5,757 ms`** | Fast / non-blocking | ❌ **5.8 s** |
| **PDF Export — Full Patient File (`4,296.6 KB`)** | **`5,118 ms`** | Fast / non-blocking | ❌ **5.1 s** |
| **Admin Dashboard Analytics (`GET /api/admin/analytics`)** | **`3,524 ms`** | `< 300 ms` | ❌ **11.7× slower** |
| **Admin Audit Log (`GET /api/admin/audit`, 200 rows / CSV)** | **`1,933 ms`** (JSON) / **`3,400 ms`** (CSV) | `< 300 ms` | ❌ **6.4–11.3× slower** |

### Web Vitals (Playwright Chromium on `/login` and `/dashboard`)
- `/login`: `TTFB = 4 ms`, `FCP = 548 ms`, `LCP = 548 ms`, `CLS = 0`
- `/dashboard` (after login): `LCP = 548 ms` (static shell), `CLS = 0.0001` — **however**, navigation itself blocked for **`3.4s – 13.3s`** waiting on uncached server responses with zero `loading.tsx` skeletons!

---

## 2. Hosting, Region & Database `EXPLAIN ANALYZE` Findings

- **Hosting / Geography:** Next.js runs locally in Cairo (`UTC+2`) while Supabase PostgreSQL is hosted in **`aws-1-eu-central-1` (Frankfurt)** via PgBouncer (`:6543`).
- **Measured `SELECT 1` DB Network RTT:** **`[2286, 921, 683, 660] ms`** (~**680–920 ms per single PostgreSQL network round-trip**, `2.3s` on cold pool connect).
- **Inside Postgres (`EXPLAIN (ANALYZE, BUFFERS)`):**
  - `Session JOIN User`: Execution time = **`11.51 ms`** (`Seq Scan on "User"` -> `Index Scan` on `Session_userId_idx`).
  - `Patient WHERE NOT isArchived ORDER BY updatedAt DESC`: Execution time = **`1.36 ms`** (`Seq Scan` + in-memory `Sort` — missing composite index `(doctorId, isArchived, updatedAt DESC)`).
  - `AuditLog ORDER BY createdAt DESC LIMIT 200`: Execution time = **`7.66 ms`** (`Index Scan Backward` using `AuditLog_createdAt_idx`).
- **FastAPI Direct Benchmark (`http://127.0.0.1:8000`):**
  - `GET /health`: **`37 ms`**
  - `POST /predict` on `skin-scan.png` (`1,626 KB`): **`279–561 ms`** (`283–542 ms` inside TFLite XNNPACK).

### Analysis Flow Timing Breakdown (`POST /api/patients/[id]/analyze` = `5,394 ms` total)
1. `requireApiSession()` (`Session JOIN User` over WAN): **~700–1,400 ms**
2. `requirePatientAccess()` (`Patient` query over WAN): **~700 ms**
3. `systemSetting.findUnique` over WAN: **~700 ms**
4. Multipart upload + disk save (`1,626 KB` PNG uncompressed): **~50 ms**
5. **FastAPI 31-class DINOv2 inference (`/predict`)**: **`279 ms`** *(only 5% of total time!)*
6. `prisma.analysis.create` + **blocking** `await writeAuditLog(...)` (2 sequential DB RTTs): **~1,500–2,000 ms**

---

## 3. Top Bottlenecks Ranked by Impact

1. **Rank 1 (Critical — ~700–1,500 ms added to EVERY request): Database Session Lookup on Every Request (`getCurrentUser()`)**
   - Every single SSR page, API call, PDF export, and image fetch runs a synchronous `prisma.session.findUnique` (`Session JOIN User`) over remote Supabase. Moving to signed stateless HMAC/JWT HTTP-only cookies (verified locally in `<0.1 ms`, with an optional short-lived revocation cache/cookie version) eliminates an entire WAN DB round-trip from **every** route and API.
2. **Rank 2 (Critical — ~700–900 ms added to EVERY read/write): Synchronous Blocking `await writeAuditLog(...)` on the Critical Path**
   - `GET /patients/[id]`, `GET /api/files/[analysisId]`, `POST /api/patients`, `POST /analyze`, `POST /review`, `GET /api/reports/.../pdf`, and `POST /login` all `await` the `AuditLog` insert before returning the HTTP response. Auditing asynchronously in the background (best-effort queue / `after()` non-blocking flush) cuts 1 full DB round-trip off almost every action while still persisting every audit record.
3. **Rank 3 (High — 4–6 sequential DB round-trips per flow): Unbatched Sequential Queries & Uncached Reads (`login`, `analyze`, `patients`, `admin`)**
   - `login/route.ts` runs `checkLoginRateLimit` → `user.findUnique` → `clearLoginRateLimit + createSession + writeAuditLog` sequentially (`10.8s`).
   - `/patients/[id]/analyze` runs `requireApiSession` → `requirePatientAccess` → `systemSetting` → `analysis.create` → `writeAuditLog` sequentially (`5.4s`). `systemSetting` can be cached in-memory (invalidated on Admin update), and queries can be combined/parallelized with `Promise.all` / `$transaction`.
   - `GET /api/admin/analytics` runs 10 separate `COUNT` queries without short-TTL caching (`3.5s`).
4. **Rank 4 (High — Zero Immediate UI Feedback & Missing `loading.tsx` Skeletons):**
   - No `loading.tsx` route boundaries exist in `web/src/app/`, causing navigation clicks (`My Patients`, `New Analysis`, `Dashboard`, `Patient File`) to freeze visually for `3.4s – 5.3s` before anything changes.
   - Review/Archive/Edit buttons wait for full server round-trips without optimistic UI updates, double-submit guards, or immediate `< 100 ms` spinner/toast feedback, and search inputs (`PatientsClient`, `AdminAuditClient`) aren't debounced/URL-synced.
5. **Rank 5 (Medium-High — `5.1s – 5.8s`, `1.6 MB – 4.3 MB` payloads): Uncompressed Image Upload & Uncached Heavy PDF Generation:**
   - Uploading raw `1.6+ MB` PNG/camera files slows browser→web→FastAPI transfer and embeds raw `1.66 MB` images inside every `@react-pdf/renderer` PDF, resulting in `1.6 MB` single PDFs and `4.3 MB` patient-file PDFs generated from scratch on every click.
   - Browser-side resize/compression (max `~768px` JPEG before upload) + thumbnail generation + caching generated PDFs by `(reportId, updatedAt/reviewedAt)` eliminates redundant rendering and shrinks payloads dramatically.
6. **Rank 6 (Medium — Missing Composite Indexes & Unpaginated Lists):**
   - `Patient` needs `@@index([doctorId, isArchived, updatedAt(sort: Desc)])`; `Analysis` needs `@@index([doctorId, createdAt(sort: Desc)])`, `@@index([doctorId, reviewStatus, createdAt(sort: Desc)])`, `@@index([aiRiskLevel])`, `@@index([reviewStatus])`; `AuditLog` needs `@@index([action, createdAt(sort: Desc)])`.
   - `/patients`, `/admin/patients`, and `/admin/audit` currently fetch unbounded/`take: 200` lists without server-side pagination or `select` trimming (for example, `PatientFileClient` / `AdminPatientsClient` should avoid fetching heavy `attentionMapJson` / `aiPredictionsJson` when not needed).
7. **Rank 7 (Deployment / Infrastructure Note):**
   - `next.config.ts` sets `output: "standalone"` (causing `next start` warnings unless run via `node .next/standalone/server.js` or toggled cleanly), compression + private caching headers (`ETag` / `Cache-Control`) aren't tuned on PDF/file routes, and running the app server locally while the DB is in Frankfurt (`~700 ms` RTT) amplifies every single extra DB query — deploying Next.js in `eu-central-1` (Frankfurt, same region as Supabase) will also drop DB RTT from `~700 ms` to `< 5 ms`.
