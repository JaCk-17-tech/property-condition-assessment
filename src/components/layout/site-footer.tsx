import { AlertTriangle, Lock } from "lucide-react";

export function SiteFooter() {
  return (
    <footer className="border-t border-border/80 bg-white/80">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-xs text-muted-foreground sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--gold)]" />
          <p className="max-w-2xl leading-relaxed">
            <strong className="font-semibold text-primary">
              Not a Licensed Inspection:
            </strong>{" "}
            All AI-generated findings in InspectLens are a{" "}
            <strong className="font-semibold text-primary">DRAFT</strong> for a
            human reviewer. Always verify low-confidence or unseen items on site.
          </p>
        </div>

        <div className="flex items-center gap-2 text-muted-foreground">
          <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--gold)]" />
          <span>Private photo storage · Signed URLs · Row-level security</span>
        </div>
      </div>
    </footer>
  );
}
