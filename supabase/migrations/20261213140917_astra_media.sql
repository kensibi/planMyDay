alter table planner_private.licences
  add column verified_sha256 text check (verified_sha256 ~ '^[0-9a-f]{64}$'),
  add column verified_at timestamptz;
alter table planner_private.licences enable row level security;

-- A change to the signed grant invalidates approval of the video bytes.
create function planner_private.clear_media_approval() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.verified_at := null;
  new.verified_sha256 := null;
  return new;
end;
$$;
create trigger clear_media_approval before update of signed_record, rights_holder,
  asset_id, territory, allow_ai, allow_transfer, allow_display, starts_at, expires_at, revoked_at
  on planner_private.licences for each row execute function planner_private.clear_media_approval();
create view planner_private.approved_media as
 select asset_id,territory,verified_sha256,verified_at
 from planner_private.eligible_files join planner_private.licences using (asset_id,territory)
 where verified_sha256 is not null and verified_at<=now();
create table planner_private.video_reviews (
  asset_id uuid not null, territory text not null, verified_sha256 text not null,
  verified_at timestamptz not null, observations jsonb not null check(jsonb_typeof(observations)='array'),
  reviewed_at timestamptz not null default now(),
  primary key(asset_id,territory),
  foreign key(asset_id,territory) references planner_private.licences on delete cascade
);
alter table planner_private.video_reviews enable row level security;
create view planner_private.current_reviews as
 select asset_id,territory,observations,reviewed_at from planner_private.video_reviews
 join planner_private.approved_media using(asset_id,territory,verified_sha256,verified_at);
revoke all on all tables in schema planner_private from public,anon,authenticated;
revoke all on function planner_private.clear_media_approval() from public,anon,authenticated;
