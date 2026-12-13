import {fixture,enterLocation} from './fixtures.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {JSDOM} from 'jsdom'
const wait=()=>new Promise(r=>setTimeout(r,50))
test('guest can confirm permission, generate a weekend, swap and delete',async()=>{
 const dom=new JSDOM(readFileSync('preview.html','utf8'),{url:'https://preview.test',runScripts:'dangerously'})
 const {window:w}=dom
 w.scrollTo=()=>{}
 w.fetch=async(url,{body})=>{
   const {trip,swap}=JSON.parse(body)
   assert.equal(url,'/api/plan')
   assert.equal(trip.ages,undefined)
   return Response.json(fixture(trip.days,swap))
 }
 const find=q=>w.document.querySelector(q)
 async function click(el){assert.ok(el);el.click();await wait()}
 const button=text=>Array.from(w.document.querySelectorAll('button')).find(el=>el.textContent===text)
 try{
  await wait()
  enterLocation(w);await wait()
  await click(button('Two days'))
  await click(button('Family'))
  await click(find('.primary'))
  assert.match(find('[role=alert]').textContent,/permission/)
  await click(find('[type=checkbox]'))
  await click(button('6–9'))
  await click(find('.primary'))
  assert.equal(w.document.querySelectorAll('.stop').length,6)
  const first=find('strong').textContent
  await click(find('.stop button'))
  assert.equal(find('[aria-label^="Swap"]').disabled,true)
  await click(find('.stop button'))
  await click(find('[aria-label^="Swap"]'))
  assert.notEqual(find('strong').textContent,first)
  assert.equal(w.localStorage.length,1)
  await click(button('Delete guest trip'))
  assert.equal(w.localStorage.length,0)
 }finally{w.close()}
})

function reopen(stops=fixture().stops){
 return new JSDOM(readFileSync('preview.html','utf8'),{
  url:'https://preview.test',runScripts:'dangerously',
  beforeParse(w){
   w.localStorage.setItem('pmd.guest.v1',JSON.stringify({trip:{
    city:'London',days:1,date:'2099-01-01',group:'Family',ages:['6–9'],interests:[],budget:''
   },stops,alternatives:[],signature:'test'}))
  }
 }).window
}
for(const action of ['expiry','withdrawal','another tab deleting the trip']){
 test('editing a restored family trip respects '+action,async()=>{
  const w=reopen()
  const find=q=>w.document.querySelector(q)
  try{
   await wait()
   find('section button').click()
   await wait()
   assert.equal(find('[type=checkbox]').checked,true)
   if(action==='expiry'){
    w.Date.now=()=>Date.parse('2099-01-03T00:00:00Z')
    w.document.dispatchEvent(new w.Event('visibilitychange'))
   }else if(action==='withdrawal')find('[type=checkbox]').click()
   else{
    w.localStorage.clear()
    w.dispatchEvent(new w.StorageEvent('storage',{storageArea:w.localStorage}))
   }
   await wait()
   assert.equal(w.localStorage.length,0)
   assert.equal(find('[type=checkbox]'),null)
   assert.equal(find('.actions'),null)
  }finally{w.close()}
 })
}
test('incomplete stored plans are discarded',async()=>{
 const w=reopen([])
 try{
  await wait()
  assert.equal(w.localStorage.length,0)
  assert.ok(w.document.querySelector('form'))
 }finally{w.close()}
})
test('cancel edits restores the original trip and permission',async()=>{
 const w=reopen()
 const find=q=>w.document.querySelector(q)
 try{
  await wait()
  const saved=w.localStorage.getItem('pmd.guest.v1')
  const original=find('section').textContent
  find('section button').click()
  await wait()
  find('fieldset button:nth-child(2)').click()
  await wait()
  find('.actions button').click()
  await wait()
  assert.equal(find('section').textContent,original)
  assert.equal(w.localStorage.getItem('pmd.guest.v1'),saved)
  find('section button').click()
  await wait()
  assert.equal(find('[type=checkbox]').checked,true)
 }finally{w.close()}
})

