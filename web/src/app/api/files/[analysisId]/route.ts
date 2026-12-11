import { NextResponse } from "next/server";
import { requireApiSession, requirePatientAccess } from "@/lib/auth";
import { extractClientIp, writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { readScanImage } from "@/lib/storage";

export async function GET(
  request: Request,
  context: { params: Promise<{ analysisId: string }> },
) {
  const auth = await requireApiSession();
  if ("error" in auth) return auth.error;
  const { analysisId } = await context.params;
  const ip = extractClientIp(request.headers);

  const analysis = await prisma.analysis.findUnique({ where: { id: analysisId } });
  if (!analysis) {
    return NextResponse.json({ error: "Image not found" }, { status: 404 });
  }

  const access = await requirePatientAccess(analysis.patientId, auth.user, ip);
  if ("error" in access) return access.error;

  const file = readScanImage(analysis.imagePath);
  if (!file) {
    return NextResponse.json({ error: "File missing from storage" }, { status: 404 });
  }

  await writeAuditLog({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "FILE_ACCESS",
    targetType: "Analysis",
    targetId: analysisId,
    ipAddress: ip,
  });

  return new NextResponse(new Uint8Array(file.buffer), {
    status: 200,
    headers: {
      "Content-Type": file.mimeType,
      "Cache-Control": "private, max-age=300",
    },
  });
}
