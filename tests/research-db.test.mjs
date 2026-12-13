import {PGlite} from '@electric-sql/pglite'
import {readFileSync,readdirSync} from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
test('research jobs require worker access, expire and cannot be revived after cancellation',async()=>{
 const db=new PGlite()
 try{
  const file=readdirSync('supabase/migrations').find(f=>f.endsWith('_research.sql'))
  await db.exec('create role anon; create role authenticated; create schema planner_private;')
  await db.exec(readFileSync('supabase/migrations/'+file,'utf8').split('create extension')[0])
  await db.exec("insert into planner_private.worker_access values(encode(sha256(convert_to('test','UTF8')),'hex'));set role anon")
  const call=async(action,key='test')=>(await db.query("select public.planner_research($1,repeat('a',64),$2,'ciphertext') as value",[key,action])).rows[0].value
  await assert.rejects(call('start','bad'))
  assert.equal(await call('start'),'pending')
  assert.equal(await call('finish'),'ready')
  assert.equal(await call('read'),'ciphertext')
  await db.exec("reset role;update planner_private.research_jobs set created_at=now()-interval '24 hours';set role anon")
  assert.equal(await call('read'),'gone')
  await call('remove')
  assert.equal(await call('finish'),'gone')
 }finally{await db.close()}
})
