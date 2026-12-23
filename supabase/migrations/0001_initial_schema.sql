-- InspectLens Initial Schema, RLS Policies, and Private Storage Bucket
-- Migration: 0001_initial_schema.sql

-- Helper trigger function for updated_at columns
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. Assessments
create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Untitled Assessment',
  address_input text,
  formatted_address text,
  latitude double precision,
  longitude double precision,
  elevation_meters double precision,
  street_view_available boolean,
  status text not null default 'draft' check (
    status in ('draft', 'analyzing', 'in_review', 'approved')
  ),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_assessments_user_id on public.assessments(user_id);
create index idx_assessments_created_at on public.assessments(created_at desc);

create trigger trg_assessments_updated_at
  before update on public.assessments
  for each row execute function public.set_updated_at();

alter table public.assessments enable row level security;

create policy "Users can view own assessments"
  on public.assessments for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert own assessments"
  on public.assessments for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update own assessments"
  on public.assessments for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete own assessments"
  on public.assessments for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 2. Assessment Photos (metadata only; binaries live in private Storage)
create table public.assessment_photos (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  storage_path text not null unique,
  original_filename text not null,
  mime_type text not null,
  size_bytes integer not null check (size_bytes > 0),
  analysis_status text not null default 'pending' check (
    analysis_status in ('pending', 'processing', 'done', 'failed')
  ),
  ai_raw_json jsonb,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_assessment_photos_assessment_id on public.assessment_photos(assessment_id);
create index idx_assessment_photos_user_id on public.assessment_photos(user_id);

create trigger trg_assessment_photos_updated_at
  before update on public.assessment_photos
  for each row execute function public.set_updated_at();

alter table public.assessment_photos enable row level security;

create policy "Users can view own photos"
  on public.assessment_photos for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert own photos"
  on public.assessment_photos for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update own photos"
  on public.assessment_photos for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete own photos"
  on public.assessment_photos for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 3. Assessment Fields (current state of each structured report field)
create table public.assessment_fields (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  section text not null,
  field_key text not null,
  value text not null default 'Unknown',
  confidence numeric(4,3) not null default 0 check (confidence >= 0 and confidence <= 1),
  source_photo_ids uuid[] not null default '{}',
  source_type text not null default 'ai_inference' check (
    source_type in ('visual', 'map_derived', 'ai_inference', 'user_entered')
  ),
  needs_verification boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (assessment_id, field_key)
);

create index idx_assessment_fields_assessment_id on public.assessment_fields(assessment_id);
create index idx_assessment_fields_user_id on public.assessment_fields(user_id);

create trigger trg_assessment_fields_updated_at
  before update on public.assessment_fields
  for each row execute function public.set_updated_at();

alter table public.assessment_fields enable row level security;

create policy "Users can view own fields"
  on public.assessment_fields for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert own fields"
  on public.assessment_fields for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update own fields"
  on public.assessment_fields for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete own fields"
  on public.assessment_fields for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 4. Assessment Audit Log (append-only trail: AI suggestions, human edits, final approval)
create table public.assessment_audit_log (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  record_type text not null check (
    record_type in ('ai_suggestion', 'human_edit', 'final_approval')
  ),
  field_key text,
  previous_value text,
  new_value text,
  confidence numeric(4,3) check (confidence is null or (confidence >= 0 and confidence <= 1)),
  source_photo_ids uuid[] not null default '{}',
  source_type text check (
    source_type is null or source_type in ('visual', 'map_derived', 'ai_inference', 'user_entered')
  ),
  created_at timestamptz not null default now()
);

create index idx_assessment_audit_log_assessment_id on public.assessment_audit_log(assessment_id);
create index idx_assessment_audit_log_user_id on public.assessment_audit_log(user_id);

alter table public.assessment_audit_log enable row level security;

create policy "Users can view own audit logs"
  on public.assessment_audit_log for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert own audit logs"
  on public.assessment_audit_log for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

-- 5. Private Storage Bucket for Inspection Photos
insert into storage.buckets (id, name, public)
values ('assessment-photos', 'assessment-photos', false)
on conflict (id) do nothing;

create policy "Users can view own assessment photos in storage"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'assessment-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can upload own assessment photos to storage"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'assessment-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can delete own assessment photos from storage"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'assessment-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
