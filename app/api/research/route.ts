import {after} from 'next/server'
import {applicationKey,job,newTicket,notify,openResult,pushEndpoint,seal} from '../../../lib/research'
import {plan} from '../../../lib/search'
import {validTrip,metadata,localDay,validZone} from '../../../lib/planner'
export const maxDuration=240
function json(value:unknown,status=200){return Response.json(value,{status,headers:{'Cache-Control':'no-store'}})}
export function GET(){return json({key:process.env.PLANNER_PUSH_KEY?applicationKey():null})}
export async function POST(request:Request){
 const origin=request.headers.get('origin')
 if(origin&&origin!==new URL(request.url).origin&&origin!=='https://'+request.headers.get('host'))return json({error:'Invalid origin'},403)
 if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'Expected JSON'},415)
 const raw=await request.text()
 if(raw.length>8000)return json({error:'Request too large'},413)
 let body
 try{body=JSON.parse(raw)}catch{return json({error:'Invalid request'},400)}
 try{
   if(body?.ticket!==undefined){
     if(typeof body.ticket!=='string'||!/^[a-f0-9]{64}$/.test(body.ticket))return json({error:'Invalid ticket'},400)
     if(body.cancel){await job(body.ticket,'remove');return json({status:'gone'})}
     const result=await job(body.ticket,'read')
     if(['pending','timeout','gone'].includes(result))return json({status:result})
     return json({status:'ready',...openResult(body.ticket,result)})
   }
   if(!validTrip(body?.trip)||body.swap)return json({error:'Check your trip details.'},400)
   const zone=metadata(body.trip.city)?.[0]??(validZone(body.zone)?body.zone:'UTC')
   if(body.trip.date<=localDay(body.trip.city,new Date(),zone))return json({error:'Choose tomorrow or later for video research.'},400)
   const endpoint=pushEndpoint(body.endpoint)
   const ticket=newTicket()
   const input=new Request(request.url,{method:'POST',headers:{'content-type':'application/json','x-vercel-forwarded-for':request.headers.get('x-vercel-forwarded-for')??'local'},
     body:JSON.stringify({trip:body.trip,area:body.area,locked:body.locked,zone})})
   await job(ticket,'start')
   after(async()=>{
     try{
       if(await job(ticket,'read')!=='pending')return
       const response=await plan(input,true)
       const data=await response.json()
       if(await job(ticket,'finish',seal(ticket,{data}))==='ready'&&endpoint)await notify(endpoint)
     }catch{console.warn('Background planning or notification failed')}
   })
   return json({ticket,status:'pending',push:!!endpoint},202)
 }catch{return json({error:'Background planning is unavailable. Please try again later.'},503)}
}
