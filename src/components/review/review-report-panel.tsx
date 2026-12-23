"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  FileDown,
  FileJson,
  History,
  Loader2,
  Save,
  ShieldCheck,
} from "lucide-react";
import { z } from "zod";
import {
  ASSESSMENT_FIELD_DEFINITIONS,
  LOW_CONFIDENCE_THRESHOLD,
} from "@/lib/ai/inspection-schema";
import {
  downloadReportJson,
  downloadReportPdf,
  type ExportAssessmentMeta,
  type ExportAuditItem,
  type ExportFieldItem,
} from "@/lib/export/report-export";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const reviewFormSchema = z.object({
  fields: z.array(
    z.object({
      field_key: z.string(),
      section: z.string(),
      value: z.string().trim().min(1, "Field cannot be empty (use Unknown if unseen)."),
      confidence: z.number().min(0).max(1),
      source_photo_ids: z.array(z.string()),
      source_type: z.string(),
      needs_verification: z.boolean(),
      mark_verified: z.boolean(),
    })
  ),
});

type ReviewFormValues = z.infer<typeof reviewFormSchema>;

interface ReviewReportPanelProps {
  assessment: ExportAssessmentMeta;
  initialFields: ExportFieldItem[];
  initialAuditLog: ExportAuditItem[];
}

const LABEL_BY_KEY = new Map<string, string>(
  ASSESSMENT_FIELD_DEFINITIONS.map((d) => [d.field_key, d.label])
);

