import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ClipboardList, MapPin, Plus } from "lucide-react";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { SignOutButton } from "@/components/auth/sign-out-button";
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

interface AssessmentRow {
  id: string;
  title: string;
  formatted_address: string | null;
  status: string;
  created_at: string;
}

async function DashboardContent() {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    redirect("/login");
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: assessments, error } = await supabase
    .from("assessments")
    .select("id, title, formatted_address, status, created_at")
    .order("created_at", { ascending: false });

  const rows: AssessmentRow[] = assessments ?? [];

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
      <Card className="border-border/90 bg-white shadow-sm">
        <CardHeader className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--gold)]">
              Inspector Workspace
            </p>
            <CardTitle className="mt-1 text-2xl font-semibold text-primary sm:text-3xl">
              Your Property Assessments
            </CardTitle>
            <CardDescription className="mt-1 text-sm text-muted-foreground">
              Signed in as <span className="font-medium text-primary">{user.email}</span>
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/assessments/new"
              className={cn(
                buttonVariants({ size: "lg" }),
                "min-h-11 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              )}
            >
              <Plus className="mr-2 h-4 w-4" />
              New Assessment
            </Link>
            <SignOutButton />
          </div>
        </CardHeader>
      </Card>

      {error ? (
        <Card className="border-red-200 bg-red-50">
          <CardContent className="p-6 text-sm text-red-900">
            Could not load assessments: {error.message}
          </CardContent>
        </Card>
      ) : rows.length === 0 ? (
        <Card className="border-dashed border-border bg-white shadow-xs">
          <CardContent className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-primary">
              <ClipboardList className="h-6 w-6 text-[var(--gold)]" />
            </span>
            <h2 className="text-xl font-semibold text-primary">
              No assessments yet
            </h2>
            <p className="max-w-md text-sm text-muted-foreground">
              Your account and row-level security are active. Property
              location and assessment creation will be enabled in Phase 4.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((item) => (
            <Link key={item.id} href={`/assessments/${item.id}`}>
              <Card className="h-full border-border/90 bg-white shadow-xs transition-shadow hover:shadow-md">
                <CardHeader className="gap-2 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-lg font-semibold text-primary">
                      {item.title}
                    </CardTitle>
                    <Badge
                      variant="outline"
                      className="rounded-full px-2.5 py-0.5 text-xs capitalize"
                    >
                      {item.status.replace("_", " ")}
                    </Badge>
                  </div>
                  <CardDescription className="flex items-center gap-1.5 text-xs">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--gold)]" />
                    <span>{item.formatted_address ?? "Address pending"}</span>
                  </CardDescription>
                </CardHeader>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <Card className="border-border/90 bg-white shadow-sm">
            <CardContent className="p-8 text-sm text-muted-foreground">
              Loading your assessments...
            </CardContent>
          </Card>
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
