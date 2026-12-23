import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Compass, MapPin, Mountain } from "lucide-react";
import { ASSESSMENT_CONFIG } from "@/lib/config/assessment";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  PhotoUploadPanel,
  type PhotoGridItem,
} from "@/components/upload/photo-upload-panel";
import {
  AiAnalysisPanel,
  type AnalysisPhotoSummary,
  type AssessmentFieldRow,
} from "@/components/analysis/ai-analysis-panel";
import { ReviewReportPanel } from "@/components/review/review-report-panel";
import type { ExportAuditItem } from "@/lib/export/report-export";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

async function AssessmentDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    redirect("/login");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/login?next=/assessments/${id}`);
  }

  const { data: assessment } = await supabase
    .from("assessments")
    .select(
      "id, title, formatted_address, latitude, longitude, elevation_meters, street_view_available, status, approved_at, created_at"
    )
    .eq("id", id)
    .single();

  if (!assessment) {
    notFound();
  }

  const { data: photoRows } = await supabase
    .from("assessment_photos")
    .select(
      "id, storage_path, original_filename, size_bytes, analysis_status, error_message"
    )
    .eq("assessment_id", assessment.id)
    .order("created_at", { ascending: true });

  const { data: fieldRows } = await supabase
    .from("assessment_fields")
    .select(
      "field_key, section, value, confidence, source_photo_ids, source_type, needs_verification"
    )
    .eq("assessment_id", assessment.id);

  const { data: auditRows } = await supabase
    .from("assessment_audit_log")
    .select(
      "id, record_type, field_key, previous_value, new_value, source_type, created_at"
    )
    .eq("assessment_id", assessment.id)
    .order("created_at", { ascending: false });

  const initialPhotos: PhotoGridItem[] = [];
  const analysisPhotos: AnalysisPhotoSummary[] = [];
  if (photoRows && photoRows.length > 0) {
    const paths = photoRows.map((p) => p.storage_path);
    const { data: signedList } = await supabase.storage
      .from(ASSESSMENT_CONFIG.STORAGE_BUCKET)
      .createSignedUrls(paths, ASSESSMENT_CONFIG.SIGNED_URL_TTL_SECONDS);

    const signedByPath = new Map(
      (signedList ?? []).map((entry) => [entry.path, entry.signedUrl])
    );

    for (const row of photoRows) {
      initialPhotos.push({
        id: row.id,
        storage_path: row.storage_path,
        original_filename: row.original_filename,
        size_bytes: row.size_bytes,
        analysis_status: row.analysis_status,
        signedUrl: signedByPath.get(row.storage_path) ?? null,
      });
      analysisPhotos.push({
        id: row.id,
        original_filename: row.original_filename,
        analysis_status: row.analysis_status,
        error_message: row.error_message,
      });
    }
  }

  const initialFields: AssessmentFieldRow[] = (fieldRows ?? []).map((f) => ({
    ...f,
    confidence: Number(f.confidence),
  }));

  const initialAuditLog: ExportAuditItem[] = auditRows ?? [];

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
      <div>
        <Link
          href="/dashboard"
          className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Dashboard
        </Link>
      </div>

      <Card className="border-border/90 bg-white shadow-sm">
        <CardHeader className="gap-3 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge
              variant="outline"
              className="rounded-full border-[var(--gold)]/40 bg-[var(--gold-soft)] px-3 py-1 text-xs font-semibold capitalize text-primary"
            >
              {assessment.status.replace("_", " ")} · AI Draft
            </Badge>
            <span className="text-xs text-muted-foreground">
              Created {new Date(assessment.created_at).toLocaleDateString()}
            </span>
          </div>
          <CardTitle className="text-2xl font-semibold text-primary sm:text-3xl">
            {assessment.title}
          </CardTitle>
          <CardDescription className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <MapPin className="h-4 w-4 shrink-0 text-[var(--gold)]" />
            <span>
              {assessment.formatted_address ?? "Address pending confirmation"}
            </span>
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-wrap gap-3 px-6 pb-6 pt-0 text-xs">
          {assessment.latitude !== null && assessment.longitude !== null ? (
            <Badge variant="outline" className="rounded-full px-3 py-1">
              {assessment.latitude.toFixed(5)}, {assessment.longitude.toFixed(5)}
            </Badge>
          ) : null}
          {assessment.elevation_meters !== null ? (
            <Badge variant="outline" className="rounded-full px-3 py-1">
              <Mountain className="mr-1 h-3.5 w-3.5 text-[var(--gold)]" />
              {assessment.elevation_meters} m elevation
            </Badge>
          ) : null}
          <Badge variant="outline" className="rounded-full px-3 py-1">
            <Compass className="mr-1 h-3.5 w-3.5 text-[var(--gold)]" />
            {assessment.street_view_available
              ? "Street View available"
              : "No Street View available"}
          </Badge>
        </CardContent>
      </Card>

      <PhotoUploadPanel
        assessmentId={assessment.id}
        initialPhotos={initialPhotos}
      />

      <AiAnalysisPanel
        assessmentId={assessment.id}
        initialPhotos={analysisPhotos}
        initialFields={initialFields}
      />

      <ReviewReportPanel
        assessment={assessment}
        initialFields={initialFields}
        initialAuditLog={initialAuditLog}
      />
    </div>
  );
}

export default function AssessmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <Card className="border-border/90 bg-white shadow-sm">
            <CardContent className="p-8 text-sm text-muted-foreground">
              Loading assessment...
            </CardContent>
          </Card>
        </div>
      }
    >
      <AssessmentDetailContent params={params} />
    </Suspense>
  );
}
