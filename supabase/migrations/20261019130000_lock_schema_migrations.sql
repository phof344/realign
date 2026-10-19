-- RLS on Re:Align's own migration record too (no policies: only the service role and the
-- dashboard can see it), so the security advisor stays clean once `realign` is exposed.
alter table realign.schema_migrations enable row level security;
