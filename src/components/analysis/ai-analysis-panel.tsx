"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import {
  ASSESSMENT_FIELD_DEFINITIONS,
  LOW_CONFIDENCE_THRESHOLD,
} from "@/lib/ai/inspection-schema";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export interface AnalysisPhotoSummary {
  id: string;
  original_filename: string;
  analysis_status: string;
  error_message: string | null;
}

export interface AssessmentFieldRow {
  field_key: string;
  section: string;
  value: string;
  confidence: number;
  source_photo_ids: string[];
  source_type: string;
  needs_verification: boolean;
}

interface AiAnalysisPanelProps {
  assessmentId: string;
  initialPhotos: AnalysisPhotoSummary[];
  initialFields: AssessmentFieldRow[];
}

const CONCURRENCY = 3;

const LABEL_BY_KEY = new Map<string, string>(
  ASSESSMENT_FIELD_DEFINITIONS.map((d) => [d.field_key, d.label])
);

export function AiAnalysisPanel({
  assessmentId,
  initialPhotos,
  initialFields,
}: AiAnalysisPanelProps) {
  const router = useRouter();
  const [photos, setPhotos] = useState<AnalysisPhotoSummary[]>(initialPhotos);
  const [fields, setFields] = useState<AssessmentFieldRow[]>(initialFields);
  const [running, setRunning] = useState(false);
  const [completedCount, setCompletedCount] = useState(0);
  const [totalToRun, setTotalToRun] = useState(0);
  const [quotaHit, setQuotaHit] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const doneCount = photos.filter((p) => p.analysis_status === "done").length;
  const failedCount = photos.filter(
    (p) => p.analysis_status === "failed"
  ).length;
  const pendingCount = photos.filter(
    (p) => p.analysis_status === "pending" || p.analysis_status === "processing"
  ).length;

  async function runAnalysis(onlyFailed: boolean) {
    const targets = photos.filter((p) =>
      onlyFailed
        ? p.analysis_status === "failed"
        : p.analysis_status !== "done"
    );

    if (targets.length === 0) return;

    setRunning(true);
    setQuotaHit(false);
    setError(null);
    setCompletedCount(0);
    setTotalToRun(targets.length);

    let cursor = 0;
    let stopForQuota = false;

    async function worker() {
      while (cursor < targets.length && !stopForQuota) {
        const current = targets[cursor++];
        if (!current) break;

        try {
          const res = await fetch(
            `/api/assessments/${assessmentId}/analyze-photo`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ photoId: current.id }),
            }
          );

          const payload = (await res.json()) as {
            error?: string;
            code?: string;
          };

          if (res.status === 429 || payload.code === "QUOTA_EXCEEDED") {
            stopForQuota = true;
            setQuotaHit(true);
            setError(
              payload.error ??
                "Gemini API quota exceeded. Partial results were saved."
            );
            setPhotos((prev) =>
              prev.map((p) =>
                p.id === current.id
                  ? {
                      ...p,
                      analysis_status: "failed",
                      error_message: "Quota exceeded",
                    }
                  : p
              )
            );
            break;
          }

          if (!res.ok) {
            setPhotos((prev) =>
              prev.map((p) =>
                p.id === current.id
                  ? {
                      ...p,
                      analysis_status: "failed",
                      error_message: payload.error ?? "Analysis failed",
                    }
                  : p
              )
            );
          } else {
            setPhotos((prev) =>
              prev.map((p) =>
                p.id === current.id
                  ? { ...p, analysis_status: "done", error_message: null }
                  : p
              )
            );
          }
        } catch {
          setPhotos((prev) =>
            prev.map((p) =>
              p.id === current.id
                ? {
                    ...p,
                    analysis_status: "failed",
                    error_message: "Network error",
                  }
                : p
            )
          );
        } finally {
          setCompletedCount((c) => c + 1);
        }
      }
    }

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, targets.length) }, () =>
        worker()
      )
    );

    // Merge whatever photos succeeded (supports partial analysis).
    try {
      const mergeRes = await fetch(`/api/assessments/${assessmentId}/merge`, {
        method: "POST",
      });
      if (mergeRes.ok) {
        const mergeData = (await mergeRes.json()) as {
          fields: AssessmentFieldRow[];
        };
        setFields(mergeData.fields);
      }
    } catch {
      // Non-fatal if 0 photos succeeded.
    } finally {
      setRunning(false);
      router.refresh();
    }
  }

  return (
    <Card className="border-border/90 bg-white shadow-sm">
      <CardHeader className="gap-2 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--gold)]">
              Step 03 · AI Draft Analysis
            </p>
            <CardTitle className="mt-1 text-xl font-semibold text-primary sm:text-2xl">
              Gemini Vision Analysis ({doneCount}/{photos.length} photos done)
            </CardTitle>
          </div>
          <Badge variant="outline" className="rounded-full px-3 py-1 text-xs">
            Parallel per-photo · Zod validated
          </Badge>
        </div>
        <CardDescription className="text-sm text-muted-foreground">
          Each photo is analyzed individually, saved immediately, and merged
          into a draft report. Unseen items stay marked <code>Unknown</code>.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5 px-6 pb-6 pt-0">
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            disabled={running || photos.length === 0 || pendingCount + failedCount === 0}
            onClick={() => void runAnalysis(false)}
            className="min-h-12 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            {running ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Analyzing {completedCount}/{totalToRun}...
              </>
            ) : (
              <>
                <Sparkles className="mr-2 h-4 w-4 text-[#e6c375]" />
                {doneCount > 0 && pendingCount + failedCount > 0
                  ? "Analyze Remaining Photos"
                  : "Run AI Draft Analysis"}
              </>
            )}
          </Button>

          {failedCount > 0 && !running ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => void runAnalysis(true)}
              className="min-h-12 rounded-full border-border bg-white px-5 text-sm font-medium text-primary hover:bg-secondary"
            >
              <RefreshCw className="mr-2 h-4 w-4" />
              Retry {failedCount} Failed
            </Button>
          ) : null}
        </div>

        {quotaHit ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-950"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Gemini free-tier quota exceeded. Any completed photos were saved
              and merged below—wait a moment and click Retry.
            </span>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {doneCount > 0 && failedCount > 0 && !running ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-950">
            <strong>Partial Analysis:</strong> {doneCount} of {photos.length}{" "}
            photos succeeded. You can review partial findings below or retry the{" "}
            {failedCount} failed photo(s).
          </div>
        ) : null}

        {fields.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2">
            {fields.map((field) => {
              const isUnknown = field.value.trim().toLowerCase() === "unknown";
              const isLow =
                !isUnknown && field.confidence < LOW_CONFIDENCE_THRESHOLD;
              const label =
                LABEL_BY_KEY.get(field.field_key) ?? field.field_key;

              return (
                <div
                  key={field.field_key}
                  className={
                    isUnknown
                      ? "rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4"
                      : "rounded-xl border border-border bg-[#faf7f2] p-4"
                  }
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-primary">
                      {label}
                    </span>
                    {isUnknown ? (
                      <Badge
                        variant="outline"
                        className="rounded-full border-slate-300 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700"
                      >
                        Unknown · Not visible
                      </Badge>
                    ) : isLow ? (
                      <Badge className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900 hover:bg-amber-100">
                        <AlertCircle className="mr-1 h-3 w-3" />
                        Verify on site · {field.confidence.toFixed(2)}
                      </Badge>
                    ) : (
                      <Badge className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100">
                        <CheckCircle2 className="mr-1 h-3 w-3" />
                        High · {field.confidence.toFixed(2)}
                      </Badge>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {field.value}
                  </p>
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    {field.section} · Source: <code>{field.source_type}</code> ·{" "}
                    {field.source_photo_ids.length} photo(s)
                  </p>
                </div>
              );
            })}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
