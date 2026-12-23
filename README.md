# InspectLens

AI-assisted property condition assessment platform built with **Next.js (App Router)**, **Supabase**, **Google Gemini Vision**, and **Google Maps**.

> **Important Notice:** All AI-generated findings in InspectLens are a **DRAFT** for a human reviewer. InspectLens is **not a licensed property inspection**. Unseen items are marked `Unknown` or `Not visible` and never guessed.

---

## Workflow

1. **Locate Property** (`/assessments/new`): Address autocomplete (Google Places), Geocoding fallback, interactive draggable pin, elevation lookup, and Street View availability check.
2. **Upload Photos** (`/assessments/[id]`): Mobile-first camera/file picker, browser-side `<canvas>` JPEG compression, required Google Gemini privacy notice, and direct upload to private Supabase Storage (`assessment-photos`).
3. **AI Draft Analysis**: Parallel per-photo analysis via `gemini-3.5-flash-lite` (`POST /api/assessments/[id]/analyze-photo`) with Zod validation + retry, partial saves, and deterministic merge (`POST /api/assessments/[id]/merge`).
4. **Review & Edit**: `react-hook-form` + Zod review form with confidence badges (`High`, `Verify on site`, `Unknown · Not visible`), `human_edit` and `final_approval` audit trail records.
5. **Export**: Download structured **JSON** (with provenance and audit trail) or a formatted **PDF** report (`jspdf`).

---

## Security & Privacy

- **Server-side secrets**: `GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `GOOGLE_MAPS_SERVER_KEY` never leave the server.
- **Browser-restricted Maps key**: `NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY` is restricted by HTTP referrer and Maps JS / Places APIs.
- **Private Storage & RLS**: Photos live in a private Supabase Storage bucket (`assessment-photos`) and are displayed using short-lived signed URLs. Every Postgres table (`assessments`, `assessment_photos`, `assessment_fields`, `assessment_audit_log`) enforces row-level security scoped to `(select auth.uid()) = user_id`.
- **Direct uploads**: Compressed photos upload directly from the browser to Supabase Storage, never through Vercel Function payloads.

---

## Local Setup

1. Copy `.env.example` to `.env.local` and fill in your keys:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `GEMINI_API_KEY`
   - `NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY`
   - `GOOGLE_MAPS_SERVER_KEY` (optional)
2. Apply `supabase/migrations/0001_initial_schema.sql` to your Supabase project.
3. Install dependencies and run the dev server (Windows PowerShell):
   ```powershell
   npm.cmd install
   npm.cmd run dev
   ```
4. Verify health at `http://localhost:3000/api/health`.

---

## Testing & Verification

```powershell
# Unit tests for Zod schema & merge logic
node --test tests/inspection-schema.test.mjs

# Generate synthetic demo photos & run Gemini accuracy check
node scripts/generate-demo-photos.mjs
node scripts/eval-gemini-accuracy.mjs

# Lint & production build
npm.cmd run lint
npm.cmd run build
```

---

## Deployment (Vercel)

- Deployed on Vercel (`inspectlens-app`) from `main`.
- Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY`, and `GEMINI_API_KEY` in Vercel Project Environment Variables (Preview & Production).
