"use client";

import { useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  FolderOpen,
  ImageIcon,
  Loader2,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { ASSESSMENT_CONFIG } from "@/lib/config/assessment";
import { compressImageFile } from "@/lib/images/compress-image";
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

export interface PhotoGridItem {
  id: string;
  storage_path: string;
  original_filename: string;
  size_bytes: number;
  analysis_status: string;
  signedUrl: string | null;
}

interface PhotoUploadPanelProps {
  assessmentId: string;
  initialPhotos: PhotoGridItem[];
}

export function PhotoUploadPanel({
  assessmentId,
  initialPhotos,
}: PhotoUploadPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [photos, setPhotos] = useState<PhotoGridItem[]>(initialPhotos);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const remainingSlots =
    ASSESSMENT_CONFIG.MAX_PHOTOS_PER_ASSESSMENT - photos.length;

  async function handleFilesSelected(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;

    if (!privacyAccepted) {
      setError(
        "Please acknowledge the Google Gemini privacy notice before uploading photos."
      );
      return;
    }

    if (remainingSlots <= 0) {
      setError(
        `Photo limit reached (${ASSESSMENT_CONFIG.MAX_PHOTOS_PER_ASSESSMENT} photos max per assessment).`
      );
      return;
    }

    const selected = Array.from(fileList).slice(0, remainingSlots);
    const skippedCount = fileList.length - selected.length;

    setUploading(true);
    setError(null);

    try {
      const supabase = createBrowserSupabaseClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setError("Your session expired. Please sign in again.");
        return;
      }

      const newlyAdded: PhotoGridItem[] = [];
      const fileErrors: string[] = [];

      for (let i = 0; i < selected.length; i++) {
        const file = selected[i];
        setUploadStatus(
          `Compressing & uploading ${i + 1} of ${selected.length}: ${file.name}`
        );

        try {
          const compressed = await compressImageFile(file);
          const photoId = crypto.randomUUID();
          const storagePath = `${user.id}/${assessmentId}/${photoId}.jpg`;

          const { error: uploadError } = await supabase.storage
            .from(ASSESSMENT_CONFIG.STORAGE_BUCKET)
            .upload(storagePath, compressed.blob, {
              contentType: "image/jpeg",
              upsert: false,
            });

          if (uploadError) {
            fileErrors.push(`${file.name}: ${uploadError.message}`);
            continue;
          }

          const { data: inserted, error: dbError } = await supabase
            .from("assessment_photos")
            .insert({
              id: photoId,
              assessment_id: assessmentId,
              user_id: user.id,
              storage_path: storagePath,
              original_filename: file.name,
              mime_type: "image/jpeg",
              size_bytes: compressed.sizeBytes,
              analysis_status: "pending",
            })
            .select(
              "id, storage_path, original_filename, size_bytes, analysis_status"
            )
            .single();

          if (dbError || !inserted) {
            // Clean up orphaned Storage object if DB insert fails.
            await supabase.storage
              .from(ASSESSMENT_CONFIG.STORAGE_BUCKET)
              .remove([storagePath]);
            fileErrors.push(
              `${file.name}: ${dbError?.message ?? "Failed to save metadata."}`
            );
            continue;
          }

          const { data: signedData } = await supabase.storage
            .from(ASSESSMENT_CONFIG.STORAGE_BUCKET)
            .createSignedUrl(
              storagePath,
              ASSESSMENT_CONFIG.SIGNED_URL_TTL_SECONDS
            );

          newlyAdded.push({
            ...inserted,
            signedUrl: signedData?.signedUrl ?? null,
          });
        } catch (fileErr) {
          fileErrors.push(
            fileErr instanceof Error
              ? fileErr.message
              : `Invalid image "${file.name}".`
          );
        }
      }

      if (newlyAdded.length > 0) {
        setPhotos((prev) => [...prev, ...newlyAdded]);
      }

      if (skippedCount > 0) {
        fileErrors.push(
          `${skippedCount} file(s) skipped because the ${ASSESSMENT_CONFIG.MAX_PHOTOS_PER_ASSESSMENT}-photo limit was reached.`
        );
      }

      if (fileErrors.length > 0) {
        setError(fileErrors.join(" "));
      }
    } finally {
      setUploading(false);
      setUploadStatus(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      if (cameraInputRef.current) cameraInputRef.current.value = "";
    }
  }

  async function handleDeletePhoto(photo: PhotoGridItem) {
    setDeletingId(photo.id);
    setError(null);

    try {
      const supabase = createBrowserSupabaseClient();
      const { error: storageErr } = await supabase.storage
        .from(ASSESSMENT_CONFIG.STORAGE_BUCKET)
        .remove([photo.storage_path]);

      if (storageErr) {
        setError(`Could not delete file: ${storageErr.message}`);
        return;
      }

      const { error: dbErr } = await supabase
        .from("assessment_photos")
        .delete()
        .eq("id", photo.id);

      if (dbErr) {
        setError(`Could not remove photo record: ${dbErr.message}`);
        return;
      }

      setPhotos((prev) => prev.filter((item) => item.id !== photo.id));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <Card className="border-border/90 bg-white shadow-sm">
      <CardHeader className="gap-2 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--gold)]">
              Step 02 · Upload Site Photos
            </p>
            <CardTitle className="mt-1 text-xl font-semibold text-primary sm:text-2xl">
              Inspection Photos ({photos.length}/
              {ASSESSMENT_CONFIG.MAX_PHOTOS_PER_ASSESSMENT})
            </CardTitle>
          </div>
          <Badge variant="outline" className="rounded-full px-3 py-1 text-xs">
            Direct private upload · Signed URLs
          </Badge>
        </div>
        <CardDescription className="text-sm text-muted-foreground">
          Photos are compressed in your browser and uploaded directly to private
          Supabase Storage.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5 px-6 pb-6 pt-0">
        {/* Required Gemini Privacy Notice */}
        <div className="rounded-xl border border-[var(--gold)]/40 bg-[var(--gold-soft)]/70 p-4 text-xs leading-relaxed text-primary sm:text-sm">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--gold)]" />
            <div className="space-y-2">
              <p>
                <strong>Privacy Notice:</strong> When analyzed, uploaded photos
                are sent to <strong>Google Gemini</strong>. Under Google&apos;s
                free-tier API terms, prompts and images may be used to improve
                Google products. Avoid capturing sensitive personal information.
              </p>
              <label className="flex min-h-9 cursor-pointer items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={privacyAccepted}
                  onChange={(e) => {
                    setPrivacyAccepted(e.target.checked);
                    if (e.target.checked) setError(null);
                  }}
                  className="h-4 w-4 rounded border-border accent-[var(--primary)]"
                />
                <span>
                  I understand and consent to uploading photos for Gemini
                  analysis.
                </span>
              </label>
            </div>
          </div>
        </div>

        {/* Camera & File Pickers (large mobile tap targets) */}
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => void handleFilesSelected(e.target.files)}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => void handleFilesSelected(e.target.files)}
          />

          <Button
            type="button"
            disabled={uploading || remainingSlots <= 0}
            onClick={() => cameraInputRef.current?.click()}
            className="min-h-12 flex-1 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/90 sm:flex-initial"
          >
            <Camera className="mr-2 h-4 w-4" />
            Take Photo
          </Button>

          <Button
            type="button"
            variant="outline"
            disabled={uploading || remainingSlots <= 0}
            onClick={() => fileInputRef.current?.click()}
            className="min-h-12 flex-1 rounded-full border-border bg-white px-6 text-sm font-medium text-primary hover:bg-secondary sm:flex-initial"
          >
            <FolderOpen className="mr-2 h-4 w-4" />
            Choose Photos
          </Button>
        </div>

        {uploading && uploadStatus ? (
          <div className="flex items-center gap-2 rounded-xl border border-border bg-secondary px-4 py-3 text-xs font-medium text-primary">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--gold)]" />
            <span>{uploadStatus}</span>
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {/* Photo Grid */}
        {photos.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-[#faf7f2] px-6 py-10 text-center">
            <ImageIcon className="h-7 w-7 text-[var(--gold)]" />
            <p className="text-sm font-semibold text-primary">
              No photos uploaded yet
            </p>
            <p className="max-w-md text-xs text-muted-foreground">
              Add exterior, roof, foundation, or utility photos (up to{" "}
              {ASSESSMENT_CONFIG.MAX_PHOTOS_PER_ASSESSMENT} per assessment).
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {photos.map((photo) => (
              <div
                key={photo.id}
                className="overflow-hidden rounded-xl border border-border bg-[#faf7f2]"
              >
                <div className="aspect-[4/3] w-full bg-secondary">
                  {photo.signedUrl ? (
                    // Signed Supabase Storage URLs expire hourly; plain <img> avoids Next domain config issues.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={photo.signedUrl}
                      alt={photo.original_filename}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                      Preview unavailable
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-primary">
                      {photo.original_filename}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {Math.round(photo.size_bytes / 1024)} KB ·{" "}
                      {photo.analysis_status}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={deletingId === photo.id}
                    onClick={() => void handleDeletePhoto(photo)}
                    aria-label={`Delete ${photo.original_filename}`}
                    className="h-9 w-9 shrink-0 rounded-full text-muted-foreground hover:bg-red-50 hover:text-red-700"
                  >
                    {deletingId === photo.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
