create table public.user_preferences (
 owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 home_town text check (length(home_town) between 1 and 100),
 usual_group text not null check (usual_group in ('Solo','Couple','Family','Friends')),
 budget integer check (budget between 0 and 999999999),
 interests text[] not null check (cardinality(interests)<=13 and interests <@ array['Nature','Culture','Play','Food','Events','Sports','Shopping','Wellness','Running','Hiking','Cycling','Beaches','Music']),
 travel text[] check (cardinality(travel)<=5 and travel <@ array['Short drives','Train or bus','Cycle routes','Gentle walks','Weekend flights'])
);
alter table public.user_preferences enable row level security;
revoke all on public.user_preferences from public, anon, authenticated;
grant select, insert, update, delete on public.user_preferences to authenticated;
create policy own_preferences on public.user_preferences for all to authenticated
 using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
