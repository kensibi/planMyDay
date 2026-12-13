create extension if not exists pg_net;
create table planner_private.welcome_mail (
 user_id uuid primary key references auth.users on delete cascade,
 request_id bigint, attempts int not null default 0,
 attempted_at timestamptz, accepted_at timestamptz
);
alter table planner_private.welcome_mail enable row level security;
revoke all on planner_private.welcome_mail from public,anon,authenticated;
create function planner_private.queue_welcome() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into planner_private.welcome_mail(user_id) values(new.id) on conflict do nothing;
 return new;
end;
$$;
revoke all on function planner_private.queue_welcome() from public,anon,authenticated;
create trigger queue_welcome after insert on auth.users
 for each row execute function planner_private.queue_welcome();

create function planner_private.deliver_welcome() returns void
language plpgsql set search_path='' as $$
declare
 api_key text;
 recipient record;
 request bigint;
begin
 update planner_private.welcome_mail m set accepted_at=now()
 from net._http_response r where r.id=m.request_id and r.status_code between 200 and 299 and m.accepted_at is null;
 if not exists(select 1 from planner_private.welcome_mail where accepted_at is null and attempts<5) then return; end if;
 select decrypted_secret into api_key from vault.decrypted_secrets where name='RESEND_API_KEY';
 if coalesce(api_key,'')='' then return; end if;
 for recipient in
   select u.id,u.email from planner_private.welcome_mail m join auth.users u on u.id=m.user_id
   where m.accepted_at is null and m.attempts<5 and u.email_confirmed_at is not null
    and u.email is not null and u.deleted_at is null and u.created_at>now()-interval '7 days'
    and (m.attempted_at is null or m.attempted_at<now()-interval '10 minutes')
    and (m.attempts=0 or m.attempted_at>now()-interval '2 hours')
   order by u.created_at limit 1 for update of m skip locked
 loop
   request:=net.http_post(url:='https://api.resend.com/emails',
    headers:=jsonb_build_object('Authorization','Bearer '||api_key,'Content-Type','application/json',
     'Idempotency-Key','welcome/'||recipient.id::text),
    body:=jsonb_build_object('from','Plan My Day <hello@tryplanmyday.com>','to',jsonb_build_array(recipient.email),
      'subject','Welcome to Plan My Day',
      'text',E'Welcome to Plan My Day!\n\nWhere would you like to go first? Choose a starting point and tell us who’s coming. We’ll look for places to explore and a spot for lunch.\n\nPlan your first day at https://tryplanmyday.com/\n\nConnecting a social profile is optional. You can choose your own interests at any time.\n\nThe Plan My Day team'),
    timeout_milliseconds:=10000);
   update planner_private.welcome_mail set request_id=request,attempted_at=now(),attempts=attempts+1 where user_id=recipient.id;
 end loop;
end;
$$;
revoke all on function planner_private.deliver_welcome() from public,anon,authenticated;
select cron.schedule('planner-welcome','* * * * *','select planner_private.deliver_welcome()');
