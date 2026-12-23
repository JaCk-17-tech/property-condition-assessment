import Link from "next/link";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-6 py-16 text-zinc-900">
      <main className="w-full max-w-xl rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-widest text-amber-700">
          Phase 1 Setup
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          PropertyLens
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-zinc-600">
          AI-Powered Property Condition Assessment Platform. Locate property,
          upload photos, run AI analysis, review and edit findings, and export
          JSON or PDF reports.
        </p>

        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900">
          <strong>Important Notice:</strong> AI-generated findings are a{" "}
          <strong>DRAFT</strong> for a human reviewer. PropertyLens is not a
          licensed property inspection.
        </div>

        <div className="mt-6 flex items-center gap-3">
          <Link
            href="/api/health"
            className="inline-flex items-center justify-center rounded-full bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-700"
          >
            Check /api/health
          </Link>
        </div>
      </main>
    </div>
  );
}
