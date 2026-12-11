# Phase 5 — Deployment & Supabase Setup (`DermaLens Web`)

## 1. Connect Supabase PostgreSQL (`skin cancer` project)

1. In your Supabase Dashboard for **`skin cancer`**, click **Connect** → **ORMs** → **Prisma** and copy the PostgreSQL `DATABASE_URL` (and `DIRECT_URL` if using PgBouncer).
2. Create `e:\Achivments\MultiModel\dermalens-web\.env` (and `web/.env`) from `.env.example`:
   ```env
   DATABASE_URL="postgresql://postgres.<ref>:<DB_PASSWORD>@aws-0-<region>.pooler.supabase.com:6543/postgres?pgbouncer=true"
   SESSION_SECRET="<64-hex-random-secret>"
   APP_BASE_URL="http://localhost:3000"
   INFERENCE_URL="http://localhost:8000"
   INFERENCE_API_KEY="<internal-inference-key>"
   STORAGE_DIR="../storage"
   ```
3. Push the Prisma schema to Supabase and generate the initial Admin account:
   ```powershell
   cd "e:\Achivments\MultiModel\dermalens-web\web"
   npx.cmd prisma db push
   npm.cmd run seed:admin
   ```
   This creates `e:\Achivments\MultiModel\dermalens-web\ADMIN_CREDENTIALS.md` (gitignored) with the randomly generated strong password. You will be prompted to change it on first login.

---

## 2. Run Locally (Two Terminals)

- **Terminal 1 (FastAPI Inference Service):**
  ```powershell
  cd "e:\Achivments\MultiModel\dermalens-web\inference"
  & "e:\Achivments\MultiModel\mobile app srs\.ml-venv\Scripts\uvicorn.exe" app.main:app --host 0.0.0.0 --port 8000
  ```
- **Terminal 2 (Next.js Web Portal):**
  ```powershell
  cd "e:\Achivments\MultiModel\dermalens-web\web"
  npm.cmd run start
  ```
- Open `http://localhost:3000/login` and sign in using `ADMIN_CREDENTIALS.md`.

---

## 3. Deploy with Docker Compose

On any server with Docker & Docker Compose installed:
```bash
cp .env.example .env   # fill in strong passwords/secrets
docker compose up -d --build
docker compose exec web npx prisma db push
docker compose exec web npm run seed:admin
```

---

## 4. Hot-Swapping a Retrained Model (Zero Code Changes)

1. Replace `inference/model/skin_classifier.tflite` and `inference/model/labels.json`.
2. Update `MODEL_VERSION` in `.env` (or in Admin → **Model & Threshold Settings**).
3. Restart the `inference` service.