test('location is opt-in, approximate and never saved as coordinates',async()=>{
 const w=new JSDOM(readFileSync('preview.html','utf8'),{url:'https://preview.test',runScripts:'dangerously'}).window
 w.scrollTo=()=>{}
 let asked=0,body
 Object.defineProperty(w.navigator,'geolocation',{value:{getCurrentPosition(ok){
   asked++;ok({coords:{latitude:51.50731,longitude:-0.12781}})
 }}})
 w.fetch=async(_,init)=>{
   body=JSON.parse(init.body)
   const data=fixture()
   data.alternatives=[{...data.stops[0],name:'Another place'}]
   return Response.json(data)
 }
 try{
  await wait()
  assert.equal(asked,0)
  w.document.querySelector('.origin button').click()
  await wait()
  assert.equal(asked,1)
  w.document.querySelector('.primary').click()
  await wait()
  assert.deepEqual(body.area,[51.5,-0.12])
  assert.ok(w.document.querySelector('.nearby').textContent.includes('Another place'))
  assert.ok(!w.localStorage.getItem('pmd.guest.v1').includes('51.5'))
 }finally{w.close()}
})
test('permission denial allows manual location and server errors never create a sample trip',async()=>{
 const w=new JSDOM(readFileSync('preview.html','utf8'),{url:'https://preview.test',runScripts:'dangerously'}).window
 Object.defineProperty(w.navigator,'geolocation',{value:{getCurrentPosition(_,fail){fail()}}})
 let body
 w.fetch=async(_,init)=>{body=JSON.parse(init.body);return Response.json({error:'Unavailable'},{status:503})}
 try{
  await wait()
  w.document.querySelector('.origin button').click();await wait()
  assert.match(w.document.querySelector('[role=alert]').textContent,/unavailable/)
  enterLocation(w,'Bristol, UK');await wait()
  w.document.querySelector('.primary').click();await wait()
  assert.equal(body.trip.city,'Bristol, UK')
  assert.equal(body.area,undefined)
  assert.equal(w.localStorage.length,0)
  assert.equal(w.document.querySelector('.stop'),null)
 }finally{w.close()}
})

test('partial results stay visible, retry completes the plan and model is server-only',async()=>{
 const w=new JSDOM(readFileSync('preview.html','utf8'),{url:'https://preview.test',runScripts:'dangerously'}).window
 const calls=[]
 w.scrollTo=()=>{}
 w.fetch=async(_,init)=>{
   calls.push(JSON.parse(init.body))
   return Response.json(calls.length===1?{...fixture(),partial:true,stops:fixture().stops.slice(1)}:fixture())
 }
 try{
  await wait()
  assert.equal(w.document.querySelector('.model,select'),null)
  enterLocation(w);await wait()
  w.document.querySelector('.primary').click();await wait()
  assert.equal('model' in calls[0],false)
  assert.equal(w.document.querySelectorAll('.stop').length,2)
  assert.match(w.document.querySelector('.shortlist').textContent,/2 of 3/)
  w.document.querySelector('.shortlist button').click();await wait()
  assert.equal(w.document.querySelector('.shortlist'),null)
  assert.equal(w.document.querySelectorAll('.stop').length,3)
 }finally{w.close()}
})

test('tomorrow runs in the background and shows a completion notice with group preferences',async()=>{
 const w=new JSDOM(readFileSync('preview.html','utf8'),{url:'https://preview.test',runScripts:'dangerously'}).window
 const button=t=>[...w.document.querySelectorAll('button')].find(b=>b.textContent===t)
 const calls=[]
 w.scrollTo=()=>{}
 w.fetch=async(url,init)=>{
   const body=JSON.parse(init.body);calls.push({url,body})
   if(!body.ticket)return Response.json({ticket:'a'.repeat(64),status:'pending',push:false})
   return Response.json({status:'ready',data:{...fixture(),video:{state:'reviewed',id:'abcdefghijk'}}})
 }
 try{
   await wait();enterLocation(w);await wait()
   for(const label of ['Tomorrow','Couple','Add companion','Hiking']){button(label).click();await wait()}
   w.document.querySelector('.primary').click();await wait()
   assert.equal(calls[0].url,'/api/research')
   assert.deepEqual(calls[0].body.trip.companions,[['Hiking']])
   assert.ok(w.document.querySelector('.research'))
   await new Promise(r=>setTimeout(r,1700))
   assert.ok(w.document.querySelector('.progress'))
   assert.ok(button('Watch the guide'))
   assert.ok(!w.localStorage.getItem('pmd.guest.v1').includes('abcdefghijk'))
   assert.equal(w.localStorage.getItem('pmd.pending.v1'),null)
 }finally{w.close()}
})

