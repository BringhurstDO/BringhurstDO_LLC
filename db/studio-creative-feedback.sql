alter table themela_drafts.review add column if not exists creative_feedback text check(char_length(creative_feedback)<=1500);
