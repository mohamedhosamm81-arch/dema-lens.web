import React from "react";
import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { readScanImage } from "./storage";

const styles = StyleSheet.create({
  page: {
    padding: 32,
    fontSize: 10,
    color: "#17383D",
    backgroundColor: "#FFFFFF",
    fontFamily: "Helvetica",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#DCE9E8",
    paddingBottom: 12,
    marginBottom: 16,
  },
  brand: { fontSize: 18, fontWeight: "bold", color: "#0E7C86" },
  subtitle: { fontSize: 9, color: "#668084", marginTop: 2 },
  badge: {
    backgroundColor: "#EEF7F6",
    color: "#08616A",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    fontSize: 8,
    fontWeight: "bold",
  },
  title: { fontSize: 15, fontWeight: "bold", marginBottom: 4 },
  metaText: { fontSize: 9, color: "#668084", marginBottom: 12 },
  card: {
    backgroundColor: "#F7FBFA",
    borderWidth: 1,
    borderColor: "#DCE9E8",
    borderRadius: 8,
    padding: 12,
    marginBottom: 14,
  },
  row: { flexDirection: "row", justifyContent: "space-between", marginBottom: 4 },
  label: { fontSize: 8, color: "#668084", textTransform: "uppercase" },
  value: { fontSize: 10, fontWeight: "bold", marginTop: 2 },
  sectionTitle: { fontSize: 11, fontWeight: "bold", color: "#08616A", marginBottom: 6, marginTop: 8 },
  photo: { width: 130, height: 130, borderRadius: 8, objectFit: "cover", marginRight: 14 },
  predRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: "#EEF7F6",
  },
  disclaimer: {
    marginTop: "auto",
    backgroundColor: "#FFF5D9",
    borderRadius: 8,
    padding: 10,
    fontSize: 9,
    color: "#986A0A",
  },
});

export interface PdfPredictionItem {
  displayName: string;
  probability: number;
  riskLevel: string;
  riskBadge: string;
}

export interface PdfPatientInfo {
  fullName: string;
  mrn: string;
  age: number | null;
  sex: string | null;
  skinToneIndex: number;
  doctorName: string;
}

export interface PdfAnalysisItem {
  reportId: string;
  bodyLocation: string;
  imagePath: string;
  aiTopLabel: string;
  aiConfidence: number;
  aiRiskLevel: string;
  isUncertain: boolean;
  modelVersion: string;
  reviewStatus: string;
  doctorDecisionLabel: string | null;
  doctorNotes: string | null;
  createdAt: Date;
  predictions: PdfPredictionItem[];
}

async function toImageDataUri(relativePath: string): Promise<string | null> {
  const file = await readScanImage(relativePath);
  if (!file) return null;
  return `data:${file.mimeType};base64,${file.buffer.toString("base64")}`;
}

