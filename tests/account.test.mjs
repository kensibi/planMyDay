import {fixture,enterLocation} from './fixtures.mjs'
import {build} from 'esbuild'
import {JSDOM} from 'jsdom'
import {test} from 'node:test'
import assert from 'node:assert/strict'

const {outputFiles:[bundle]}=await build({
 stdin:{contents:'import {createRoot} from "react-dom/client";import Page from "./app/page";createRoot(document.querySelector("main")).render(<Page/>)',resolveDir:process.cwd(),loader:'tsx'},
 bundle:true,write:false,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"','process.env.NEXT_PUBLIC_SUPABASE_URL':'"https://planner.supabase.co"','process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY':'"mock"'}
})
const wait=()=>new Promise(resolve=>setTimeout(resolve,70))
function setup(path='/'){
 const w=new JSDOM('<main></main>',{url:'https://app.test'+path,runScripts:'outside-only'}).window
 const calls=[]
 const user={id:'account-a',email:'example@example.test',app_metadata:{},user_metadata:{},aud:'authenticated'}
 const session={user,access_token:'fake',refresh_token:'test',expires_in:3600,token_type:'bearer'}
 Object.assign(w,{Headers,Response,Request,TextEncoder,TextDecoder,structuredClone,scrollTo(){}})
 w.fetch=async(input,init={})=>{
   const url=new URL(String(input),w.location.href)
   const body=init.body?JSON.parse(init.body):null
   if(url.pathname==='/api/plan')return Response.json(fixture(body.trip.days))
   calls.push({url,body,method:init.method})
   if(url.pathname.endsWith('/settings'))return Response.json({external:{google:false,facebook:false}})
   if(url.pathname.endsWith('/token'))return Response.json(session)
   if(url.pathname.endsWith('/logout'))return new Response(null,{status:204})
   if(url.pathname.endsWith('/saved_trips')){
     if(init.method==='GET')return Response.json([])
     return Response.json({id:'saved-a',city:'London',days:1,starts_on:'2099-01-01',stop_ids:[],...body})
   }
   return new Response(null,{status:404})
 }
 if(path.includes("code="))w.localStorage.setItem("sb-planner-auth-token-code-verifier",JSON.stringify("test-verifier"))
 w.eval(bundle.text)
 const find=q=>w.document.querySelector(q)
 async function click(name){
   const button=[...w.document.querySelectorAll('button')].find(b=>b.textContent===name)
   assert.ok(button,name);button.click();await wait()
 }
 return {w,find,click,calls}
}

test('disabled providers explain setup and leave guest planning available',async()=>{
 const {w,find,click,calls}=setup()
 try{
   await wait()
   for(const name of ['Google','Facebook']){
     await click('Continue with '+name)
     assert.match(find('.account [role=alert]').textContent,/awaiting setup/)
   }
   enterLocation(w);await wait()
   await click('Plan my day ')
   assert.equal(calls.length,2)
   assert.ok(find('.stop'))
 }finally{w.close()}
})

test('email login, explicit family snapshot, edit, delete and sign out isolate the guest',async()=>{
 const {w,find,click,calls}=setup()
 try{
   await wait()
   await click('Family')
   find('[type=checkbox]').click();await wait()
   await click('6–9')
   enterLocation(w);await wait()
   await click('Plan my day ')
   const guest=w.localStorage.getItem('pmd.guest.v1')
   find('[type=email]').value='example@example.test'
   find('[type=password]').value='example password'
   await click('Sign in')
   await click('Saved trips')
   assert.equal(calls.filter(c=>c.method==='POST').length,1)
   await click('Save a copy of this trip')
   const insert=calls.find(c=>c.body?.owner_id)
   assert.deepEqual(Object.keys(insert.body).sort(),['city','days','owner_id','starts_on','stop_ids'])
   assert.equal(insert.body.stop_ids.length,3)
   await click('Save changes')
   await click('Delete saved copy')
   await click('Confirm deletion')
   for(const method of ['PATCH','DELETE']){
     const call=calls.find(c=>c.method===method)
     assert.equal(call.url.searchParams.get('owner_id'),'eq.account-a')
     assert.equal(call.url.searchParams.get('id'),'eq.saved-a')
   }
   await click('Sign out')
   assert.equal(find('.library'),null)
   assert.equal(w.localStorage.getItem('pmd.guest.v1'),guest)
 }finally{w.close()}
})

test('OAuth return exchanges the code once and removes it from the URL',async()=>{
 const {w,calls,click}=setup('/?code=one-time-code')
 try{
   await wait()
   assert.equal(w.location.search,'')
   assert.equal(calls.filter(c=>c.body?.auth_code==='one-time-code').length,1)
   await click('Saved trips')
 }finally{w.close()}
})
