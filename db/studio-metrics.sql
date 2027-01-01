create table if not exists themela_drafts.post_metrics (
 delivery_token text not null references themela_drafts.delivery(token),
 captured_at timestamptz not null default now(),
 counts jsonb not null check (jsonb_typeof(counts)='object'),
 primary key(delivery_token,captured_at)
);
revoke all on themela_drafts.post_metrics from public;
