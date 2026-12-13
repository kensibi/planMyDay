import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'

test('migration isolates account libraries and rejects inactive rights',async()=>{
 const db=new PGlite()
 try{
  await db.exec(`create role anon; create role authenticated;
   create schema auth;
   create table auth.users(id uuid primary key);
   create function auth.uid() returns uuid language sql stable as
   $$select current_setting('test.uid')::uuid$$;
   grant usage on schema auth to authenticated;
   insert into auth.users values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');`)
  await db.exec(readFileSync('supabase/migrations/20261213132425_beta.sql','utf8'))
  const insert="insert into public.saved_trips(city,starts_on,days,stop_ids) values ('Paris',current_date,1,array['a'])"
  await db.exec("set role authenticated; set test.uid='00000000-0000-0000-0000-000000000001';"+insert)
  const trips=async()=> (await db.query('select * from public.saved_trips')).rows.length
  assert.equal(await trips(),1)
  await db.exec("set test.uid='00000000-0000-0000-0000-000000000002'")
  assert.equal(await trips(),0)
  assert.equal((await db.query("update public.saved_trips set city='London' returning id")).rows.length,0)
  assert.equal((await db.query('delete from public.saved_trips returning id')).rows.length,0)
  await assert.rejects(db.exec("insert into public.saved_trips(owner_id,city,starts_on,days,stop_ids) values ('00000000-0000-0000-0000-000000000001','London',current_date,1,array['a'])"))
  await db.exec(insert)
  await assert.rejects(db.exec("update public.saved_trips set owner_id='00000000-0000-0000-0000-000000000001'"))
  await db.exec("update public.saved_trips set city='Tokyo'")
  assert.equal((await db.query('select city from public.saved_trips')).rows[0].city,'Tokyo')
  await db.exec('delete from public.saved_trips')
  await db.exec("set test.uid='00000000-0000-0000-0000-000000000001'")
  assert.equal((await db.query('select city from public.saved_trips')).rows[0].city,'Paris')
  await assert.rejects(db.exec("select * from planner_private.licences"))
  await db.exec("reset role; set role anon")
  await assert.rejects(trips())
  await db.exec(`reset role;
    insert into planner_private.licences values
    (gen_random_uuid(),'GB','record','creator',true,true,true,now()-interval '1 day',now()+interval '1 day',null),
    (gen_random_uuid(),'US','record','creator',true,false,true,now()-interval '1 day',now()+interval '1 day',null),
    (gen_random_uuid(),'JP','record','creator',true,true,true,now()-interval '2 days',now()-interval '1 day',null);`)
  const eligible=async()=> (await db.query('select territory from planner_private.eligible_files')).rows
  assert.deepEqual(await eligible(),[{territory:'GB'}])
  await db.exec(readFileSync('supabase/migrations/20261213140917_astra_media.sql','utf8'))
  const approved=async()=> (await db.query('select * from planner_private.approved_media')).rows.length
  assert.equal(await approved(),0)
  await db.exec("update planner_private.licences set verified_sha256=repeat('a',64),verified_at=now()")
  assert.equal(await approved(),1)
  await db.exec("insert into planner_private.video_reviews select *, '[]'::jsonb,now() from planner_private.approved_media")
  assert.equal((await db.query('select * from planner_private.current_reviews')).rows.length,1)
  await db.exec('update planner_private.licences set revoked_at=now()')
  assert.equal((await db.query('select * from planner_private.current_reviews')).rows.length,0)
  await db.exec('update planner_private.licences set revoked_at=null')
  assert.equal(await approved(),0)
  await db.exec('update planner_private.licences set revoked_at=now()')
  assert.deepEqual(await eligible(),[])
 }finally{await db.close()}
})
