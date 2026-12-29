create schema themela_drafts;
revoke all on schema themela_drafts from public;
create table themela_drafts.sender(public_key text primary key);
create table themela_drafts.parts(
 digest text not null, part int not null check(part between 0 and 31),
 data bytea not null check(octet_length(data) between 1 and 2097152),
 created timestamptz default now(), primary key(digest,part)
);
create table themela_drafts.packages(
 digest text primary key, package text not null, revision int not null check(revision>0),
 received timestamptz not null default now(), parts int not null check(parts between 1 and 32),
 manifest jsonb not null, unique(package,revision),
 check(manifest->>'brand'='themela-health' and manifest->>'status'='draft')
);
create table themela_drafts.review(
 digest text references themela_drafts.packages, draft text not null,
 version int not null check(version>0), changed timestamptz default now(),
 body text not null, note text not null, choice text not null check(choice in ('Draft','Keep','Revise','Skip')),
 primary key(digest,draft,version)
);
revoke all on all tables in schema themela_drafts from public;