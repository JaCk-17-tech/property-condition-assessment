import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { LazyPropertyLocate } from "@/components/locate/lazy-property-locate";
import { Card, CardContent } from "@/components/ui/card";

async function NewAssessmentContent() {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    redirect("/login");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/assessments/new");
  }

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

      <LazyPropertyLocate />
    </div>
  );
}

export default function NewAssessmentPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <Card className="border-border/90 bg-white shadow-sm">
            <CardContent className="p-8 text-sm text-muted-foreground">
              Preparing property locator...
            </CardContent>
          </Card>
        </div>
      }
    >
      <NewAssessmentContent />
    </Suspense>
  );
}
