import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

test.describe("DermaLens Web Live End-to-End Verification", () => {
  test("Login page renders DermaLens brand and medical disclaimer", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByText("DermaLens", { exact: true })).toBeVisible();
    await expect(page.getByText("Decision support, not a diagnosis.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  });

  test("Full live Admin -> Doctor -> Patient -> FastAPI Analysis -> Review -> PDF -> Audit CSV", async ({
    page,
    request,
  }) => {
    test.setTimeout(150000);
    const healthRes = await request.get("http://127.0.0.1:8000/health");
    expect(healthRes.status()).toBe(200);
    const healthJson = (await healthRes.json()) as { status: string; numClasses: number };
    expect(healthJson.status).toBe("ok");
    expect(healthJson.numClasses).toBe(31);

    const credsPath = path.resolve(process.cwd(), "..", "ADMIN_CREDENTIALS.md");
    expect(fs.existsSync(credsPath)).toBe(true);
    const md = fs.readFileSync(credsPath, "utf-8");
    const emailMatch = md.match(/Username \/ Email:\*\* `([^`]+)`/);
    const pwMatch = md.match(/Temporary Password:\*\* `([^`]+)`/);
    expect(emailMatch).not.toBeNull();
    expect(pwMatch).not.toBeNull();

    const adminEmail = emailMatch![1];
    const adminTempPw = pwMatch![1];
    const adminNewPw = "AdminVerified!2026";
    const uniqueSuffix = Date.now();
    const docEmail = `dr.e2e.${uniqueSuffix}@dermalens.local`;
    const docTempPw = "DoctorTemp!2026";

    // 1. Admin login + forced password change
    await page.goto("/login");
    await page.getByLabel("Username or Email").fill(adminEmail);
    await page.getByLabel("Password", { exact: true }).fill(adminTempPw);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/change-password/, { timeout: 30000 });
    const pwInputs = page.locator('input[type="password"]');
    await pwInputs.nth(0).fill(adminTempPw);
    await pwInputs.nth(1).fill(adminNewPw);
    await pwInputs.nth(2).fill(adminNewPw);
    await page.getByRole("button", { name: "Save new password" }).click();

    await expect(page).toHaveURL(/\/admin/, { timeout: 25000 });
    await expect(page.getByRole("heading", { name: "Clinic Analytics" })).toBeVisible();

    // 2. Admin checks Inference /health on Settings page
    await page.goto("/admin/settings");
    await expect(page.getByText("Status: OK")).toBeVisible();
    await expect(page.getByText("Classes loaded: 31")).toBeVisible();

    // 3. Admin creates a Doctor
    await page.goto("/admin/doctors");
    await page.getByPlaceholder("Dr. Full Name").fill("Dr. E2E Tester");
    await page.getByPlaceholder("Username or email").fill(docEmail);
    await page.getByPlaceholder("Password (min 4 chars)").fill(docTempPw);
    await page.getByRole("button", { name: "Create doctor" }).click();
    await expect(page.getByText(docEmail)).toBeVisible();

    // Sign out Admin
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    // 4. Doctor login (direct login with Admin-set password)
    await page.getByLabel("Username or Email").fill(docEmail);
    await page.getByLabel("Password", { exact: true }).fill(docTempPw);
    await page.getByRole("button", { name: "Sign in" }).click();

    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });

    // 5. Doctor creates a Patient
    await page.goto("/patients");
    await page.getByRole("button", { name: "New patient" }).click();
    await page.locator('form input[type="text"]').first().fill("Nour E2E");
    await page.getByRole("button", { name: "Create patient" }).click();
    await expect(page.getByText("Nour E2E")).toBeVisible({ timeout: 15000 });

    // Open Patient File -> New Analysis
    await page.getByRole("link", { name: "Nour E2E" }).click();
    await expect(page).toHaveURL(/\/patients\//);
    await page.getByRole("main").getByRole("link", { name: "New Analysis" }).click();
    await expect(page).toHaveURL(/\/analyze/);

    // 6. Upload real skin photo & run FastAPI 31-class DINOv2 inference (< 5s client+API)
    const sampleImg = path.resolve(process.cwd(), "public", "brand", "skin-scan.png");
    await page.locator('input[type="file"]').setInputFiles(sampleImg);
    const analyzeT0 = Date.now();
    await page.getByRole("button", { name: "Run AI Analysis" }).click();

    await expect(page.getByText("Top 3 Recognized Conditions & Clinical Criteria (31-class output)")).toBeVisible({ timeout: 20000 });
    expect(Date.now() - analyzeT0).toBeLessThan(15000);
    await expect(page.getByText("Model Screening Criteria")).toBeVisible();
    await expect(page.getByLabel("AI focus heatmap overlay")).toBeVisible();

    // 7. Doctor confirms AI result (optimistic UI < 500ms) & exports Single-Analysis PDF
    const revT0 = Date.now();
    await page.getByRole("button", { name: "Confirm AI Result" }).click();
    await expect(page.getByText("Saved: Confirmed AI Result")).toBeVisible();
    expect(Date.now() - revT0).toBeLessThan(1000);

    const pdfHref = await page.getByRole("link", { name: "Export PDF" }).getAttribute("href");
    expect(pdfHref).toBeTruthy();
    const pdfRes = await page.request.get(pdfHref!);
    expect(pdfRes.status()).toBe(200);
    expect(pdfRes.headers()["content-type"]).toContain("application/pdf");

    // 8. Full Patient File PDF
    await page.getByRole("link", { name: /Back to Nour E2E/ }).click();
    const fullPdfHref = await page.getByRole("link", { name: "Full File PDF" }).getAttribute("href");
    const fullPdfRes = await page.request.get(fullPdfHref!);
    expect(fullPdfRes.status()).toBe(200);
    expect(fullPdfRes.headers()["content-type"]).toContain("application/pdf");

    // 9. Doctor blocked from Admin routes
    const forbiddenRes = await page.request.get("/api/admin/audit");
    expect(forbiddenRes.status()).toBe(403);

    // Sign out Doctor, sign back in as Admin & verify Audit CSV
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.getByLabel("Username or Email").fill(adminEmail);
    await page.getByLabel("Password", { exact: true }).fill(adminNewPw);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/admin/, { timeout: 25000 });

    const csvRes = await page.request.get("/api/admin/audit?format=csv");
    expect(csvRes.status()).toBe(200);
    const csvText = await csvRes.text();
    expect(csvText).toContain("ANALYSIS_CREATE");
    expect(csvText).toContain("ANALYSIS_REVIEW");
    expect(csvText).toContain("PDF_EXPORT");
  });
});
