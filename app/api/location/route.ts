import {calendar} from '../../../lib/calendar'
import {validLocation,validZone} from '../../../lib/planner'
export async function GET(req:Request){
 const params=new URL(req.url).searchParams
 if(params.has('country')){
   try{
     const year=new Date().getUTCFullYear()
     const country=params.get('country')!, region=params.get('region')||''
     const days=await calendar(country,region,year)
     if(!days.length)throw Error()
     return Response.json({available:true})
   }catch{return Response.json({available:false},{status:422})}
 }
 const geo=(key:string)=>req.headers.get('x-vercel-ip-'+key)||''
 let town=''
 try{town=decodeURIComponent(geo('city'))}catch{}
 const country=geo('country'),region=geo('country-region'),zone=geo('timezone')
 return Response.json({town:validLocation(town)?town:'',country:/^[A-Z]{2}$/.test(country)?country:'',
  region:/^[A-Z0-9]{1,4}$/.test(region)?region:'',zone:validZone(zone)?zone:''},
  {headers:{'Cache-Control':'private, no-store'}})
}
