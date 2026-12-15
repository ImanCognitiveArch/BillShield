create table public.billshield_comments (
  id bigint generated always as identity primary key,
  parent_id bigint references public.billshield_comments(id) on delete cascade,
  body text not null check (char_length(body) between 8 and 700),
  approved boolean not null default false,
  created_at timestamptz not null default now()
);
create index billshield_comment_time on public.billshield_comments (created_at desc);
create index billshield_comment_parent on public.billshield_comments (parent_id);
alter table public.billshield_comments enable row level security;
revoke all on public.billshield_comments from public, anon, authenticated;
grant select (id, parent_id, body, created_at, approved) on public.billshield_comments to anon, authenticated;
create policy billshield_public_read on public.billshield_comments for select to anon, authenticated
  using (approved is true);
create function public.billshield_submit(message text, reply_to bigint default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  clean text := pg_catalog.btrim(message);
begin
  perform pg_catalog.pg_advisory_xact_lock(869225943);
  if clean is null or char_length(clean) not between 8 and 700 or
     clean ~* '(https?://|www\.|[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}|[0-9][0-9 ().+-]{7,}[0-9])' then
    raise exception 'Use 8–700 characters and leave out links and contact details.';
  end if;
  if reply_to is not null and not exists (
    select 1 from public.billshield_comments where id=reply_to and approved and parent_id is null
  ) then
    raise exception 'This thread is unavailable.';
  end if;
  if (select count(*) from public.billshield_comments where not approved) >= 100 or
     (select count(*) from public.billshield_comments where created_at > now() - interval '1 hour') >= 24 then
    raise exception 'The moderation queue is full. Please try again later.';
  end if;
  if exists (select 1 from public.billshield_comments where body=clean and parent_id is not distinct from reply_to
      and created_at > now() - interval '1 day') then
    return;
  end if;
  insert into public.billshield_comments (parent_id, body) values (reply_to, clean);
end;
$$;
revoke all on function public.billshield_submit(text,bigint) from public;
grant execute on function public.billshield_submit(text,bigint) to anon, authenticated;
