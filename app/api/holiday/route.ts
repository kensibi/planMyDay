import {after} from 'next/server'
import {calendar} from '../../../lib/calendar'
import {plan} from '../../../lib/search'
import type {Stop} from '../../../lib/planner'
export const maxDuration=240
async function job(ticket:string,action:string,body?:string){
 const r=await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL+'/rest/v1/rpc/holiday_work',{
  method:'POST',headers:{apikey:process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,'Content-Type':'application/json'},
  body:JSON.stringify({ticket,action,body}),signal:AbortSignal.timeout(8000),cache:'no-store'})
 if(!r.ok)throw Error()
 return r.json()
}
export async function POST(request:Request){
 const ticket=(await request.json().catch(()=>null))?.ticket
 if(typeof ticket!=='string'||!/^\w{8}-[a-f0-9-]{27}$/.test(ticket))return new Response(null,{status:400})
 const work=await job(ticket,'claim')
 if(!work)return new Response(null,{status:403})
 after(async()=>{
   try{
     const {date,city,country,region,zone,group,interests,budget,travel}=work
     const holiday=(await calendar(country,region,Number(date.slice(0,4)))).find(h=>h.date===date)
     if(!holiday){await job(ticket,'finish');return}
     const trip={city:[city,region,country].filter(Boolean).join(', '),group,interests,budget,date,days:1,
       travel:travel??undefined,wish:'Plan around '+holiday.title+'. Check holiday hours and transit.'}
     const input=new Request(request.url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({zone,trip})})
     const result=await plan(input,true)
     if(!result.ok)return
     const data=await result.json()
     if(data.partial||data.stops.length!==3)return
     const stops=data.stops.map((s:Stop,i:number)=>[String(i+1)+'. '+s.name,s.address,s.note,s.hours,s.source].filter(Boolean).join('\n'))
     await job(ticket,'finish',[holiday.title+' · '+date+' · '+city,...stops,'Check opening hours, prices and travel before leaving. No bookings have been made.'].join('\n\n'))
   }catch{console.warn('Holiday research incomplete')}
 })
 return new Response(null,{status:202})
}
