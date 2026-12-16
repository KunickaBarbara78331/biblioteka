create extension if not exists unaccent with schema extensions;

create or replace function public.immutable_unaccent(value text)
returns text
language sql
immutable
parallel safe
strict
set search_path = ''
as $$
  select extensions.unaccent('extensions.unaccent'::regdictionary, value)
$$;

create table authors (
  id bigint generated always as identity primary key,
  name text collate "pl-PL-x-icu" not null check (length(trim(name)) > 0),
  country text
);

create table books (
  id bigint generated always as identity primary key,
  title text collate "pl-PL-x-icu" not null check (length(trim(title)) > 0),
  year int check (year between 1 and 2100),
  author_id bigint not null references authors (id) on delete restrict,
  cover_id bigint check (cover_id > 0),
  work_key text check (work_key ~ '^/works/OL[0-9]+W$'),
  title_search text generated always as (lower(public.immutable_unaccent(title))) stored,
  constraint books_author_title_unique unique (author_id, title_search)
);

create index books_author_id_idx on books (author_id);

alter table authors enable row level security;
alter table books enable row level security;

revoke insert, update, delete, truncate on authors, books from anon;

create policy "everyone can read" on authors
  for select to anon, authenticated using (true);
create policy "signed in can insert" on authors
  for insert to authenticated with check (true);
create policy "signed in can update" on authors
  for update to authenticated using (true) with check (true);
create policy "signed in can delete" on authors
  for delete to authenticated using (true);

create policy "everyone can read" on books
  for select to anon, authenticated using (true);
create policy "signed in can insert" on books
  for insert to authenticated with check (true);
create policy "signed in can update" on books
  for update to authenticated using (true) with check (true);
create policy "signed in can delete" on books
  for delete to authenticated using (true);

create table audit_log (
  id bigint generated always as identity primary key,
  changed_at timestamptz not null default now(),
  user_id uuid default auth.uid(),
  user_email text default (auth.jwt() ->> 'email'),
  table_name text not null check (table_name in ('authors', 'books')),
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  record_id bigint not null,
  old_data jsonb,
  new_data jsonb
);

create index audit_log_changed_at_idx on audit_log (changed_at desc);
create index audit_log_record_idx on audit_log (table_name, record_id);

alter table audit_log enable row level security;

revoke all on audit_log from anon, authenticated;
grant select on audit_log to authenticated;

create policy "signed in can read history" on audit_log
  for select to authenticated using (true);

create function public.log_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.audit_log (table_name, action, record_id, new_data)
    values (tg_table_name, tg_op, new.id, to_jsonb(new));
  elsif tg_op = 'UPDATE' then
    if old is not distinct from new then
      return null;
    end if;
    insert into public.audit_log (table_name, action, record_id, old_data, new_data)
    values (tg_table_name, tg_op, new.id, to_jsonb(old), to_jsonb(new));
  else
    insert into public.audit_log (table_name, action, record_id, old_data)
    values (tg_table_name, tg_op, old.id, to_jsonb(old));
  end if;
  return null;
end;
$$;

create trigger authors_history
  after insert or update or delete on authors
  for each row execute function public.log_change();

create trigger books_history
  after insert or update or delete on books
  for each row execute function public.log_change();
