import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {fixture} from './fixtures.mjs'
const {outputFiles:[bundle]}=await build({entryPoints:['app/api/plan/route.ts'],bundle:true,platform:'node',format:'esm',write:false})
const {POST}=await import('data:text/javascript;base64,'+Buffer.from(bundle.contents).toString('base64'))
const trip={city:'London',group:'Family',interests:['Play'],date:'2099-01-01',days:1,budget:'',ages:['0–2']}
function request(swap,model,days=1,ip=model??"default"){
 return POST(new Request('https://app.test/api/plan',{method:'POST',headers:{'Content-Type':'application/json','x-vercel-forwarded-for':ip},body:JSON.stringify({trip:{...trip,days},swap,model})}))
}
test('missing configuration, real request contract, sourced output and swap integrity',async t=>{
 delete process.env.OPENAI_API_KEY
 assert.equal((await request()).status,503)
 process.env.OPENAI_API_KEY='test-only'
 let result=fixture()
 let answer
 t.mock.method(globalThis,'fetch',async(url,init)=>{
   answer={url,init,body:JSON.parse(init.body)}
   return Response.json({status:'completed',output:[
     {type:'web_search_call',status:'completed',action:{sources:fixture().stops.map(s=>({url:s.source}))}},
     {type:'message',content:[{type:'output_text',text:JSON.stringify(result)}]}
   ]})
 })
 const res=await request()
 assert.equal(res.status,200)
 assert.equal(answer.url,'https://api.openai.com/v1/responses')
 assert.equal(answer.body.model,'gpt-6-luna')
 assert.equal(answer.body.max_tool_calls,1)
 assert.equal(answer.body.max_output_tokens,2200)
 assert.equal(answer.body.parallel_tool_calls,false)
 assert.equal(answer.body.store,false)
 assert.equal(answer.body.tools[0].type,'web_search')
 assert.equal(answer.body.input.includes('ages'),false)
 const data=await res.json()
 assert.equal('model' in data,false)
 const {signature,stops}=data
 const swap={index:0,signature,names:stops.map(s=>s.name)}
 assert.equal((await request({...swap,signature:'tampered'})).status,400)
 assert.equal((await request(swap)).status,422)
 result=fixture(1,swap)
 assert.equal((await request(swap)).status,200)
 result.stops[0].source='https://unrelated.example.com'
 const partial=await (await request()).json()
 assert.equal(partial.partial,true)
 assert.deepEqual(partial.stops,fixture().stops.slice(1))
 result.stops.forEach(s=>s.source='javascript:alert(1)')
 assert.equal((await request()).status,422)
})
test('citations and alternatives can complete a day without extra requests',async t=>{
 let calls=0
 const result=fixture()
 result.stops[1].source='https://unsupported.test'
 result.stops[0].source+='/?utm_source=abc'
 result.alternatives=[{...result.stops[2],name:'Replacement',source:'https://example.org/replacement'}]
 t.mock.method(globalThis,'fetch',async()=>{
   calls++
   return Response.json({status:'completed',output:[
     {type:'web_search_call',status:'completed',action:{sources:[{url:'https://example.org/0'},{url:'https://example.org/2'},{url:'https://['}]}},
     {type:'message',content:[{type:'output_text',text:JSON.stringify(result),annotations:[{type:'url_citation',url:'https://example.org/replacement'}]}]}
   ]})
 })
 const data=await (await request(undefined,undefined,1,'citations')).json()
 assert.equal(data.partial,false)
 assert.equal(data.stops[1].name,'Replacement')
 assert.equal(calls,1)
})
test('only the server chooses the model and counts extra searches',async t=>{
 process.env.OPENAI_API_KEY='test-only'
 delete process.env.OPENAI_ENABLE_ASTRA
 const calls=[]
 t.mock.method(globalThis,'fetch',async(url,init)=>{
   calls.push(JSON.parse(init.body))
   return Response.json({status:'completed',output:[
     ...Array.from({length:4},()=>({type:'web_search_call',status:'completed',action:{sources:fixture(2).stops.map(s=>({url:s.source}))}})),
     {type:'message',content:[{type:'output_text',text:JSON.stringify(fixture(2))}]}
   ]})
 })
 const send=()=>request(undefined,'gpt-6.3-astra',2)
 assert.equal((await send()).status,200)
 assert.equal(calls[0].model,'gpt-6-luna')
 process.env.OPENAI_PLANNER_MODEL='gpt-5.4-nano'
 assert.equal((await send()).status,200)
 assert.equal(calls[1].model,'gpt-5.4-nano')
 assert.equal(calls[1].max_tool_calls,2)
 process.env.OPENAI_PLANNER_MODEL='gpt-6.3-astra'
 assert.equal((await send()).status,503)
 process.env.OPENAI_ENABLE_ASTRA='true'
 assert.equal((await send()).status,200)
 assert.equal(calls[2].model,'gpt-6.3-astra')
 delete process.env.OPENAI_ENABLE_ASTRA
 delete process.env.OPENAI_PLANNER_MODEL
 for(let i=0;i<4;i++)await send()
 assert.equal((await send()).status,429)
 assert.ok(calls.length<=5)
})
