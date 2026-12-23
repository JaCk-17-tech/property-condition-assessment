import { jsPDF } from "jspdf";
import {
  ASSESSMENT_FIELD_DEFINITIONS,
  LOW_CONFIDENCE_THRESHOLD,
} from "@/lib/ai/inspection-schema";

export interface ExportAssessmentMeta {
  id: string;
  title: string;
  formatted_address: string | null;
  latitude: number | null;
  longitude: number | null;
  elevation_meters: number | null;
  street_view_available: boolean | null;
  status: string;
  approved_at: string | null;
  created_at: string;
}

export interface ExportFieldItem {
  field_key: string;
  section: string;
  value: string;
  confidence: number;
  source_photo_ids: string[];
  source_type: string;
  needs_verification: boolean;
}

export interface ExportAuditItem {
  id: string;
  record_type: string;
  field_key: string | null;
  previous_value: string | null;
  new_value: string | null;
  source_type: string | null;
  created_at: string;
}

const DISCLAIMER =
  "AI output is a DRAFT for a human reviewer. InspectLens is not a licensed property inspection.";

const LABEL_BY_KEY = new Map<string, string>(
  ASSESSMENT_FIELD_DEFINITIONS.map((d) => [d.field_key, d.label])
);

function safeFilename(title: string, ext: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${slug || "inspectlens-report"}.${ext}`;
}

export function downloadReportJson(
  assessment: ExportAssessmentMeta,
  fields: ExportFieldItem[],
  auditLog: ExportAuditItem[]
) {
  const payload = {
    generator: "InspectLens",
    disclaimer: DISCLAIMER,
    exported_at: new Date().toISOString(),
    assessment,
    fields,
    audit_trail: auditLog,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = safeFilename(assessment.title, "json");
  anchor.click();
  URL.revokeObjectURL(url);
}

export function downloadReportPdf(
  assessment: ExportAssessmentMeta,
  fields: ExportFieldItem[]
) {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 50;

  const ensureSpace = (needed: number) => {
    if (y + needed > doc.internal.pageSize.getHeight() - 50) {
      doc.addPage();
      y = 50;
    }
  };

  // Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(19, 34, 56);
  doc.text("InspectLens — Property Condition Report", margin, y);
  y += 20;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(74, 89, 110);
  doc.text(
    `Status: ${assessment.status.toUpperCase()}  |  Exported: ${new Date().toLocaleDateString()}`,
    margin,
    y
  );
  y += 18;

  // Disclaimer banner
  doc.setFillColor(246, 238, 220);
  doc.rect(margin, y, maxWidth, 34, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(19, 34, 56);
  const disclaimerLines = doc.splitTextToSize(
    `IMPORTANT NOTICE: ${DISCLAIMER}`,
    maxWidth - 16
  );
  doc.text(disclaimerLines, margin + 8, y + 14);
  y += 48;

  // Property details
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(assessment.title, margin, y);
  y += 15;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(
    `Address: ${assessment.formatted_address ?? "Pending confirmation"}`,
    margin,
    y
  );
  y += 14;

  if (assessment.latitude !== null && assessment.longitude !== null) {
    const elevText =
      assessment.elevation_meters !== null
        ? `  |  Elevation: ${assessment.elevation_meters} m`
        : "";
    doc.text(
      `Coordinates: ${assessment.latitude.toFixed(5)}, ${assessment.longitude.toFixed(5)}${elevText}`,
      margin,
      y
    );
    y += 22;
  } else {
    y += 10;
  }

  // Findings
  for (const field of fields) {
    const label = LABEL_BY_KEY.get(field.field_key) ?? field.field_key;
    const isUnknown = field.value.trim().toLowerCase() === "unknown";
    const statusLabel = isUnknown
      ? "Unknown / Not visible"
      : field.needs_verification || field.confidence < LOW_CONFIDENCE_THRESHOLD
        ? `Verify on site (${field.confidence.toFixed(2)})`
        : `High (${field.confidence.toFixed(2)})`;

    const valueLines = doc.splitTextToSize(field.value, maxWidth - 12);
    const blockHeight = 36 + valueLines.length * 13;
    ensureSpace(blockHeight);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(19, 34, 56);
    doc.text(`${label} — [${statusLabel}]`, margin, y);
    y += 13;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(55, 65, 81);
    doc.text(valueLines, margin + 6, y);
    y += valueLines.length * 13;

    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Section: ${field.section}  |  Source: ${field.source_type}  |  Photos: ${field.source_photo_ids.length}`,
      margin + 6,
      y
    );
    y += 18;
  }

  doc.save(safeFilename(assessment.title, "pdf"));
}
