create table planner_private.weekly_reminders(
 owner_id uuid primary key references auth.users(id) on delete cascade,
 zone text not null, opted_in_at timestamptz not null default now(),
 week_start date, attempts int not null default 0, request_id bigint,
 last_attempt timestamptz, accepted boolean not null default false
);
alter table planner_private.weekly_reminders enable row level security;
revoke all on planner_private.weekly_reminders from public,anon,authenticated;

create function public.weekly_reminder(action text, tz text default null)
returns text language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null then raise exception 'Sign in required'; end if;
 if action='enable' then
   if not exists(select 1 from pg_timezone_names where name=tz) then raise exception 'Invalid zone'; end if;
   insert into planner_private.weekly_reminders(owner_id,zone) values(me,tz)
    on conflict(owner_id) do update set zone=excluded.zone,opted_in_at=now();
 elsif action='disable' then
   delete from planner_private.weekly_reminders where owner_id=me;
 elsif action is distinct from 'load' then raise exception 'Invalid action'; end if;
 return (select zone from planner_private.weekly_reminders where owner_id=me);
end;
$$;
revoke all on function public.weekly_reminder(text,text) from public,anon,authenticated;
grant execute on function public.weekly_reminder(text,text) to authenticated;

create function planner_private.weekly_tick() returns void language plpgsql set search_path='' as $$
declare recipient record; secret text; req bigint;
begin
 update planner_private.weekly_reminders w set accepted=true from net._http_response r
 where r.id=w.request_id and not w.accepted and r.status_code between 200 and 299;
 for recipient in
   select w.owner_id,u.email,date_trunc('week',now() at time zone w.zone)::date as monday
   from planner_private.weekly_reminders w join auth.users u on u.id=w.owner_id
   where u.email_confirmed_at is not null and u.deleted_at is null and u.email is not null
    and extract(isodow from now() at time zone w.zone)=4
    and (now() at time zone w.zone)::time>='09:00'
    and (w.week_start is distinct from date_trunc('week',now() at time zone w.zone)::date
      or (not w.accepted and w.attempts<4 and w.last_attempt<now()-interval '15 minutes'))
   order by w.last_attempt nulls first limit 1 for update of w skip locked
 loop
   select decrypted_secret into secret from vault.decrypted_secrets where name='RESEND_API_KEY';
   if coalesce(secret,'')='' then return; end if;
   req:=net.http_post(url:='https://api.resend.com/emails',
    headers:=jsonb_build_object('Authorization','Bearer '||secret,'Content-Type','application/json',
      'Idempotency-Key','weekly/'||recipient.owner_id::text||'/'||recipient.monday::text),
    body:=jsonb_build_object('from','Plan My Day <hello@tryplanmyday.com>','to',jsonb_build_array(recipient.email),
     'subject','What would you like to do this weekend?',
     'text',E'Your weekend is coming up. Tell Plan My Day who’s coming and what you feel like doing, and we’ll put together an outing.\n\nStart planning at https://tryplanmyday.com/\n\nYou opted in to weekly reminders. To unsubscribe, sign in and turn off Weekly reminders under Email settings at https://tryplanmyday.com/#email-settings'),
    timeout_milliseconds:=10000);
   update planner_private.weekly_reminders set request_id=req,last_attempt=now(),accepted=false,
    attempts=case when week_start=recipient.monday then attempts+1 else 1 end,week_start=recipient.monday
    where owner_id=recipient.owner_id;
 end loop;
end;
$$;
revoke all on function planner_private.weekly_tick() from public,anon,authenticated;
select cron.schedule('planner-weekly-reminder','* * * * *','select planner_private.weekly_tick()');
notify pgrst,'reload schema';
