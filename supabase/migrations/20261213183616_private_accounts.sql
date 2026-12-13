alter table public.saved_trips set schema planner_private;
alter table public.user_preferences set schema planner_private;
revoke all on schema planner_private from public, anon, authenticated;
revoke all on all tables in schema planner_private from public, anon, authenticated;
-- Compatibility for existing clients. The view has no stored rows. Invoker
-- privileges enforce the original own_trips RLS policy for every operation.
grant select,insert,update,delete on planner_private.saved_trips to authenticated;
create view public.saved_trips with (security_invoker=true) as
 select id,owner_id,city,starts_on,days,stop_ids,created_at from planner_private.saved_trips;
revoke all on public.saved_trips from public,anon,authenticated;
grant select,insert,update,delete on public.saved_trips to authenticated;

create function public.my_preferences(action text, prefs jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid := auth.uid();
 item planner_private.user_preferences;
begin
 if uid is null then raise exception 'Sign in required'; end if;
 if action='delete' then
   delete from planner_private.user_preferences where owner_id=uid;
   return null;
 elsif action='save' then
   item := jsonb_populate_record(null::planner_private.user_preferences,prefs);
   insert into planner_private.user_preferences(owner_id,home_town,usual_group,budget,interests,travel)
   values(uid,item.home_town,item.usual_group,item.budget,item.interests,item.travel)
   on conflict(owner_id) do update set home_town=excluded.home_town,usual_group=excluded.usual_group,
     budget=excluded.budget, interests=excluded.interests,travel=excluded.travel;
 elsif action is distinct from 'load' then raise exception 'Unknown operation';
 end if;
 return (select to_jsonb(p)-'owner_id' from planner_private.user_preferences p where p.owner_id=uid);
end;
$$;
revoke all on function public.my_preferences(text,jsonb) from public,anon,authenticated;
grant execute on function public.my_preferences(text,jsonb) to authenticated;
notify pgrst, 'reload schema';
