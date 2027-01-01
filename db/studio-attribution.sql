create table if not exists themela_drafts.web_totals (
 delivery_token text primary key references themela_drafts.delivery(token),
 visits integer not null check(visits >= 0),
 signups integer not null check(signups >= 0),
 reported_at timestamptz not null
);
revoke all on themela_drafts.web_totals from public;
