create table planner_private.home_settings(
 owner_id uuid primary key references auth.users(id) on delete cascade,
 town text not null check(length(trim(town)) between 1 and 100),
 country text not null check(country ~ '^[A-Z]{2}$'),
 region text not null check(region ~ '^[A-Z0-9]{0,4}$'),
 zone text not null, email_enabled boolean not null default false, changed_at timestamptz default now()
);
create table planner_private.holiday_jobs(
 owner_id uuid references planner_private.home_settings(owner_id) on delete cascade,
 holiday date, token uuid unique, started timestamptz, claimed boolean default false,
 attempts integer default 0, finished boolean default false, mail text, request_id bigint,
 mail_attempts integer default 0, last_sent timestamptz, accepted boolean default false,
 primary key(owner_id,holiday)
);
alter table planner_private.home_settings enable row level security;
alter table planner_private.holiday_jobs enable row level security;
revoke all on planner_private.home_settings,planner_private.holiday_jobs from public,anon,authenticated;

create function public.home_settings(action text, settings jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null then raise exception 'Sign in required'; end if;
 if action='delete' then delete from planner_private.home_settings where owner_id=me;
 elsif action='stop' then
   update planner_private.home_settings set email_enabled=false, changed_at=now() where owner_id=me;
 elsif action='save' then
   if not exists(select 1 from pg_timezone_names where name=settings->>'zone') then raise exception 'Invalid timezone'; end if;
   if (settings->>'enabled')::boolean then
     perform public.my_preferences('save',settings->'preferences');
   end if;
   insert into planner_private.home_settings(owner_id,town,country,region,zone,email_enabled)
    values(me,settings->>'town',settings->>'country',settings->>'region',settings->>'zone',(settings->>'enabled')::boolean)
    on conflict(owner_id) do update set town=excluded.town,country=excluded.country,region=excluded.region,zone=excluded.zone,email_enabled=excluded.email_enabled,changed_at=now();
 elsif action is distinct from 'load' then raise exception 'Invalid action'; end if;
 if action in ('stop','save') then
   delete from planner_private.holiday_jobs where owner_id=me and request_id is null;
 end if;
 return (select to_jsonb(h)-'owner_id' from planner_private.home_settings h where owner_id=me);
end;
$$;
revoke all on function public.home_settings(text,jsonb) from public,anon,authenticated;
grant execute on function public.home_settings(text,jsonb) to authenticated;
create function planner_private.stop_holiday() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update planner_private.home_settings set email_enabled=false where owner_id=old.owner_id;
 delete from planner_private.holiday_jobs where owner_id=old.owner_id and request_id is null;
 return old;
end;
$$;
revoke all on function planner_private.stop_holiday() from public,anon,authenticated;
create trigger stop_holiday after delete on planner_private.user_preferences for each row execute function planner_private.stop_holiday();

create function public.holiday_work(ticket uuid, action text, body text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare j planner_private.holiday_jobs;
begin
 select x.* into j from planner_private.holiday_jobs x join planner_private.home_settings h using(owner_id)
 where x.token=ticket and not x.finished and h.email_enabled and x.started>now()-interval '6 minutes'
 and x.holiday=(now() at time zone h.zone)::date+7 for update of x;
 if not found then return null; end if;
 if action='claim' and not j.claimed then
   update planner_private.holiday_jobs set claimed=true where token=ticket;
   return (select jsonb_build_object('date',j.holiday,'city',h.town,'country',h.country,'region',h.region,'zone',h.zone,
    'group',p.usual_group,'budget',coalesce(p.budget::text,''),'interests',p.interests,'travel',p.travel)
    from planner_private.home_settings h join planner_private.user_preferences p using(owner_id) where h.owner_id=j.owner_id);
 elsif action='finish' and j.claimed and (body is null or length(body) between 1 and 15000) then
   update planner_private.holiday_jobs set finished=true,mail=body,token=null where token=ticket;
   return 'true'::jsonb;
 end if;
 return null;
end;
$$;
revoke all on function public.holiday_work(uuid,text,text) from public,anon,authenticated;
grant execute on function public.holiday_work(uuid,text,text) to anon;
create function planner_private.holiday_tick() returns void language plpgsql set search_path='' as $$
declare item record; secret text; request bigint; nonce uuid;
begin
 delete from planner_private.holiday_jobs where holiday<current_date+5;
 update planner_private.holiday_jobs j set accepted=true,mail=null from net._http_response r
 where j.request_id=r.id and not j.accepted and r.status_code between 200 and 299;
 if not exists(select 1 from planner_private.home_settings where email_enabled) then return; end if;
 select decrypted_secret into secret from vault.decrypted_secrets where name='RESEND_API_KEY';
 if coalesce(secret,'')='' then return; end if;
 insert into planner_private.holiday_jobs(owner_id,holiday)
 select h.owner_id,(now() at time zone h.zone)::date+7
 from planner_private.home_settings h join auth.users u on u.id=h.owner_id
 where h.email_enabled and u.email_confirmed_at is not null and u.deleted_at is null
 and (now() at time zone h.zone)::time>='08:00' on conflict do nothing;
 for item in select j.* from planner_private.holiday_jobs j join planner_private.home_settings h using(owner_id)
 where h.email_enabled and j.holiday=(now() at time zone h.zone)::date+7 and not j.finished and j.attempts<3
 and (j.started is null or j.started<now()-interval '8 minutes') order by j.started nulls first limit 2 for update of j skip locked
 loop
   nonce:=gen_random_uuid();
   update planner_private.holiday_jobs set token=nonce,started=now(),claimed=false,attempts=attempts+1
    where owner_id=item.owner_id and holiday=item.holiday;
   perform net.http_post(url:='https://tryplanmyday.com/api/holiday',body:=jsonb_build_object('ticket',nonce),timeout_milliseconds:=15000);
 end loop;
 for item in select j.*,u.email from planner_private.holiday_jobs j join planner_private.home_settings h using(owner_id)
 join auth.users u on u.id=j.owner_id where h.email_enabled and u.email_confirmed_at is not null and u.deleted_at is null
 and j.mail is not null and not j.accepted and j.mail_attempts<4 and (j.last_sent is null or j.last_sent<now()-interval '10 minutes')
 and j.holiday=(now() at time zone h.zone)::date+7 order by j.last_sent nulls first limit 1 for update of j skip locked
 loop
   request:=net.http_post(url:='https://api.resend.com/emails',headers:=jsonb_build_object('Authorization','Bearer '||secret,
    'Content-Type','application/json','Idempotency-Key','holiday/'||item.owner_id::text||'/'||item.holiday::text),
    body:=jsonb_build_object('from','Plan My Day <hello@tryplanmyday.com>','to',jsonb_build_array(item.email),
    'subject','Your holiday itinerary for '||item.holiday::text,'text',item.mail||E'\n\nManage or stop holiday emails in Location & holiday emails at https://tryplanmyday.com/'),timeout_milliseconds:=10000);
   update planner_private.holiday_jobs set request_id=request,mail_attempts=mail_attempts+1,last_sent=now()
   where owner_id=item.owner_id and holiday=item.holiday;
 end loop;
end;
$$;
revoke all on function planner_private.holiday_tick() from public,anon,authenticated;
select cron.schedule('planner-holiday','* * * * *','select planner_private.holiday_tick()');
notify pgrst,'reload schema';