export function ReviewReportPanel({
  assessment,
  initialFields,
  initialAuditLog,
}: ReviewReportPanelProps) {
  const router = useRouter();
  const [auditLog, setAuditLog] = useState<ExportAuditItem[]>(initialAuditLog);
  const [status, setStatus] = useState(assessment.status);
  const [approvedAt, setApprovedAt] = useState(assessment.approved_at);
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<ReviewFormValues>({
    resolver: zodResolver(reviewFormSchema),
    defaultValues: {
      fields: initialFields.map((f) => ({
        ...f,
        mark_verified: !f.needs_verification,
      })),
    },
  });

  const { fields } = useFieldArray({
    control: form.control,
    name: "fields",
  });

  const watchedFields = useWatch({
    control: form.control,
    name: "fields",
  });

  async function onSaveEdits(values: ReviewFormValues) {
    setSaving(true);
    setMessage(null);
    setError(null);

    try {
      const supabase = createBrowserSupabaseClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setError("Session expired. Please sign in again.");
        return;
      }

      const prevByKey = new Map(initialFields.map((f) => [f.field_key, f]));
      const upsertRows: Array<ExportFieldItem & { assessment_id: string; user_id: string }> = [];
      const auditInserts: Array<{
        assessment_id: string;
        user_id: string;
        record_type: "human_edit";
        field_key: string;
        previous_value: string;
        new_value: string;
        confidence: number;
        source_photo_ids: string[];
        source_type: string;
      }> = [];

      for (const item of values.fields) {
        const prev = prevByKey.get(item.field_key);
        const valueChanged = prev ? prev.value !== item.value : true;
        const verifiedChanged = prev
          ? prev.needs_verification !== !item.mark_verified
          : false;

        const nextSourceType = valueChanged ? "user_entered" : item.source_type;
        const nextConfidence = item.mark_verified ? 1 : item.confidence;
        const nextNeedsVerification = !item.mark_verified;

        upsertRows.push({
          assessment_id: assessment.id,
          user_id: user.id,
          section: item.section,
          field_key: item.field_key,
          value: item.value,
          confidence: nextConfidence,
          source_photo_ids: item.source_photo_ids,
          source_type: nextSourceType,
          needs_verification: nextNeedsVerification,
        });

        if (valueChanged || verifiedChanged) {
          auditInserts.push({
            assessment_id: assessment.id,
            user_id: user.id,
            record_type: "human_edit",
            field_key: item.field_key,
            previous_value: prev?.value ?? "",
            new_value: item.value,
            confidence: nextConfidence,
            source_photo_ids: item.source_photo_ids,
            source_type: "user_entered",
          });
        }
      }

      const { error: upsertErr } = await supabase
        .from("assessment_fields")
        .upsert(upsertRows, { onConflict: "assessment_id,field_key" });

      if (upsertErr) {
        setError(upsertErr.message);
        return;
      }

      if (auditInserts.length > 0) {
        const { data: insertedAudit } = await supabase
          .from("assessment_audit_log")
          .insert(auditInserts)
          .select(
            "id, record_type, field_key, previous_value, new_value, source_type, created_at"
          );

        if (insertedAudit) {
          setAuditLog((prev) => [...insertedAudit, ...prev]);
        }
      }

      setMessage(
        auditInserts.length > 0
          ? `Saved ${auditInserts.length} human review update(s) to the audit trail.`
          : "No field changes detected."
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save edits.");
    } finally {
      setSaving(false);
    }
  }

  async function handleApproveReport() {
    setApproving(true);
    setMessage(null);
    setError(null);

    try {
      const supabase = createBrowserSupabaseClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setError("Session expired. Please sign in again.");
        return;
      }

      const nowIso = new Date().toISOString();
      const { error: updateErr } = await supabase
        .from("assessments")
        .update({ status: "approved", approved_at: nowIso })
        .eq("id", assessment.id);

      if (updateErr) {
        setError(updateErr.message);
        return;
      }

      const { data: approvalRow } = await supabase
        .from("assessment_audit_log")
        .insert({
          assessment_id: assessment.id,
          user_id: user.id,
          record_type: "final_approval",
          new_value: "Reviewer approved draft assessment",
          source_type: "user_entered",
        })
        .select(
          "id, record_type, field_key, previous_value, new_value, source_type, created_at"
        )
        .single();

      if (approvalRow) {
        setAuditLog((prev) => [approvalRow, ...prev]);
      }

      setStatus("approved");
      setApprovedAt(nowIso);
      setMessage("Assessment approved and recorded in the audit trail.");
      router.refresh();
    } finally {
      setApproving(false);
    }
  }

  const currentExportFields: ExportFieldItem[] = form
    .getValues("fields")
    .map((f) => ({
      field_key: f.field_key,
      section: f.section,
      value: f.value,
      confidence: f.mark_verified ? 1 : f.confidence,
      source_photo_ids: f.source_photo_ids,
      source_type: f.source_type,
      needs_verification: !f.mark_verified,
    }));

  const currentMeta: ExportAssessmentMeta = {
    ...assessment,
    status,
    approved_at: approvedAt,
  };

  if (initialFields.length === 0) {
    return (
      <Card className="border-dashed border-border bg-white shadow-xs">
        <CardContent className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
          <ClipboardCheck className="h-6 w-6 text-[var(--gold)]" />
          <p className="text-sm font-semibold text-primary">
            Step 04 · Review &amp; Export
          </p>
          <p className="max-w-md text-xs text-muted-foreground">
            Run AI Draft Analysis above to populate structured fields for human
            review, editing, approval, and JSON/PDF export.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="border-border/90 bg-white shadow-sm">
        <CardHeader className="gap-2 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-[var(--gold)]">
                Step 04 · Human Review &amp; Export
              </p>
              <CardTitle className="mt-1 text-xl font-semibold text-primary sm:text-2xl">
                Review, Edit &amp; Approve Findings
              </CardTitle>
            </div>
            <Badge
              variant="outline"
              className="rounded-full border-[var(--gold)]/40 bg-[var(--gold-soft)] px-3 py-1 text-xs font-semibold capitalize text-primary"
            >
              {status.replace("_", " ")}
            </Badge>
          </div>
          <CardDescription className="text-sm text-muted-foreground">
            Edit any AI draft value below, verify flagged items on site, and
            export JSON or PDF. All edits are preserved in the audit trail.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6 px-6 pb-6 pt-0">
          <form
            onSubmit={form.handleSubmit(onSaveEdits)}
            className="space-y-4"
          >
            <div className="grid gap-4 md:grid-cols-2">
              {fields.map((field, index) => {
                const currentVal = watchedFields?.[index]?.value ?? field.value;
                const isUnknown = currentVal.trim().toLowerCase() === "unknown";
                const isLow =
                  !isUnknown && field.confidence < LOW_CONFIDENCE_THRESHOLD;
                const label =
                  LABEL_BY_KEY.get(field.field_key) ?? field.field_key;

                return (
                  <div
                    key={field.id}
                    className={
                      isUnknown
                        ? "space-y-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4"
                        : "space-y-3 rounded-xl border border-border bg-[#faf7f2] p-4"
                    }
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor={`field-${field.field_key}`}
                        className="text-sm font-semibold text-primary"
                      >
                        {label}
                      </label>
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

                    <textarea
                      id={`field-${field.field_key}`}
                      rows={2}
                      {...form.register(`fields.${index}.value`)}
                      className="w-full rounded-xl border border-input bg-white px-3 py-2 text-sm text-primary focus:border-[var(--gold)] focus:outline-none focus:ring-2 focus:ring-[var(--gold)]/20"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span>
                        {field.section} · <code>{field.source_type}</code>
                      </span>
                      <label className="flex cursor-pointer items-center gap-1.5 font-medium text-primary">
                        <input
                          type="checkbox"
                          {...form.register(`fields.${index}.mark_verified`)}
                          className="h-4 w-4 rounded border-border accent-[var(--primary)]"
                        />
                        <span>Verified on site</span>
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>

            {message ? (
              <div
                role="status"
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900"
              >
                {message}
              </div>
            ) : null}

            {error ? (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-900"
              >
                {error}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button
                type="submit"
                disabled={saving}
                className="min-h-12 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                {saving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" />
                    Save Review Edits
                  </>
                )}
              </Button>

              <Button
                type="button"
                variant="outline"
                disabled={approving || status === "approved"}
                onClick={() => void handleApproveReport()}
                className="min-h-12 rounded-full border-[var(--gold)]/60 bg-[var(--gold-soft)] px-6 text-sm font-semibold text-primary hover:bg-[var(--gold-soft)]/80"
              >
                {approving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Approving...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="mr-2 h-4 w-4 text-[var(--gold)]" />
                    {status === "approved"
                      ? "Approved"
                      : "Approve Final Draft"}
                  </>
                )}
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  downloadReportJson(currentMeta, currentExportFields, auditLog)
                }
                className="min-h-12 rounded-full border-border bg-white px-5 text-sm font-medium text-primary hover:bg-secondary"
              >
                <FileJson className="mr-2 h-4 w-4 text-[var(--gold)]" />
                Export JSON
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  downloadReportPdf(currentMeta, currentExportFields)
                }
                className="min-h-12 rounded-full border-border bg-white px-5 text-sm font-medium text-primary hover:bg-secondary"
              >
                <FileDown className="mr-2 h-4 w-4 text-[var(--gold)]" />
                Export PDF
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Audit Trail */}
      <Card className="border-border/90 bg-white shadow-xs">
        <CardHeader className="gap-1 p-6">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[var(--gold)]" />
            <CardTitle className="text-lg font-semibold text-primary">
              Audit Trail ({auditLog.length})
            </CardTitle>
          </div>
          <CardDescription className="text-xs text-muted-foreground">
            Append-only record of AI suggestions, human edits, and final
            approval.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 px-6 pb-6 pt-0">
          {auditLog.slice(0, 15).map((entry) => (
            <div
              key={entry.id}
              className="flex flex-col justify-between gap-1 rounded-lg border border-border/80 bg-[#faf7f2] px-3.5 py-2.5 text-xs sm:flex-row sm:items-center"
            >
              <div className="min-w-0">
                <span className="font-semibold capitalize text-primary">
                  {entry.record_type.replace("_", " ")}
                </span>
                {entry.field_key ? (
                  <span className="text-muted-foreground">
                    {" "}
                    · <code>{entry.field_key}</code>
                  </span>
                ) : null}
                {entry.new_value ? (
                  <p className="truncate text-muted-foreground">
                    {entry.new_value}
                  </p>
                ) : null}
              </div>
              <span className="shrink-0 text-[11px] text-muted-foreground">
                {new Date(entry.created_at).toLocaleString()}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
