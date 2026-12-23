import { NextResponse } from "next/server";
import { createServerSupabaseClient, getSupabaseConfig } from "@/lib/supabase/server";

export async function GET() {
  const timestamp = new Date().toISOString();
  const { url, anonKey, isConfigured } = getSupabaseConfig();
  const supabase = await createServerSupabaseClient();

  if (!isConfigured || !url || !anonKey || !supabase) {
    return NextResponse.json(
      {
        status: "degraded",
        timestamp,
        supabase: {
          configured: false,
          connected: false,
          error: "Supabase environment variables are not configured.",
        },
      },
      { status: 503 }
    );
  }

  const startedAt = Date.now();
  try {
    // Ping Supabase Auth settings endpoint with a short timeout to verify reachability and apikey.
    const response = await fetch(`${url}/auth/v1/settings`, {
      method: "GET",
      headers: {
        apikey: anonKey,
      },
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });

    const latencyMs = Date.now() - startedAt;

    if (!response.ok) {
      return NextResponse.json(
        {
          status: "degraded",
          timestamp,
          supabase: {
            configured: true,
            connected: false,
            latencyMs,
            error: `Supabase responded with HTTP ${response.status}`,
          },
        },
        { status: 503 }
      );
    }

    return NextResponse.json({
      status: "ok",
      timestamp,
      supabase: {
        configured: true,
        connected: true,
        latencyMs,
      },
    });
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const message = err instanceof Error ? err.message : "Unknown connection error";
    return NextResponse.json(
      {
        status: "degraded",
        timestamp,
        supabase: {
          configured: true,
          connected: false,
          latencyMs,
          error: message,
        },
      },
      { status: 503 }
    );
  }
}
