alter table themela_drafts.review add column if not exists reason text;
create table if not exists themela_drafts.held (
  approval text primary key, digest text not null references themela_drafts.packages,
  versions int not null, snapshot jsonb not null, recorded timestamptz not null default now(),
  withdrawn timestamptz
);
create table if not exists themela_drafts.feedback_reader (token_hash text primary key);
revoke all on themela_drafts.held, themela_drafts.feedback_reader from public;