export async function buildSingleAnalysisPdf(
  patient: PdfPatientInfo,
  analysis: PdfAnalysisItem,
): Promise<Buffer> {
  const imgUri = await toImageDataUri(analysis.imagePath);

  const doc = (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>DermaLens Clinical</Text>
            <Text style={styles.subtitle}>Clear guidance for your skin</Text>
          </View>
          <Text style={styles.badge}>REPORT ID: {analysis.reportId}</Text>
        </View>

        <Text style={styles.title}>Dermatology Lesion Screening Report</Text>
        <Text style={styles.metaText}>
          Generated: {new Date().toISOString().slice(0, 10)} · Scan Date:{" "}
          {analysis.createdAt.toISOString().slice(0, 10)} · Model: {analysis.modelVersion}
        </Text>

        <View style={styles.card}>
          <View style={styles.row}>
            <View>
              <Text style={styles.label}>Patient</Text>
              <Text style={styles.value}>{patient.fullName}</Text>
            </View>
            <View>
              <Text style={styles.label}>MRN</Text>
              <Text style={styles.value}>{patient.mrn}</Text>
            </View>
            <View>
              <Text style={styles.label}>Age / Sex</Text>
              <Text style={styles.value}>
                {patient.age ?? "N/A"} / {patient.sex ?? "N/A"}
              </Text>
            </View>
            <View>
              <Text style={styles.label}>Body Location</Text>
              <Text style={styles.value}>{analysis.bodyLocation}</Text>
            </View>
          </View>
        </View>

        <View style={{ flexDirection: "row", marginBottom: 14 }}>
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          {imgUri ? <Image src={imgUri} style={styles.photo} /> : null}
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionTitle}>AI Top-3 Predictions (31-Class DINOv2)</Text>
            <Text style={{ fontSize: 12, fontWeight: "bold", marginBottom: 4 }}>
              Top Match: {analysis.aiTopLabel} ({Math.round(analysis.aiConfidence * 100)}%)
              {analysis.isUncertain ? " · UNCERTAIN" : ""}
            </Text>
            <Text style={{ fontSize: 9, color: "#668084", marginBottom: 8 }}>
              Risk Classification: {analysis.aiRiskLevel.toUpperCase()}
            </Text>
            {analysis.predictions.slice(0, 3).map((p, idx) => (
              <View key={idx} style={styles.predRow}>
                <Text>
                  {idx + 1}. {p.displayName} ({p.riskBadge})
                </Text>
                <Text style={{ fontWeight: "bold" }}>{Math.round(p.probability * 100)}%</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Clinician Review & Decision</Text>
          <Text style={{ marginBottom: 4 }}>
            Attending Doctor: {patient.doctorName} · Status: {analysis.reviewStatus}
          </Text>
          <Text style={{ fontWeight: "bold", marginBottom: 4 }}>
            Doctor Decision: {analysis.doctorDecisionLabel ?? "Pending clinician review"}
          </Text>
          <Text>Notes: {analysis.doctorNotes || "No clinical notes recorded."}</Text>
        </View>

        <Text style={styles.disclaimer}>
          Medical Disclaimer: DermaLens AI provides clinical decision support only and is NOT a
          standalone medical diagnosis. Final diagnostic and treatment decisions rest solely with a
          qualified healthcare professional.
        </Text>
      </Page>
    </Document>
  );

  return renderToBuffer(doc);
}

export async function buildPatientFilePdf(
  patient: PdfPatientInfo,
  analyses: PdfAnalysisItem[],
  fileReportId: string,
): Promise<Buffer> {
  const imgUris = await Promise.all(analyses.map((a) => toImageDataUri(a.imagePath)));

  const doc = (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>DermaLens Clinical</Text>
            <Text style={styles.subtitle}>Full Patient Dermatology Record</Text>
          </View>
          <Text style={styles.badge}>FILE REPORT ID: {fileReportId}</Text>
        </View>

        <Text style={styles.title}>Patient File: {patient.fullName}</Text>
        <Text style={styles.metaText}>
          MRN: {patient.mrn} · Attending: {patient.doctorName} · Total Analyses: {analyses.length}
        </Text>

        <View style={styles.card}>
          <View style={styles.row}>
            <View>
              <Text style={styles.label}>Age / Sex</Text>
              <Text style={styles.value}>
                {patient.age ?? "N/A"} / {patient.sex ?? "N/A"}
              </Text>
            </View>
            <View>
              <Text style={styles.label}>Skin Tone (Fitzpatrick)</Text>
              <Text style={styles.value}>Type {patient.skinToneIndex}</Text>
            </View>
            <View>
              <Text style={styles.label}>Generated</Text>
              <Text style={styles.value}>{new Date().toISOString().slice(0, 10)}</Text>
            </View>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Chronological Analyses Timeline</Text>
        {analyses.map((a, idx) => {
          const imgUri = imgUris[idx] ?? null;
          return (
            <View key={a.reportId} style={styles.card} wrap={false}>
              <View style={{ flexDirection: "row" }}>
                {/* eslint-disable-next-line jsx-a11y/alt-text */}
                {imgUri ? <Image src={imgUri} style={{ ...styles.photo, width: 84, height: 84 }} /> : null}
                <View style={{ flex: 1 }}>
                  <View style={styles.row}>
                    <Text style={{ fontWeight: "bold" }}>
                      {a.bodyLocation} · {a.createdAt.toISOString().slice(0, 10)}
                    </Text>
                    <Text style={{ fontSize: 8, color: "#668084" }}>{a.reportId}</Text>
                  </View>
                  <Text style={{ marginBottom: 2 }}>
                    AI Result: {a.aiTopLabel} ({Math.round(a.aiConfidence * 100)}% ·{" "}
                    {a.aiRiskLevel.toUpperCase()})
                    {a.isUncertain ? " [UNCERTAIN]" : ""} · Model: {a.modelVersion}
                  </Text>
                  <Text style={{ marginBottom: 2 }}>
                    Doctor Decision ({a.reviewStatus}):{" "}
                    {a.doctorDecisionLabel ?? "Pending review"}
                  </Text>
                  {a.doctorNotes ? (
                    <Text style={{ color: "#668084" }}>Notes: {a.doctorNotes}</Text>
                  ) : null}
                </View>
              </View>
            </View>
          );
        })}

        <Text style={styles.disclaimer}>
          Medical Disclaimer: DermaLens AI provides clinical decision support only and is NOT a
          standalone medical diagnosis. Report ID: {fileReportId}.
        </Text>
      </Page>
    </Document>
  );

  return renderToBuffer(doc);
}
