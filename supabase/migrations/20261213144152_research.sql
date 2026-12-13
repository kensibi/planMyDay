create table planner_private.research_jobs (
  id text primary key check (id ~ '^[a-f0-9]{64}$'),
  result text check (length(result)<=150000),
  created_at timestamptz not null default now()
);
alter table planner_private.research_jobs enable row level security;
revoke all on planner_private.research_jobs from public, anon, authenticated;
create table planner_private.worker_access (digest text primary key);
alter table planner_private.worker_access enable row level security;
revoke all on planner_private.worker_access from public, anon, authenticated;

create function public.planner_research(secret text, job text, action text, payload text default null)
returns text language plpgsql security definer set search_path='' as $$
declare
  answer text;
begin
  if not exists(select 1 from planner_private.worker_access where digest=encode(sha256(convert_to(secret,'UTF8')),'hex')) then
    raise exception 'Access denied';
  end if;
  if action='start' then
    insert into planner_private.research_jobs(id) values(job);
    return 'pending';
  elsif action='finish' then
    update planner_private.research_jobs set result=payload
      where id=job and result is null and created_at>now()-interval '5 minutes';
    if found then return 'ready'; end if;
  elsif action='remove' then
    delete from planner_private.research_jobs where id=job;
  elsif action='read' then
    select coalesce(result,case when created_at>now()-interval '5 minutes' then 'pending' else 'timeout' end)
      into answer from planner_private.research_jobs
      where id=job and created_at>now()-interval '23 hours';
    return coalesce(answer,'gone');
  end if;
  return 'gone';
end;
$$;
revoke all on function public.planner_research(text,text,text,text) from public,authenticated;
grant execute on function public.planner_research(text,text,text,text) to anon;

create extension if not exists pg_cron;
select cron.schedule('cleanup-planner-research','*/15 * * * *',
  $job$delete from planner_private.research_jobs where created_at<=now()-interval '23 hours'$job$);
