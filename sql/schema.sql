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

create policy "anon full access" on authors
  for all to anon using (true) with check (true);

create policy "anon full access" on books
  for all to anon using (true) with check (true);
