import {createCipheriv,createDecipheriv,createHash,createPrivateKey,sign,randomBytes} from 'node:crypto'

export function newTicket(){return randomBytes(32).toString('hex')}
export function seal(ticket:string,data:unknown){
 const iv=randomBytes(12)
 const cipher=createCipheriv('aes-256-gcm',Buffer.from(ticket,'hex'),iv)
 const body=Buffer.concat([cipher.update(JSON.stringify(data)),cipher.final()])
 return Buffer.concat([iv,cipher.getAuthTag(),body]).toString('base64')
}
export function openResult(ticket:string,data:string){
 const bytes=Buffer.from(data,'base64')
 const cipher=createDecipheriv('aes-256-gcm',Buffer.from(ticket,'hex'),bytes.subarray(0,12))
 cipher.setAuthTag(bytes.subarray(12,28))
 return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString())
}
export async function job(ticket:string,action:'start'|'finish'|'read'|'remove',payload?:string){
 const secret=process.env.PLANNER_JOB_SECRET
 if(!secret||!/^[a-f0-9]{64}$/.test(ticket))throw Error('Missing job configuration')
 const response=await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL+'/rest/v1/rpc/planner_research',{
  method:'POST',cache:'no-store',signal:AbortSignal.timeout(8000),
  headers:{apikey:process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,'Content-Type':'application/json'},
  body:JSON.stringify({secret,job:createHash('sha256').update(ticket).digest('hex'),action,payload})
 })
 if(!response.ok)throw Error('Job storage unavailable')
 return await response.json() as string
}
function pushKey(){return JSON.parse(Buffer.from(process.env.PLANNER_PUSH_KEY!,'base64url').toString())}
export function applicationKey(){
 const key=pushKey()
 return Buffer.concat([Buffer.from([4]),Buffer.from(key.x,'base64url'),Buffer.from(key.y,'base64url')]).toString('base64url')
}
export function pushEndpoint(value:unknown){
 if(typeof value!=='string'||value.length>2048||!URL.canParse(value))return
 const url=new URL(value)
 if(url.protocol!=='https:'||url.port||url.username||url.password||url.hash)return
 if(!['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com'].includes(url.hostname))return
 return url
}
export async function notify(endpoint:URL){
 const enc=(obj:unknown)=>Buffer.from(JSON.stringify(obj)).toString('base64url')
 const token=enc({typ:'JWT',alg:'ES256'})+'.'+enc({aud:endpoint.origin,exp:Math.floor(Date.now()/1000)+900,sub:'https://tryplanmyday.com/'})
 const signature=sign('sha256',Buffer.from(token),{key:createPrivateKey({key:pushKey(),format:'jwk'}),dsaEncoding:'ieee-p1363'}).toString('base64url')
 const reply=await fetch(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(7000),
   headers:{Authorization:'vapid t='+token+'.'+signature+', k='+applicationKey(),TTL:'900','Content-Length':'0'}})
 return reply.ok
}
