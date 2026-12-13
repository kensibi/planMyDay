import {analyse} from '../scripts/astra-video.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'

test('video upload requires authorisation and is cleaned up even after revocation',async t=>{
 const calls=[],saved=[]
 t.mock.method(globalThis,'fetch',async(url,init)=>{
   calls.push(init.method)
   if(init.method==='DELETE')return Response.json({deleted:true})
   if(url.endsWith('/files'))return Response.json({id:'file-test'})
   const req=JSON.parse(init.body)
   assert.deepEqual(req.tools,[{type:'video_read',execution:'server'}])
   assert.equal(req.input[0].content[0].file_id,'file-test')
   return Response.json({status:'completed',output:[{type:'video_read_call',status:'completed'},
     {type:'message',content:[{type:'output_text',text:JSON.stringify({observations:[{seconds:1,detail:'Entrance'}]})}]}]})
 })
 const run=check=>analyse(Buffer.from('test'),check,(...args)=>saved.push(args),'test')
 await assert.rejects(run(()=>''),/licence/)
 assert.equal(calls.length,0)
 let checks=0
 await assert.rejects(run(()=>++checks===1?'approved':''),/changed/)
 assert.deepEqual(calls,['POST','DELETE'])
 await run(()=>'approved')
 assert.equal(calls.at(-1),'DELETE')
 assert.equal(saved.length,1)
 assert.equal(saved[0][2][0].seconds,1)
})
