import {NextRequest,NextResponse} from 'next/server'
import {createHash,randomBytes} from 'node:crypto'
import {infer} from '../../../lib/interests'

const providers={
 Instagram:{auth:'https://www.instagram.com/oauth/authorize',token:'https://api.instagram.com/oauth/access_token',scope:'instagram_business_basic'},
 Facebook:{auth:'https://www.facebook.com/v25.0/dialog/oauth',token:'https://graph.facebook.com/v25.0/oauth/access_token',scope:'user_posts'},
 X:{auth:'https://x.com/i/oauth2/authorize',token:'https://api.x.com/2/oauth2/token',scope:'tweet.read users.read'}
}
type Source=keyof typeof providers
function config(source:Source){
 if(!Object.hasOwn(providers,source))return
 const id=process.env[source.toUpperCase()+'_CLIENT_ID']
 const secret=process.env[source.toUpperCase()+'_CLIENT_SECRET']
 if(id&&secret)return {...providers[source],id,secret}
}
const cookie='__Host-pmd-social'
const nonce=()=>randomBytes(32).toString('base64url')
export async function POST(request:NextRequest){
 const origin=request.nextUrl.origin
 if(request.headers.get('origin')!==origin||!request.headers.get('content-type')?.startsWith('application/json'))return new Response(null,{status:403})
 const body=await request.json().catch(()=>null)
 if(body?.availability===true)return NextResponse.json({sources:(Object.keys(providers) as Source[]).filter(s=>!!config(s))},{headers:{'Cache-Control':'no-store'}})
 const source:Source=body?.source
 const app=config(source)
 if(body?.consent!==true)return NextResponse.json({available:false})
 if(!app)return NextResponse.json({available:false,reason:'not_configured'})
 const state=nonce(),verifier=nonce()
 const params=new URLSearchParams({client_id:app.id,response_type:'code',scope:app.scope,redirect_uri:origin+'/api/social',state})
 if(source==='X'){
   params.set('code_challenge_method','S256')
   params.set('code_challenge',createHash('sha256').update(verifier).digest('base64url'))
 }
 const response=NextResponse.json({url:app.auth+'?'+params})
 response.cookies.set(cookie,[source,state,verifier].join('.'),{secure:true,httpOnly:true,sameSite:'lax',maxAge:300,path:'/'})
 return response
}
async function fetchJson(url:string,options:RequestInit){
 const response=await fetch(url,{...options,signal:AbortSignal.timeout(9000),cache:'no-store',redirect:'error'})
 if(!response.ok)throw Error('Provider unavailable')
 return response.json()
}
async function analyze(captions:string[]){
 const bounded=captions.map(c=>c.replace(/https?:\/\/\S+/g,'').slice(0,500)).filter(Boolean).slice(0,20)
 const interests=infer(bounded)
 return {interests,summary:interests.length?`Your recent posts suggest you enjoy ${interests.join(', ').toLowerCase()}.`:''}
}
async function read(source:Source,code:string,verifier:string,origin:string){
 const app=config(source)
 if(!app)throw Error()
 const body=source==='Instagram'?new FormData():new URLSearchParams()
 const fields={grant_type:'authorization_code',code,redirect_uri:origin+'/api/social',client_id:app.id}
 for(const [k,v] of Object.entries(fields))body.set(k,v)
 const headers=new Headers()
 if(source==='X'){
   body.set('code_verifier',verifier)
   headers.set('Authorization','Basic '+Buffer.from(app.id+':'+app.secret).toString('base64'))
 }else body.set('client_secret',app.secret)
 const tokenUrl=source==='Facebook'?app.token+'?'+body.toString():app.token
 const grant=await fetchJson(tokenUrl,{method:source==='Facebook'?'GET':'POST',...(source==='Facebook'?{}:{body}),headers})
 if(!grant.access_token)throw Error()
 const auth={headers:{Authorization:'Bearer '+grant.access_token}}
 let path
 if(source==='X'){
   const me=await fetchJson('https://api.x.com/2/users/me',auth)
   if(!/^\d+$/.test(me.data?.id))throw Error()
   path='https://api.x.com/2/users/'+me.data.id+'/tweets?max_results=20&exclude=retweets,replies'
 }else path=source==='Facebook'?'https://graph.facebook.com/v25.0/me/posts?fields=message&limit=20':'https://graph.instagram.com/v25.0/me/media?fields=caption&limit=20'
 const posts=await fetchJson(path,auth)
 const captions=(posts.data??[]).slice(0,20).map((p:Record<string,string>)=>p.caption??p.message??p.text??'')
 return analyze(captions)
}
export async function GET(request:NextRequest){
 const [source,state,verifier]=(request.cookies.get(cookie)?.value??'').split('.')
 const params=request.nextUrl.searchParams
 const code=params.get('code')
 let ideas:{interests:string[];summary:string}|null=null
 if(code&&state&&verifier&&params.get('state')===state&&Object.hasOwn(providers,source)){
   try{ideas=await read(source as Source,code,verifier,request.nextUrl.origin)}catch{}
 }
 // Only allowlisted interests leave this callback. Never put posts or tokens in the redirect.
 const tag=nonce()
 const message=JSON.stringify({type:'planner-interests',ideas})
 const response=new NextResponse(`<!doctype html><title>Plan My Day</title><p>Return to your planner.</p><script nonce="${tag}">window.opener?.postMessage(${message},location.origin);window.close()</script>`,
 {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; script-src 'nonce-"+tag+"'"}})
 response.cookies.set(cookie,'',{httpOnly:true,secure:true,path:'/',maxAge:0})
 return response
}
