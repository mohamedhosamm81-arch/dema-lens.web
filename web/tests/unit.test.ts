import { Role } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { createSignedSession, verifySignedSession } from "@/lib/auth";
import { clearUserRevocation, markUserRevoked } from "@/lib/cache";
import { buildInferenceUrl } from "@/lib/inference";
import { getSkinLabels } from "@/lib/labels";
import { hashPassword, validatePasswordStrength, verifyPassword } from "@/lib/password";
import { buildPatientFilePdf, buildSingleAnalysisPdf } from "@/lib/pdf-reports";
import { generateMrn, generateReportId } from "@/lib/report-id";

describe("Security & Password Hashing (argon2id)", () => {
  it("hashes and verifies passwords with argon2id", async () => {
    const pw = "DermaLens!2026Strong";
    const hashed = await hashPassword(pw);
    expect(hashed.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(hashed, pw)).toBe(true);
    expect(await verifyPassword(hashed, "WrongPassword1")).toBe(false);
  });

  it("enforces password strength requirements", () => {
    expect(validatePasswordStrength("short1A")).not.toBeNull();
    expect(validatePasswordStrength("alllowercase123")).not.toBeNull();
    expect(validatePasswordStrength("NoDigitsHereAtAll")).not.toBeNull();
    expect(validatePasswordStrength("ValidStrong123")).toBeNull();
  });
});

describe("Labels & Report IDs", () => {
  it("loads all 31 skin disease classes with valid risk levels", () => {
    const labels = getSkinLabels();
    expect(labels.length).toBe(31);
    expect(labels[0].index).toBe(0);
    expect(labels[30].index).toBe(30);
    for (const l of labels) {
      expect(["low", "medium", "high"]).toContain(l.riskLevel);
      expect(l.displayName.length).toBeGreaterThan(0);
    }
  });

  it("generates unique report IDs and MRNs", () => {
    const r1 = generateReportId();
    const r2 = generateReportId();
    expect(r1).toMatch(/^DL-\d{8}-[A-F0-9]{6}$/);
    expect(r1).not.toBe(r2);
    expect(generateMrn()).toMatch(/^MRN-\d{6}$/);
  });
});

describe("PDF Export (@react-pdf/renderer)", () => {
  it("generates valid single-analysis and full-patient-file PDFs", async () => {
    const patient = {
      fullName: "Nour Hassan",
      mrn: "MRN-482910",
      age: 34,
      sex: "Female",
      skinToneIndex: 2,
      doctorName: "Dr. Karim Mansour",
    };

    const analysis = {
      reportId: "DL-20261210-AABBCC",
      bodyLocation: "Left forearm",
      imagePath: "nonexistent-in-unit-test.jpg",
      aiTopLabel: "Common nevus",
      aiConfidence: 0.87,
      aiRiskLevel: "low",
      isUncertain: false,
      modelVersion: "dinov2-31c-v1.0.0",
      reviewStatus: "CONFIRMED",
      doctorDecisionLabel: "Common nevus",
      doctorNotes: "Benign presentation, routine follow-up.",
      createdAt: new Date("2026-12-10T12:00:00Z"),
      predictions: [
        { displayName: "Common nevus", probability: 0.87, riskLevel: "low", riskBadge: "Benign" },
        {
          displayName: "Seborrheic keratosis",
          probability: 0.08,
          riskLevel: "low",
          riskBadge: "Benign",
        },
        { displayName: "Melanoma", probability: 0.02, riskLevel: "high", riskBadge: "Malignant" },
      ],
    };

    const singleBuf = await buildSingleAnalysisPdf(patient, analysis);
    expect(singleBuf.subarray(0, 5).toString("utf-8")).toBe("%PDF-");
    expect(singleBuf.length).toBeGreaterThan(1000);

    const fileBuf = await buildPatientFilePdf(patient, [analysis], "DL-20261210-FFFFFF");
    expect(fileBuf.subarray(0, 5).toString("utf-8")).toBe("%PDF-");
    expect(fileBuf.length).toBeGreaterThan(1000);
  });
});

describe("Vercel Service Binding URL (buildInferenceUrl)", () => {
  it("preserves base path prefixes and handles leading/trailing slashes", () => {
    const original = process.env.INFERENCE_URL;
    try {
      process.env.INFERENCE_URL = "http://localhost:8000";
      expect(buildInferenceUrl("predict").toString()).toBe("http://localhost:8000/predict");

      process.env.INFERENCE_URL = "https://internal.vercel.app/_svc/inference";
      expect(buildInferenceUrl("predict").toString()).toBe(
        "https://internal.vercel.app/_svc/inference/predict",
      );

      process.env.INFERENCE_URL = "https://internal.vercel.app/_svc/inference/";
      expect(buildInferenceUrl("/health").toString()).toBe(
        "https://internal.vercel.app/_svc/inference/health",
      );
    } finally {
      if (original === undefined) {
        delete process.env.INFERENCE_URL;
      } else {
        process.env.INFERENCE_URL = original;
      }
    }
  });
});

describe("Stateless Signed Sessions & Revocation", () => {
  it("verifies signed tokens and rejects tampered or revoked tokens", () => {
    const user = {
      id: "usr-stateless-1",
      email: "dr.karim",
      name: "Dr. Karim",
      specialty: "Dermatology",
      role: Role.DOCTOR,
      mustChangePassword: false,
    };
    const { rawToken } = createSignedSession(user);
    expect(verifySignedSession(rawToken)?.id).toBe("usr-stateless-1");
    expect(verifySignedSession(`${rawToken}tamper`)).toBeNull();

    markUserRevoked("usr-stateless-1");
    expect(verifySignedSession(rawToken)).toBeNull();
    clearUserRevocation("usr-stateless-1");
  });
});
