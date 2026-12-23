import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-[#faf7f2]/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link
          href="/"
          className="flex min-h-11 items-center gap-2.5 text-primary transition-opacity hover:opacity-85"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xs">
            <ShieldCheck className="h-5 w-5 text-[#e6c375]" />
          </span>
          <div className="flex flex-col leading-none">
            <span className="font-[family-name:var(--font-fraunces)] text-lg font-semibold tracking-tight">
              InspectLens
            </span>
            <span className="text-[11px] font-medium tracking-wide text-muted-foreground">
              Condition Assessment Drafts
            </span>
          </div>
        </Link>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-6 text-sm font-medium text-muted-foreground md:flex"
        >
          <a href="#workflow" className="transition-colors hover:text-primary">
            Workflow
          </a>
          <a href="#standards" className="transition-colors hover:text-primary">
            Confidence &amp; Audit
          </a>
          <Link
            href="/dashboard"
            className="transition-colors hover:text-primary"
          >
            Dashboard
          </Link>
          <Link
            href="/api/health"
            className="transition-colors hover:text-primary"
          >
            System Health
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/login"
            className={cn(
              buttonVariants({ size: "lg" }),
              "min-h-11 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            )}
          >
            Sign In
          </Link>
        </div>
      </div>
    </header>
  );
}