test('a social caption remains local and only confirmed hobbies reach planning',async()=>{
 const w=new JSDOM(readFileSync('preview.html','utf8'),{url:'https://preview.test',runScripts:'dangerously'}).window
 const button=t=>[...w.document.querySelectorAll('button')].find(b=>b.textContent===t)
 const calls=[]
 w.scrollTo=()=>{}
 w.fetch=async(_,init)=>{calls.push(init.body);return Response.json(fixture())}
 try{
   await wait();enterLocation(w);await wait()
   button('Instagram').click();await wait()
   assert.equal(w.document.querySelector('.guide input[type=file]'),null)
   w.document.querySelector('.guide input[type=checkbox]').click();await wait()
   const field=w.document.querySelector('.guide details textarea')
   Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype,'value').set.call(field,'private-caption hiking and running')
   field.dispatchEvent(new w.Event('input',{bubbles:true}));await wait()
   button('Review my interests').click();await wait()
   assert.equal(calls.length,0)
   button('Use these interests').click();await wait()
   w.document.querySelector('.primary').click();await wait()
   assert.deepEqual(JSON.parse(calls[0]).trip.interests,['Running','Hiking'])
   assert.ok(!calls[0].includes('private-caption'))
   assert.ok(!w.localStorage.getItem('pmd.guest.v1').includes('private-caption'))
   button('Withdraw and delete guest trip').click();await wait()
   assert.equal(w.localStorage.length,0)
 }finally{w.close()}
})
test('the default location uses permission on submit and sends no exact coordinates',async()=>{
 const w=new JSDOM(readFileSync('preview.html','utf8'),{url:'https://preview.test',runScripts:'dangerously'}).window
 w.scrollTo=()=>{}
 let body
 Object.defineProperty(w.navigator,'geolocation',{value:{getCurrentPosition(ok){ok({coords:{latitude:51.50345,longitude:-0.12456}})}}})
 w.fetch=async(_,init)=>{body=JSON.parse(init.body);return Response.json(fixture())}
 try{
  await wait();w.document.querySelector('.primary').click();await wait()
  assert.deepEqual(body.area,[51.5,-0.12])
  assert.equal(w.document.querySelectorAll('.stop').length,3)
 }finally{w.close()}
})
test('a natural-language request updates an editable brief before any venue search',async()=>{
 const w=new JSDOM(readFileSync('preview.html','utf8'),{url:'https://preview.test',runScripts:'dangerously'}).window
 const calls=[]
 w.fetch=async(url,init)=>{
   calls.push(url)
   const {today}=JSON.parse(init.body)
   return Response.json({reply:'How about a park and a café?',city:'York',days:1,date:today,interests:['Nature'],companions:[['Nature','Food']],group:'Couple',wish:'Short walk',budget:'40'})
 }
 try{
   await wait()
   const field=w.document.querySelector('#request')
   Object.getOwnPropertyDescriptor(w.HTMLTextAreaElement.prototype,'value').set.call(field,'A short walk in York with my partner')
   field.dispatchEvent(new w.Event('input',{bubbles:true}));await wait()
   w.document.querySelector('.primary').click();await wait()
   assert.deepEqual(calls,['/api/brief'])
   assert.equal(w.document.querySelector('#origin').value,'York')
   assert.match(w.document.querySelector('.match').textContent,/Shared interests · Nature/)
   assert.equal(w.document.querySelector('[type=number]').value,'40')
 }finally{w.close()}
})
