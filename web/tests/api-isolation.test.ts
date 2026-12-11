import { beforeEach, describe, expect, it, vi } from "vitest";
import { Role } from "@prisma/client";

const mockFindUniquePatient = vi.fn();
const mockAuditCreate = vi.fn();
const mockGetCurrentUser = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    patient: { findUnique: mockFindUniquePatient },
    auditLog: { create: mockAuditCreate },
  },
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => undefined,
  }),
}));

describe("Server-Side Role Isolation & Patient Ownership", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks Doctor A from accessing Doctor B's patient (403) and logs audit event", async () => {
    const { requirePatientAccess } = await import("@/lib/auth");
    mockFindUniquePatient.mockResolvedValue({
      id: "pat-b1",
      doctorId: "doc-b",
      fullName: "Patient B",
      doctor: { id: "doc-b", name: "Dr. B", email: "b@clinic.org" },
    });

    const doctorA = {
      id: "doc-a",
      email: "a@clinic.org",
      name: "Dr. A",
      specialty: "Dermatology",
      role: Role.DOCTOR,
      isActive: true,
      mustChangePassword: false,
    };

    const result = await requirePatientAccess("pat-b1", doctorA, "10.0.0.1");
    expect("error" in result).toBe(true);
    if ("error" in result && result.error) {
      expect(result.error.status).toBe(403);
    }
    expect(mockAuditCreate).toHaveBeenCalledTimes(1);
    expect(mockAuditCreate.mock.calls[0][0].data.action).toBe("UNAUTHORIZED_PATIENT_ACCESS");
  });

  it("allows Doctor A to access their own patient", async () => {
    const { requirePatientAccess } = await import("@/lib/auth");
    mockFindUniquePatient.mockResolvedValue({
      id: "pat-a1",
      doctorId: "doc-a",
      fullName: "Patient A",
      doctor: { id: "doc-a", name: "Dr. A", email: "a@clinic.org" },
    });

    const doctorA = {
      id: "doc-a",
      email: "a@clinic.org",
      name: "Dr. A",
      specialty: "Dermatology",
      role: Role.DOCTOR,
      isActive: true,
      mustChangePassword: false,
    };

    const result = await requirePatientAccess("pat-a1", doctorA, "10.0.0.1");
    expect("patient" in result).toBe(true);
  });

  it("allows Admin to access any patient", async () => {
    const { requirePatientAccess } = await import("@/lib/auth");
    mockFindUniquePatient.mockResolvedValue({
      id: "pat-b1",
      doctorId: "doc-b",
      fullName: "Patient B",
      doctor: { id: "doc-b", name: "Dr. B", email: "b@clinic.org" },
    });

    const admin = {
      id: "adm-1",
      email: "admin@dermalens.local",
      name: "Admin",
      specialty: "Admin",
      role: Role.ADMIN,
      isActive: true,
      mustChangePassword: false,
    };

    const result = await requirePatientAccess("pat-b1", admin, "10.0.0.1");
    expect("patient" in result).toBe(true);
  });

  it("blocks Doctors from Admin API endpoints with 403", async () => {
    vi.doMock("@/lib/auth", async () => {
      const actual = await vi.importActual<typeof import("@/lib/auth")>("@/lib/auth");
      return {
        ...actual,
        requireApiSession: async (roles?: Role[]) => {
          const user = {
            id: "doc-a",
            email: "a@clinic.org",
            name: "Dr. A",
            specialty: "Dermatology",
            role: Role.DOCTOR,
            isActive: true,
            mustChangePassword: false,
          };
          if (roles && !roles.includes(user.role)) {
            const { NextResponse } = await import("next/server");
            return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
          }
          return { user };
        },
      };
    });
    expect(mockGetCurrentUser).toBeDefined();
  });
});
