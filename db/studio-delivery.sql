create table if not exists themela_drafts.delivery (
 token text primary key, digest text not null references themela_drafts.packages,
 package text not null, draft text not null, version int not null,
 account text not null, due timestamptz not null, item jsonb not null,
 state text not null default 'Scheduled' check(state in ('Scheduled','Cancelled','Invalidated','Sending','Published','Check provider','Blocked')),
 updated timestamptz default now(), url text
);
revoke all on themela_drafts.delivery from public;
create unique index if not exists studio_one_delivery on themela_drafts.delivery(package,draft)
 where state not in ('Cancelled','Invalidated','Blocked');
create unique index if not exists studio_one_slot on themela_drafts.delivery(account,due)
 where state not in ('Cancelled','Invalidated','Blocked');
