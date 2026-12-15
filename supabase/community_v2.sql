alter table public.billshield_comments
  add column author text not null default 'Anonymous',
  add column gif text,
  add column guest uuid,
  add column creator boolean not null default false,
  add column hidden boolean not null default false,
  add column likes integer not null default 0,
  add column dislikes integer not null default 0;
alter table public.billshield_comments add constraint community_gif_shape check (
  gif is null or gif in ('shock','celebrate','saved','thanks','wow','victory')
  or (length(gif) <= 400 and gif ~ '^https://[A-Za-z0-9][A-Za-z0-9.-]+/[A-Za-z0-9._~/%+-]+[.]gif$')
);
alter policy billshield_public_read on public.billshield_comments using (approved and not hidden);
grant select (author,gif,creator,likes,dislikes) on public.billshield_comments to anon, authenticated;

create table public.billshield_votes (
  comment_id bigint not null references public.billshield_comments(id) on delete cascade,
  guest uuid not null,
  vote smallint not null check(vote in (-1,1)),
  created_at timestamptz not null default now(),
  primary key(comment_id,guest)
);
create index billshield_vote_guest_time on public.billshield_votes (guest,created_at);
alter table public.billshield_votes enable row level security;
revoke all on public.billshield_votes from public,anon,authenticated;

create table public.feature_requests (
  id bigint generated always as identity primary key,
  idea text not null check(char_length(idea) between 8 and 1000),
  guest uuid not null,
  created_at timestamptz not null default now()
);
create index feature_request_time on public.feature_requests(created_at);
alter table public.feature_requests enable row level security;
revoke all on public.feature_requests from public,anon,authenticated;

create function public.billshield_public_post(message text, nickname text, gif_choice text, reply_to bigint, visitor uuid)
returns bigint language plpgsql security definer set search_path='' as $$
declare
  clean text := btrim(message);
  display_name text := coalesce(nullif(btrim(nickname),''),'Anonymous');
  post_id bigint;
begin
  perform pg_advisory_xact_lock(869225944);
  if visitor is null or clean is null or char_length(clean) not between 2 and 700 or
    char_length(display_name) > 32 or display_name ~* '^(creator|project team|admin|moderator|billclaritykit)$' or
    (clean || ' ' || display_name) ~* '(https?://|www[.]|[[:alnum:]._%+-]+@[[:alnum:].-]+[.][[:alpha:]]{2,}|[0-9][0-9 ().+-]{7,}[0-9])'
    then raise exception 'Use 2–700 characters and keep links and contact details out of your post.'; end if;
  if reply_to is not null and not exists (
    select 1 from public.billshield_comments where id=reply_to and approved and not hidden and parent_id is null
  ) then raise exception 'This thread is unavailable.'; end if;
  select id into post_id from public.billshield_comments where guest=visitor and body=clean and
    gif is not distinct from gif_choice and parent_id is not distinct from reply_to and
    approved and not hidden and created_at > now()-interval '5 minutes' limit 1;
  if post_id is not null then return post_id; end if;
  if (select count(*) from public.billshield_comments where guest=visitor and created_at > now()-interval '1 minute') >= 3
     or (select count(*) from public.billshield_comments where created_at > now()-interval '1 hour') >= 120
    then raise exception 'Posting is busy. Please try again shortly.'; end if;
  insert into public.billshield_comments (parent_id,body,author,gif,guest,approved)
  values(reply_to,clean,display_name,gif_choice,visitor,true) returning id into post_id;
  return post_id;
end;
$$;

create function public.billshield_vote(post bigint, visitor uuid, reaction smallint)
returns table(likes integer, dislikes integer) language plpgsql security definer set search_path='' as $$
declare previous smallint;
begin
  if visitor is null or reaction is null or reaction not in (-1,1)
    then raise exception 'Choose a valid reaction.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(visitor::text,0));
  perform 1 from public.billshield_comments where id=post and approved and not hidden for update;
  if not found then raise exception 'This comment is unavailable.'; end if;
  select vote into previous from public.billshield_votes where comment_id=post and guest=visitor;
  if previous is null and (select count(*) from public.billshield_votes where guest=visitor and created_at > now()-interval '1 hour') >= 60
    then raise exception 'Please wait before reacting again.'; end if;
  insert into public.billshield_votes(comment_id,guest,vote) values(post,visitor,reaction)
  on conflict(comment_id,guest) do update set vote=excluded.vote;
  return query update public.billshield_comments c set
    likes=c.likes+(reaction=1)::int-coalesce((previous=1)::int,0),
    dislikes=c.dislikes+(reaction=-1)::int-coalesce((previous=-1)::int,0)
  where id=post returning c.likes,c.dislikes;
end;
$$;

create function public.billshield_feature_request(message text, visitor uuid)
returns void language plpgsql security definer set search_path='' as $$
declare clean text := btrim(message);
begin
  perform pg_advisory_xact_lock(869225945);
  if visitor is null or clean is null or char_length(clean) not between 8 and 1000
    or clean ~* '(https?://|www[.]|[[:alnum:]._%+-]+@[[:alnum:].-]+[.][[:alpha:]]{2,}|[0-9][0-9 ().+-]{7,}[0-9])'
    then raise exception 'Use 8–1,000 characters and leave out links and contact details.'; end if;
  if exists(select 1 from public.feature_requests where guest=visitor and idea=clean and created_at>now()-interval '5 minutes')
    then return; end if;
  if (select count(*) from public.feature_requests where created_at > now()-interval '1 hour') >= 60
    or (select count(*) from public.feature_requests where guest=visitor and created_at > now()-interval '1 hour') >= 3
    then raise exception 'The suggestion inbox is busy. Please try again later.'; end if;
  insert into public.feature_requests(idea,guest) values(clean,visitor);
end;
$$;
revoke all on function public.billshield_public_post(text,text,text,bigint,uuid),
  public.billshield_vote(bigint,uuid,smallint), public.billshield_feature_request(text,uuid)
  from public,anon,authenticated;
grant execute on function public.billshield_public_post(text,text,text,bigint,uuid),
  public.billshield_vote(bigint,uuid,smallint), public.billshield_feature_request(text,uuid)
  to anon,authenticated;

-- For preset path and external GIF support, apply community_gif_urls.sql next.
