import {test} from 'node:test'
import assert from 'node:assert/strict'
import {infer,extractPosts} from '../lib/interests.ts'
import {researchVideo,videoId} from '../lib/video.ts'
import {newTicket,seal,openResult,pushEndpoint} from '../lib/research.ts'
test('social imports read own captions only and never evaluate archive code',()=>{
 assert.deepEqual(infer(extractPosts('window.YTD.tweets.part0 = [{"tweet":{"full_text":"running and hiking"}},{"tweet":{"full_text":"RT @x: cycling"}}]','X')),['Running','Hiking'])
 assert.deepEqual(infer(extractPosts('[{"title":"Morning hike","other":"football"}]','Instagram')),['Hiking'])
 assert.deepEqual(infer(extractPosts('[{"data":[{"post":"I love cycling"}]}]','Facebook')),['Cycling'])
 assert.throws(()=>extractPosts('alert(42)','X'))
})
test('job results require the original ticket and push cannot target arbitrary URLs',()=>{
 const ticket=newTicket()
 const encrypted=seal(ticket,{plan:'private'})
 assert.ok(!encrypted.includes('private'))
 assert.deepEqual(openResult(ticket,encrypted),{plan:'private'})
 assert.throws(()=>openResult(newTicket(),encrypted))
 assert.ok(!pushEndpoint('https://fcm.googleapis.com.other.test/'))
 assert.ok(!pushEndpoint('http://127.0.0.1/'))
 assert.ok(pushEndpoint('https://web.push.apple.com/abc'))
})
test('advance research sends only a sourced public URL to the video reader',async t=>{
 assert.equal(videoId('https://malicious.test/watch?v=abcdefghijk'),undefined)
 process.env.GEMINI_API_KEY='test'
 const calls=[]
 t.mock.method(globalThis,'fetch',async(url,init)=>{
   calls.push({url,body:JSON.parse(init.body)})
   return calls.length===1?Response.json({output:[{type:'web_search_call',status:'completed',action:{sources:[{url:'https://www.youtube.com/watch?v=abcdefghijk'}]}}]}):Response.json({output_text:'River walk at the park'})
 })
 const result=await researchVideo('York',['Running'],'test')
 assert.equal(result.state,'reviewed')
 assert.equal(result.id,'abcdefghijk')
 assert.equal(calls[1].body.input[1].uri,'https://www.youtube.com/watch?v=abcdefghijk')
 assert.equal(calls[1].body.store,false)
 assert.equal(calls[1].url,'https://generativelanguage.googleapis.com/v1beta/interactions')
})
test('today excludes YouTube even if a provider returns a video citation',async t=>{
 const {build}=await import('esbuild')
 const {outputFiles:[bundle]}=await build({entryPoints:['lib/search.ts'],bundle:true,platform:'node',format:'esm',write:false})
 const {plan}=await import('data:text/javascript;base64,'+Buffer.from(bundle.contents).toString('base64'))
 const {fixture}=await import('./fixtures.mjs')
 const {localDay}=await import('../lib/planner.ts')
 const trip={city:'London',date:localDay('London'),group:'Couple',days:1,interests:['Running'],companions:[['Hiking']],budget:''}
 process.env.OPENAI_API_KEY='test'
 process.env.GEMINI_API_KEY='test'
 const data=fixture()
 data.stops[1].source='https://www.youtube.com/watch?v=abcdefghijk'
 const bodies=[]
 t.mock.method(globalThis,'fetch',async(_,init)=>{
   bodies.push(JSON.parse(init.body))
   return Response.json({status:'completed',output:[{type:'web_search_call',status:'completed',action:{sources:data.stops.map(s=>({url:s.source}))}},{type:'message',content:[{type:'output_text',text:JSON.stringify(data)}]}]})
 })
 const request=locked=>new Request('https://app.test/api/research',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({trip,locked})})
 const answer=await (await plan(request([]),true)).json()
 assert.equal(bodies.length,1)
 assert.ok(bodies[0].tools[0].filters.blocked_domains.includes('youtube.com'))
 assert.deepEqual(JSON.parse(bodies[0].input).trip.companions,[['Hiking']])
 assert.equal(answer.stops.length,2)
 assert.equal(answer.video,undefined)
 assert.equal((await plan(request([{index:1,name:'Pinned museum'}]))).status,422)
})
