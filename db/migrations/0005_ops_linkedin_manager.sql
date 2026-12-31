-- Company Page uniqueness only for the new Manager connections; legacy rows are retained.
create unique index if not exists ops_linkedin_manager_unique_page
  on ops_social_connections(author_urn)
  where platform='LinkedIn' and author_urn like 'urn:li:organization:%'
    and data ? 'linkedinAppFingerprint';

-- A post attempt is reserved durably BEFORE the non-idempotent Posts API call.
-- No automatic retry or release of an uncertain attempt.
create table if not exists ops_linkedin_manager_attempts (
  content_package_id text not null,
  platform_draft_id text not null,
  account_id text not null,
  author_urn text not null,
  attempt_id text not null unique,
  state text not null check(state in ('sending','published','uncertain')),
  post_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(content_package_id,platform_draft_id)
);

create table if not exists ops_linkedin_manager_schedule (
  content_package_id text not null,
  platform_draft_id text not null,
  fingerprint text not null,
  media_hash text not null,
  authorized_at timestamptz not null default now(),
  primary key(content_package_id,platform_draft_id)
);
