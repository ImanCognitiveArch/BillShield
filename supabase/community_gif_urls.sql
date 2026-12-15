-- Apply after discussion.sql and community_v2.sql.
-- Retain gif and its RPC argument for existing clients. Expose the normalized
-- image URL as a stored generated column so legacy and new writes stay in sync.
alter table public.billshield_comments
  add column gif_url text generated always as (
    case
      when gif in ('shock','celebrate','saved','thanks','wow','victory')
        then 'reactions/' || gif || '.gif'
      when gif ~ '^([.]/)?(gifs|reactions)/(shock|celebrate|saved|thanks|wow|victory)[.]gif$'
        then 'reactions/' || split_part(gif, '/', array_length(string_to_array(gif, '/'), 1))
      else gif
    end
  ) stored;

-- Validate both generations of clients without changing the posting RPC,
-- moderation policy, or any historical rows.
alter table public.billshield_comments
  drop constraint community_gif_shape,
  add constraint community_gif_shape check (
    gif is null or gif in ('shock','celebrate','saved','thanks','wow','victory')
    or gif ~ '^([.]/)?(gifs|reactions)/(shock|celebrate|saved|thanks|wow|victory)[.]gif$'
    or (length(gif) <= 400 and
        gif ~* '^https://[a-z0-9][a-z0-9.-]*[.][a-z]{2,}/[a-z0-9._~/%+/-]+[.]gif([?][a-z0-9._~/%+&=:-]+)?$')
  );

grant select (gif_url) on public.billshield_comments to anon, authenticated;
notify pgrst, 'reload schema';
