// Explicit, paid end-to-end check. Do not run during ordinary builds.
import {build} from 'esbuild'
const {outputFiles:[bundle]}=await build({entryPoints:['app/api/plan/route.ts'],bundle:true,platform:'node',format:'esm',write:false})
const {POST}=await import('data:text/javascript;base64,'+Buffer.from(bundle.contents).toString('base64'))
const trip={city:'London',date:new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/London'}).format(new Date()),days:1,group:'Couple',budget:'',interests:['Nature'],companions:[['Culture','Food']]}
const response=await POST(new Request('https://planner.test/api/plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({trip})}))
const data=await response.json()
console.log('Planner live check',response.status,data.stops?.length??0,'sourced stops',data.error??'')
if(response.status!==200||data.stops?.length!==3)process.exitCode=1
