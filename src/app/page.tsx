import Link from "next/link";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  FileDown,
  MapPin,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Locate Property",
    description:
      "Search and confirm the exact address with Google Maps, elevation context, and Street View.",
    icon: MapPin,
  },
  {
    step: "02",
    title: "Upload Photos",
    description:
      "Capture from mobile camera or file picker, compressed in-browser and stored privately.",
    icon: Camera,
  },
  {
    step: "03",
    title: "AI Draft Analysis",
    description:
      "Gemini Vision inspects each photo in parallel with strict schema validation and partial saves.",
    icon: Sparkles,
  },
  {
    step: "04",
    title: "Review & Edit",
    description:
      "Inspectors verify flagged items, edit values, and preserve a full AI-to-human audit trail.",
    icon: ClipboardCheck,
  },
  {
    step: "05",
    title: "Export Report",
    description:
      "Download structured JSON or a formatted PDF assessment once human review is complete.",
    icon: FileDown,
  },
];

export default function Home() {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-8 sm:px-6 sm:py-12">
      {/* Hero Section */}
      <section>
        <Card className="border-border/90 bg-white shadow-sm">
          <CardHeader className="gap-4 p-6 sm:p-10">
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge
                variant="outline"
                className="rounded-full border-[var(--gold)]/40 bg-[var(--gold-soft)] px-3 py-1 text-xs font-semibold text-primary"
              >
                AI-Assisted Draft Workflow
              </Badge>
              <span className="text-xs font-medium text-muted-foreground">
                Mobile-first · Evidence-linked · Human-reviewed
              </span>
            </div>

            <CardTitle className="max-w-3xl text-3xl leading-tight font-semibold tracking-tight text-primary sm:text-5xl">
              Structured property condition drafts, grounded in your photos.
            </CardTitle>

            <CardDescription className="max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              InspectLens helps you locate a property, upload site photos,
              generate a cited AI draft assessment, verify uncertain items on
              site, and export clean JSON or PDF reports.
            </CardDescription>

            <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center">
              <a
                href="#workflow"
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "min-h-12 rounded-full bg-primary px-7 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                )}
              >
                View 5-Step Workflow
              </a>
              <Link
                href="/api/health"
                className={cn(
                  buttonVariants({ variant: "outline", size: "lg" }),
                  "min-h-12 rounded-full border-border bg-white px-7 text-sm font-medium text-primary hover:bg-secondary"
                )}
              >
                Check System Health
              </Link>
            </div>

            <div className="mt-2 rounded-xl border border-[var(--gold)]/35 bg-[var(--gold-soft)]/70 p-4 text-xs leading-relaxed text-primary sm:text-sm">
              <strong>Important Notice:</strong> InspectLens produces an{" "}
              <strong>AI DRAFT</strong> for a human reviewer. It is{" "}
              <strong>not a licensed property inspection</strong>. Unseen items
              are never guessed and are marked <code>Unknown</code> or{" "}
              <code>Not visible</code>.
            </div>
          </CardHeader>
        </Card>
      </section>

      {/* 5-Step Workflow */}
      <section id="workflow" className="scroll-mt-24 space-y-5">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--gold)]">
            Assessment Pipeline
          </p>
          <h2 className="text-2xl font-semibold tracking-tight text-primary sm:text-3xl">
            From site location to signed-off report
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {WORKFLOW_STEPS.map(({ step, title, description, icon: Icon }) => (
            <Card key={step} className="border-border/90 bg-white shadow-xs">
              <CardHeader className="gap-3 p-5">
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-primary">
                    <Icon className="h-5 w-5 text-[var(--gold)]" />
                  </span>
                  <span className="text-xs font-semibold tracking-wider text-muted-foreground">
                    STEP {step}
                  </span>
                </div>
                <CardTitle className="text-lg font-semibold text-primary">
                  {title}
                </CardTitle>
              </CardHeader>
              <CardContent className="px-5 pb-5 pt-0">
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {description}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Confidence & Provenance Standards */}
      <section id="standards" className="scroll-mt-24 space-y-5">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--gold)]">
            Transparency &amp; Audit Trail
          </p>
          <h2 className="text-2xl font-semibold tracking-tight text-primary sm:text-3xl">
            Every field shows confidence and evidence
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Card className="border-border/90 bg-white shadow-xs">
            <CardHeader className="gap-2 p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-primary">
                  Roof Covering
                </span>
                <Badge className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900 hover:bg-emerald-100">
                  <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                  High · 0.92
                </Badge>
              </div>
              <CardDescription className="text-xs">
                Source: <code>visual</code> · Photo #02
              </CardDescription>
            </CardHeader>
            <CardContent className="px-5 pb-5 pt-0 text-sm text-muted-foreground">
              Architectural asphalt shingles with visible ridge vent; no missing
              tabs observed in exterior elevation photo.
            </CardContent>
          </Card>

          <Card className="border-border/90 bg-white shadow-xs">
            <CardHeader className="gap-2 p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-primary">
                  Foundation Grading
                </span>
                <Badge className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100">
                  <AlertCircle className="mr-1 h-3.5 w-3.5" />
                  Verify on site · 0.54
                </Badge>
              </div>
              <CardDescription className="text-xs">
                Source: <code>ai_inference</code> · Photo #04
              </CardDescription>
            </CardHeader>
            <CardContent className="px-5 pb-5 pt-0 text-sm text-muted-foreground">
              Partial vegetation obscures soil slope along the north wall.
              Flagged for physical inspection.
            </CardContent>
          </Card>

          <Card className="border-dashed border-slate-300 bg-slate-50 shadow-xs">
            <CardHeader className="gap-2 p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-700">
                  Electrical Panel
                </span>
                <Badge
                  variant="outline"
                  className="rounded-full border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700"
                >
                  Unknown · Not visible
                </Badge>
              </div>
              <CardDescription className="text-xs">
                Source: <code>visual</code> · 0 matching photos
              </CardDescription>
            </CardHeader>
            <CardContent className="px-5 pb-5 pt-0 text-sm text-slate-600">
              No interior utility photo uploaded. InspectLens leaves unseen
              items explicitly marked instead of guessing.
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
}
