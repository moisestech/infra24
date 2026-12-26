-- PA06 durable Passport profile fields on the recovered identity contracts.
-- Local rehearsal first. Do not apply to hosted project gpprdwgyllgintrxekzg
-- without founder approval. Does not create a second Person or binding table.

alter table public.dcc_member_profile_drafts
  add column if not exists website text not null default '',
  add column if not exists bio text not null default '',
  add column if not exists practice text not null default '',
  add column if not exists project text not null default '',
  add column if not exists offer text not null default '',
  add column if not exists need text not null default '',
  add column if not exists show text not null default '',
  add column if not exists help_mode text,
  add column if not exists visibility text not null default 'private',
  add column if not exists publication_consent boolean not null default false,
  add column if not exists completed_at timestamptz,
  add column if not exists started_at timestamptz not null default now(),
  add column if not exists tour_completed boolean not null default false,
  add column if not exists tour_skipped boolean not null default false,
  add column if not exists dismissed_milestones jsonb not null default '[]'::jsonb,
  add column if not exists tooltip_dismissed jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'dcc_member_profile_drafts_website_len'
      and conrelid = 'public.dcc_member_profile_drafts'::regclass
  ) then
    alter table public.dcc_member_profile_drafts
      add constraint dcc_member_profile_drafts_website_len check (length(website) <= 200);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'dcc_member_profile_drafts_bio_len'
      and conrelid = 'public.dcc_member_profile_drafts'::regclass
  ) then
    alter table public.dcc_member_profile_drafts
      add constraint dcc_member_profile_drafts_bio_len check (length(bio) <= 600);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'dcc_member_profile_drafts_practice_len'
      and conrelid = 'public.dcc_member_profile_drafts'::regclass
  ) then
    alter table public.dcc_member_profile_drafts
      add constraint dcc_member_profile_drafts_practice_len check (length(practice) <= 160);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'dcc_member_profile_drafts_project_len'
      and conrelid = 'public.dcc_member_profile_drafts'::regclass
  ) then
    alter table public.dcc_member_profile_drafts
      add constraint dcc_member_profile_drafts_project_len check (length(project) <= 240);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'dcc_member_profile_drafts_offer_len'
      and conrelid = 'public.dcc_member_profile_drafts'::regclass
  ) then
    alter table public.dcc_member_profile_drafts
      add constraint dcc_member_profile_drafts_offer_len check (length(offer) <= 240);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'dcc_member_profile_drafts_need_len'
      and conrelid = 'public.dcc_member_profile_drafts'::regclass
  ) then
    alter table public.dcc_member_profile_drafts
      add constraint dcc_member_profile_drafts_need_len check (length(need) <= 240);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'dcc_member_profile_drafts_show_len'
      and conrelid = 'public.dcc_member_profile_drafts'::regclass
  ) then
    alter table public.dcc_member_profile_drafts
      add constraint dcc_member_profile_drafts_show_len check (length(show) <= 240);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'dcc_member_profile_drafts_help_mode_check'
      and conrelid = 'public.dcc_member_profile_drafts'::regclass
  ) then
    alter table public.dcc_member_profile_drafts
      add constraint dcc_member_profile_drafts_help_mode_check
      check (help_mode is null or help_mode in ('tour', 'assisted', 'independent'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'dcc_member_profile_drafts_visibility_check'
      and conrelid = 'public.dcc_member_profile_drafts'::regclass
  ) then
    alter table public.dcc_member_profile_drafts
      add constraint dcc_member_profile_drafts_visibility_check
      check (visibility in ('private', 'members', 'public'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'dcc_member_profile_drafts_public_requires_consent'
      and conrelid = 'public.dcc_member_profile_drafts'::regclass
  ) then
    alter table public.dcc_member_profile_drafts
      add constraint dcc_member_profile_drafts_public_requires_consent
      check (visibility <> 'public' or publication_consent = true);
  end if;
end $$;

create table if not exists public.dcc_institutional_memberships (
  binding_id uuid not null references public.dcc_platform_member_bindings(id) on delete restrict,
  tenant text not null check (tenant in ('dcc', 'lab')),
  state text not null default 'active' check (state in ('active', 'withdrawn', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (binding_id, tenant)
);

create table if not exists public.dcc_passport_steward_grants (
  id uuid primary key default gen_random_uuid(),
  clerk_instance text not null check (length(clerk_instance) between 3 and 160),
  steward_clerk_user_id text not null check (length(steward_clerk_user_id) between 6 and 160),
  tenant text not null check (tenant in ('dcc', 'lab')),
  granted_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  unique (clerk_instance, steward_clerk_user_id, tenant),
  constraint dcc_passport_steward_grant_window check (expires_at > granted_at)
);

create table if not exists public.dcc_member_feedback (
  id uuid primary key default gen_random_uuid(),
  binding_id uuid not null references public.dcc_platform_member_bindings(id) on delete restrict,
  tenant text not null default 'dcc' check (tenant in ('dcc', 'lab')),
  ease text not null check (ease in ('very-easy', 'easy', 'mixed', 'hard', 'very-hard')),
  relevance text not null check (relevance in ('very-relevant', 'relevant', 'mixed', 'not-relevant', 'unsure')),
  useful text not null default '' check (length(useful) <= 800),
  confusing text not null default '' check (length(confusing) <= 800),
  return_reason text not null default '' check (length(return_reason) <= 800),
  context text not null default 'passport' check (length(context) <= 80),
  release_version text not null default '' check (length(release_version) <= 80),
  created_at timestamptz not null default now()
);

create index if not exists dcc_member_feedback_binding_created_idx
  on public.dcc_member_feedback (binding_id, created_at desc);
create index if not exists dcc_institutional_memberships_tenant_state_idx
  on public.dcc_institutional_memberships (tenant, state);

alter table public.dcc_institutional_memberships enable row level security;
alter table public.dcc_passport_steward_grants enable row level security;
alter table public.dcc_member_feedback enable row level security;
revoke all on public.dcc_institutional_memberships from public, anon, authenticated;
revoke all on public.dcc_passport_steward_grants from public, anon, authenticated;
revoke all on public.dcc_member_feedback from public, anon, authenticated;
grant select, insert, update on public.dcc_institutional_memberships to service_role;
grant select, insert, update on public.dcc_passport_steward_grants to service_role;
grant select, insert on public.dcc_member_feedback to service_role;

create or replace function public.dcc_enroll_verified_clerk_member(
  p_instance text,
  p_subject text,
  p_email_verified boolean,
  p_tenant text default 'dcc'
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_binding uuid;
  v_state text;
begin
  if p_instance is null or length(p_instance) not between 3 and 160
     or p_subject is null or length(p_subject) not between 6 and 160
     or p_tenant not in ('dcc', 'lab') then
    raise exception 'invalid_enrollment' using errcode = '22023';
  end if;

  insert into public.dcc_platform_member_bindings (
    clerk_instance, clerk_user_id, state, verified_at
  ) values (
    p_instance, p_subject,
    case when p_email_verified is true then 'pending_reconciliation' else 'pending_verification' end,
    case when p_email_verified is true then now() else null end
  )
  on conflict (clerk_instance, clerk_user_id) do update
    set updated_at = now()
    where public.dcc_platform_member_bindings.state in ('pending_verification', 'pending_reconciliation')
  returning id, state into v_binding, v_state;

  if v_binding is null then
    select id, state into v_binding, v_state
      from public.dcc_platform_member_bindings
     where clerk_instance = p_instance and clerk_user_id = p_subject;
  end if;

  if v_binding is null then
    raise exception 'enrollment_failed' using errcode = '22023';
  end if;
  if v_state in ('withdrawn', 'suspended', 'deleted') then
    raise exception 'membership_restricted' using errcode = '42501';
  end if;

  if p_email_verified is true and v_state = 'pending_verification' then
    update public.dcc_platform_member_bindings
       set state = 'pending_reconciliation',
           verified_at = coalesce(verified_at, now()),
           updated_at = now()
     where id = v_binding and state = 'pending_verification';
  end if;

  insert into public.dcc_institutional_memberships (binding_id, tenant, state)
  values (v_binding, p_tenant, 'active')
  on conflict (binding_id, tenant) do update
    set updated_at = now()
    where public.dcc_institutional_memberships.state = 'active';

  return v_binding;
end
$$;

create or replace function public.dcc_save_owner_passport_pa06(
  p_binding uuid,
  p_revision integer,
  p_display_name text,
  p_website text,
  p_bio text,
  p_practice text,
  p_project text,
  p_offer text,
  p_need text,
  p_show text,
  p_interests jsonb,
  p_help_mode text,
  p_visibility text,
  p_publication_consent boolean,
  p_completed_at timestamptz,
  p_tour_completed boolean,
  p_tour_skipped boolean,
  p_dismissed_milestones jsonb,
  p_tooltip_dismissed jsonb
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_binding public.dcc_platform_member_bindings%rowtype;
  v_revision integer;
  v_visibility text;
  v_consent boolean;
  v_summary text;
  v_practices jsonb;
  v_links jsonb;
begin
  select * into v_binding from public.dcc_platform_member_bindings
   where id = p_binding for update;
  if v_binding.state is null
     or v_binding.state not in ('active', 'pending_reconciliation')
     or v_binding.verified_at is null
     or p_revision is null or p_revision < 0 then
    return null;
  end if;

  v_consent := coalesce(p_publication_consent, false);
  v_visibility := case
    when p_visibility = 'public' and v_consent then 'public'
    when p_visibility = 'members' then 'members'
    else 'private'
  end;
  if v_visibility <> 'public' then
    v_consent := false;
  end if;

  v_summary := left(coalesce(p_bio, ''), 280);
  v_practices := case
    when length(trim(coalesce(p_practice, ''))) >= 2 then jsonb_build_array(trim(p_practice))
    else '[]'::jsonb
  end;
  v_links := case
    when coalesce(p_website, '') ~ '^https://' then jsonb_build_array(jsonb_build_object('label', 'Website', 'url', p_website))
    else '[]'::jsonb
  end;

  if p_revision = 0 then
    insert into public.dcc_member_profile_drafts (
      binding_id, display_name, summary, practices, interests, public_links,
      website, bio, practice, project, offer, need, show, help_mode, visibility,
      publication_consent, completed_at, tour_completed, tour_skipped,
      dismissed_milestones, tooltip_dismissed
    ) values (
      p_binding, coalesce(p_display_name, ''), v_summary, v_practices, coalesce(p_interests, '[]'::jsonb), v_links,
      coalesce(p_website, ''), coalesce(p_bio, ''), coalesce(p_practice, ''), coalesce(p_project, ''),
      coalesce(p_offer, ''), coalesce(p_need, ''), coalesce(p_show, ''), p_help_mode, v_visibility,
      v_consent, p_completed_at, coalesce(p_tour_completed, false), coalesce(p_tour_skipped, false),
      coalesce(p_dismissed_milestones, '[]'::jsonb), coalesce(p_tooltip_dismissed, '[]'::jsonb)
    )
    on conflict (binding_id) do nothing
    returning revision into v_revision;
  else
    update public.dcc_member_profile_drafts
       set display_name = coalesce(p_display_name, ''),
           summary = v_summary,
           practices = v_practices,
           interests = coalesce(p_interests, '[]'::jsonb),
           public_links = v_links,
           website = coalesce(p_website, ''),
           bio = coalesce(p_bio, ''),
           practice = coalesce(p_practice, ''),
           project = coalesce(p_project, ''),
           offer = coalesce(p_offer, ''),
           need = coalesce(p_need, ''),
           show = coalesce(p_show, ''),
           help_mode = p_help_mode,
           visibility = v_visibility,
           publication_consent = v_consent,
           completed_at = p_completed_at,
           tour_completed = coalesce(p_tour_completed, false),
           tour_skipped = coalesce(p_tour_skipped, false),
           dismissed_milestones = coalesce(p_dismissed_milestones, '[]'::jsonb),
           tooltip_dismissed = coalesce(p_tooltip_dismissed, '[]'::jsonb),
           public_request_state = 'private',
           request_disclosure_version = null,
           public_requested_at = null,
           updated_at = now()
     where binding_id = p_binding and revision = p_revision
     returning revision into v_revision;
  end if;
  return v_revision;
end
$$;

create or replace function public.dcc_request_owner_publication_pa06(
  p_binding uuid,
  p_revision integer,
  p_disclosure text
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_binding public.dcc_platform_member_bindings%rowtype;
  v_revision integer;
begin
  select * into v_binding from public.dcc_platform_member_bindings
   where id = p_binding for update;
  if v_binding.state is distinct from 'active' or v_binding.verified_at is null
     or v_binding.airtable_person_id is null
     or p_revision is null or p_revision < 1
     or p_disclosure is distinct from 'dcc-public-profile-request-v1-2026-11-22' then
    return null;
  end if;
  update public.dcc_member_profile_drafts
     set public_request_state = 'pending_review',
         request_disclosure_version = p_disclosure,
         public_requested_at = now(),
         visibility = 'public',
         publication_consent = true,
         updated_at = now()
   where binding_id = p_binding
     and revision = p_revision
     and public_request_state = 'private'
     and publication_consent = true
     and visibility = 'public'
     and length(trim(display_name)) >= 2
  returning revision into v_revision;
  return v_revision;
end
$$;

create or replace function public.dcc_withdraw_owner_passport_pa06(p_binding uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.dcc_withdraw_member_publication(p_binding);
  update public.dcc_member_profile_drafts
     set visibility = 'private',
         publication_consent = false,
         public_request_state = 'private',
         request_disclosure_version = null,
         public_requested_at = null,
         updated_at = now()
   where binding_id = p_binding;
  return 'withdrawn';
end
$$;

create or replace function public.dcc_save_member_feedback(
  p_binding uuid,
  p_tenant text,
  p_ease text,
  p_relevance text,
  p_useful text,
  p_confusing text,
  p_return_reason text,
  p_context text,
  p_release_version text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_tenant not in ('dcc', 'lab') then
    raise exception 'invalid_feedback_tenant' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.dcc_institutional_memberships
     where binding_id = p_binding and tenant = p_tenant and state = 'active'
  ) then
    raise exception 'membership_required' using errcode = '42501';
  end if;
  insert into public.dcc_member_feedback (
    binding_id, tenant, ease, relevance, useful, confusing, return_reason, context, release_version
  ) values (
    p_binding, p_tenant, p_ease, p_relevance,
    coalesce(p_useful, ''), coalesce(p_confusing, ''), coalesce(p_return_reason, ''),
    coalesce(p_context, 'passport'), coalesce(p_release_version, '')
  ) returning id into v_id;
  return v_id;
end
$$;

revoke all on function public.dcc_enroll_verified_clerk_member(text, text, boolean, text) from public, anon, authenticated;
revoke all on function public.dcc_save_owner_passport_pa06(uuid, integer, text, text, text, text, text, text, text, text, jsonb, text, text, boolean, timestamptz, boolean, boolean, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.dcc_request_owner_publication_pa06(uuid, integer, text) from public, anon, authenticated;
revoke all on function public.dcc_withdraw_owner_passport_pa06(uuid) from public, anon, authenticated;
revoke all on function public.dcc_save_member_feedback(uuid, text, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.dcc_enroll_verified_clerk_member(text, text, boolean, text) to service_role;
grant execute on function public.dcc_save_owner_passport_pa06(uuid, integer, text, text, text, text, text, text, text, text, jsonb, text, text, boolean, timestamptz, boolean, boolean, jsonb, jsonb) to service_role;
grant execute on function public.dcc_request_owner_publication_pa06(uuid, integer, text) to service_role;
grant execute on function public.dcc_withdraw_owner_passport_pa06(uuid) to service_role;
grant execute on function public.dcc_save_member_feedback(uuid, text, text, text, text, text, text, text, text) to service_role;

comment on table public.dcc_institutional_memberships is
  'Separate institutional memberships for one Passport Person binding. Not a second identity table.';
comment on table public.dcc_member_feedback is
  'Private owner feedback. Never serialized into public or members discovery.';
