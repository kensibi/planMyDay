'use client'
import {useEffect,useState} from 'react'
import {createClient,type SupabaseClient,type User} from '@supabase/supabase-js'
import {useHome,LocationFields} from './location'
import {emptyHome} from '../lib/calendar'
import {validZone,validLocation,validTrip,initial,type Trip,dayAfter,expires,type Plan} from '../lib/planner'

const url=process.env.NEXT_PUBLIC_SUPABASE_URL
const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

type Saved={id:string;city:string;starts_on:string;days:number;stop_ids:string[]}
const fields='id,city,starts_on,days,stop_ids'
let client:SupabaseClient|undefined
let callback:Promise<string>|undefined

function connect(){
 if(!url||!key)return
 client??=createClient(url,key,{auth:{flowType:'pkce',detectSessionInUrl:false}})
 const auth=client.auth
 const params=new URLSearchParams(location.search)
 const code=params.get('code')
 if(!callback&&(code||params.has('error')||location.hash.startsWith('#error='))){
   history.replaceState(null,'','/'+(sessionStorage.getItem('pmd.return')==='#email-settings'?'#email-settings':''))
   sessionStorage.removeItem('pmd.return')
   callback=code?auth.exchangeCodeForSession(code).then(({error})=>error?'Sign-in could not be verified. Start again in this tab and finish in the same browser.':'',()=> 'Unable to finish sign-in. Please retry.'):Promise.resolve(params.get('error')==='access_denied'?'Sign-in cancelled.':'The provider could not finish sign-in. Please try again.')
 }
 return client
}

export default function Account({plan,draft,apply}:{plan:Plan|null;draft?:Trip;apply:(patch:Partial<Trip>)=>void}){
 const [db,setDb]=useState<SupabaseClient>()
 const [user,setUser]=useState<User|null>(null)
 const [recovery,recover]=useState(false)
 const [failure,setFailure]=useState('')
 useEffect(()=>{
   const connection=connect()
   if(!connection)return
   setDb(connection)
   const {data}=connection.auth.onAuthStateChange((event,session)=>{
     setUser(session?.user??null)
     if(event==='PASSWORD_RECOVERY')recover(true)
     if(!session)recover(false)
   })
   callback?.then(message=>{if(message)setFailure(message)})
   return ()=>data.subscription.unsubscribe()
 },[])
 if(!db)return url&&key?<div className="account providers">
   <button disabled>Sign in</button>
 </div>:null
 return <div className="account">
 {failure&&<button className="plain" onClick={()=>setFailure('')}>{failure} Dismiss</button>}
 {user&&recovery&&<form onSubmit={async e=>{
   e.preventDefault()
   const password=String(new FormData(e.currentTarget).get('password'))
   const {error}=await db.auth.updateUser({password})
   if(error)setFailure('Could not update the password. Request a new recovery email and try again.')
   else{recover(false);setFailure('Password updated.')}
 }}>
 <label>New password<input required minLength={10} type="password" autoComplete="new-password" name="password"/></label>
 <button>Update password</button></form>}
 {user&&<Greeting key={"hello"+user.id} db={db} user={user}/>}
 {user&&<EmailSettings key={"home"+user.id} db={db} draft={draft}/>}
 {user?<details className="user-menu"><summary>My account</summary>
 {draft&&<Preferences key={user.id} db={db} draft={draft} apply={apply}/>}
 <Library key={user.id} db={db} user={user} plan={plan}/></details>:<details className="signin"><summary>Sign in</summary><small>Save trips and opt into weekly email reminders.</small><Login db={db}/></details>}
 </div>
}

function Login({db}:{db:SupabaseClient}){
 const [busy,setBusy]=useState(false)
 const [message,notify]=useState('')
 const [signup,register]=useState(false)
 const redirectTo=location.origin+'/'
 async function social(provider:'google'|'facebook'){
   if(busy)return
   setBusy(true);notify('')
   try{
     if(location.hash==='#email-settings')sessionStorage.setItem('pmd.return',location.hash)
     else sessionStorage.removeItem('pmd.return')
     const {error,data}=await db.auth.signInWithOAuth({provider,options:{redirectTo,skipBrowserRedirect:true}})
     if(error||!data.url)throw Error()
     location.assign(data.url)
   }catch{setBusy(false);notify('Could not start sign-in. Allow site storage and try again.')}
 }
 useEffect(()=>{
   const restore=()=>setBusy(false)
   window.addEventListener('pageshow',restore)
   return ()=>window.removeEventListener('pageshow',restore)
 },[])
 return <>
 <div className="providers">
 <button disabled={busy} onClick={()=>social('google')}>Continue with Google</button>
 <button disabled={busy} onClick={()=>social('facebook')}>Continue with Facebook</button>
 <details>
 <summary>Use email</summary>
 <form onSubmit={async event=>{
   event.preventDefault()
   const form=event.currentTarget
   const data=new FormData(form)
   const credentials={email:String(data.get('email')).trim(),password:String(data.get('password'))}
   setBusy(true);notify('')
   try{
     const result=signup?await db.auth.signUp({...credentials,options:{emailRedirectTo:redirectTo}}):await db.auth.signInWithPassword(credentials)
     if(result.error)throw result.error
     if(signup&&!result.data.session){
       notify('Check your email to confirm your account, then sign in here.')
       form.reset();register(false)
     }
   }catch{notify(signup?'Could not create an account. Check your details or try again later.':'Could not sign in. Check your email, password and account confirmation.')}
   finally{setBusy(false)}
 }}>
 <label>Email<input type="email" name="email" required autoComplete="email"/></label>
 <label>Password<input type="password" name="password" required minLength={signup?10:1} placeholder={signup?'At least 10 characters':''} autoComplete={signup?'new-password':'current-password'}/></label>
 {!signup&&<button type="button" disabled={busy} className="plain" onClick={async event=>{
   const input=event.currentTarget.form!.elements.namedItem('email') as HTMLInputElement
   if(!input.reportValidity())return
   setBusy(true)
   try{
     const {error}=await db.auth.resetPasswordForEmail(input.value.trim(),{redirectTo})
     if(error)throw error
     notify('If the account exists, open the recovery email in this browser.')
   }catch{notify('Could not request recovery. Please try again later.')}
   finally{setBusy(false)}
 }}>Forgot password?</button>}
 <button disabled={busy}>{signup?'Create account':'Sign in'}</button>
 <button type="button" disabled={busy} className="plain" onClick={()=>{register(!signup);notify('')}}>{signup?'Back to sign in':'Create an account'}</button>
 </form>
 </details>
 </div>
 <small>Optional for adult planners. Sign in to save itineraries. Guest trips stay on this device.</small>
 {message&&<small role="alert">{message}</small>}
 </>
}

function Library({db,user,plan}:{db:SupabaseClient;user:User;plan:Plan|null}){
 const [open,toggle]=useState(false)
 const [rows,display]=useState<Saved[]|null>(null)
 const [busy,working]=useState(false)
 const [message,notify]=useState('')
 async function run(action:()=>Promise<void>){
   working(true);notify('')
   try{await action()}
   catch{notify('Could not complete that action. Check your connection and try again.')}
   finally{working(false)}
 }
 async function load(){
   const {data,error}=await db.from('saved_trips').select(fields).eq('owner_id',user.id).order('created_at',{ascending:false})
   if(error)throw error
   display(data)
 }
 async function save(){
   if(!plan||expires(plan.trip)<=Date.now())return notify('This guest trip has expired.')
   const {trip,stops}=plan
   const {data,error}=await db.from('saved_trips').insert({
     owner_id:user.id,city:trip.city,starts_on:trip.date,days:trip.days,
     stop_ids:stops.map(s=>s.name)
   }).select(fields).single()
   if(error)throw error
   display([data,...(rows??[])]);notify('Saved a separate copy.')
 }
 async function change(id:string,patch?:Pick<Saved,'starts_on'|'stop_ids'>){
   const table=db.from('saved_trips')
   const query=patch?table.update(patch):table.delete()
   const {data,error}=await query.eq('id',id).eq('owner_id',user.id).select(fields).single()
   if(error)throw error
   display((rows??[]).flatMap(row=>row.id!==id?[row]:patch?[data]:[]))
   notify(patch?'Changes saved.':'Saved copy deleted.')
 }
 return <>
 <div className="providers">
 <button disabled={busy} aria-expanded={open} onClick={()=>{
   toggle(!open);notify('')
   if(!open){display(null);run(load)}
 }}>{open?'Close library':'Saved trips'}</button>
 <button disabled={busy} className="plain" onClick={()=>run(async()=>{
   const {error}=await db.auth.signOut({scope:'local'})
   if(error)throw error
 })}>Sign out</button>
 </div>
 {open&&<div className="library">
 <small>Signed in as {user.email??'an adult planner'}. Saved copies keep only the city, dates and stops. They stay in your library until deleted. Changes here leave your guest trip unchanged.</small>
 {rows&&plan&&<button disabled={busy} onClick={()=>run(save)}>Save a copy of this trip</button>}
 {busy&&<small>Working…</small>}
 {!busy&&!rows&&<button onClick={()=>run(load)}>Retry loading trips</button>}
 {rows?.length===0&&<small>No saved trips yet.</small>}
 {rows?.map(row=><Entry key={JSON.stringify(row)} row={row} busy={busy} change={patch=>run(()=>change(row.id,patch))}/>)}
 </div>}
 {message&&<small role="status">{message}</small>}
 </>
}

function Entry({row,busy,change}:{row:Saved;busy:boolean;change:(patch?:Pick<Saved,'starts_on'|'stop_ids'>)=>void}){
 const [date,setDate]=useState(row.starts_on)
 const [stops,setStops]=useState(row.stop_ids)
 const [confirm,ask]=useState(false)
 return <details>
 <summary>{row.city} · {row.starts_on} · {row.days===1?'1 day':'2 days'}</summary>
 <label>Start date<input type="date" required value={date} onChange={e=>setDate(e.target.value)}/></label>
 {stops.map((name,i)=><label key={i}>{date&&dayAfter(date,Math.floor(i/3))} · Stop {i%3+1}
 <input required maxLength={140} value={name} onChange={e=>setStops(stops.map((s,j)=>i===j?e.target.value:s))}/>
 </label>)}
 <button disabled={busy||!date||stops.some(n=>!n.trim())} onClick={()=>change({starts_on:date,stop_ids:stops})}>Save changes</button>
 <button disabled={busy} onClick={()=>confirm?change():ask(true)}>{confirm?'Confirm deletion':'Delete saved copy'}</button>
 {confirm&&<button disabled={busy} onClick={()=>ask(false)}>Cancel</button>}
 </details>
}

function Preferences({db,draft,apply}:{db:SupabaseClient;draft:Trip;apply:(patch:Partial<Trip>)=>void}){
 const [busy,setBusy]=useState(false)
 const [message,note]=useState('')
 const [includeTown,chooseTown]=useState(false)
 async function run(action:'load'|'save'|'delete'){
   setBusy(true);note('')
   try{

     if(action==='delete'){
       await db.rpc('my_preferences',{action}).throwOnError()
       window.dispatchEvent(new Event('pmd-stop'));note('Defaults deleted and holiday emails stopped. Your draft is still here.')
     }else if(action==='save'){
       const city=includeTown?draft.city.trim():''
       if(!validTrip({...draft,city:city||'Current area',date:'2099-01-01'}))return note('Check the town and enter a whole-number budget.')
       await db.rpc('my_preferences',{action,prefs:{home_town:city||null,usual_group:draft.group,
         budget:draft.budget===''?null:Number(draft.budget),interests:draft.interests,travel:draft.travel??null}}).throwOnError()
       window.dispatchEvent(new Event('pmd-saved'));note('Preferences saved to your account.')
     }else{
       const {data}=await db.rpc('my_preferences',{action}).throwOnError()
       if(!data)return note('No preferences saved yet.')
       const patch={city:data.home_town??'',group:data.usual_group,budget:String(data.budget??''),interests:data.interests,travel:data.travel??undefined}
       if(!validTrip({...initial,...patch,city:patch.city||'Current area',date:'2099-01-01'}))throw Error()
       apply({...patch,...(patch.group!==draft.group?{companions:[]}:{}),zone:undefined,currency:undefined})
       note('Preferences loaded. Review the travel choices and budget before planning.')
     }
   }catch{note('Could not update preferences. Please try again.')}
   finally{setBusy(false)}
 }
 return <details><summary>My travel preferences</summary>
 <small>Save your group type, budget amount, chosen interests and travel settings to Supabase. Saving replaces your previous defaults. Social suggestions and ages stay here.</small>
 <small>{[draft.group,draft.budget||'No budget cap',...draft.interests,...(draft.travel??['Automatic travel suggestions'])].join(' · ')}</small>
 {draft.city.trim()&&<label className="check"><input type="checkbox" style={{width:'auto'}} checked={includeTown} onChange={e=>chooseTown(e.target.checked)}/>Include {draft.city} as my home town</label>}
 <div className="quick">{(['save','load','delete'] as const).map(action=><button type="button" key={action} disabled={busy} onClick={()=>run(action)}>{{save:'Save defaults',load:'Load defaults',delete:'Delete defaults'}[action]}</button>)}</div>
 <small aria-live="polite">{message}</small></details>
}

function HolidaySettings({db,draft}:{db:SupabaseClient;draft?:Trip}){
 const {home,setHome}=useHome()
 const [enabled,enable]=useState(false)
 const [saved,remember]=useState(false)
 const [busy,wait]=useState(true)
 const [message,note]=useState('')
 useEffect(()=>{
   let active=true
   const stop=()=>enable(false)
   window.addEventListener('pmd-stop',stop)
   db.rpc('home_settings',{action:'load'}).then(({data,error})=>{
     if(!active)return
     if(error){note('Could not load your location. Refresh to retry.');return}
     if(data){
       const {town,country,region,zone}=data
       setHome({town,country,region,zone});enable(data.email_enabled);remember(true)
     }
     wait(false)
   })
   return ()=>{active=false;window.removeEventListener('pmd-stop',stop);setHome(emptyHome)}
 },[db])
 async function update(action:'save'|'stop'|'delete',subscribe=false){
   wait(true);note('')
   try{
     if(action==='save'){
       if(!validLocation(home.town)||home.town.length>88||!validZone(home.zone)||!/^[A-Z]{2}$/.test(home.country)||!/^[A-Z0-9]{0,4}$/.test(home.region))
         return note('Check your town, country, region and time zone.')
       if(subscribe){
         const params=new URLSearchParams({country:home.country,region:home.region})
         const response=await fetch('/api/location?'+params)
         if(!response.ok)return note('Holiday calendar unavailable. Check the region or try again later.')
       }
     }
     const preferences=subscribe&&draft?{usual_group:draft.group,interests:draft.interests,budget:draft.budget===''?null:Number(draft.budget),travel:draft.travel??null,home_town:null}:null
     const {data}=await db.rpc('home_settings',{action,settings:{...home,enabled:subscribe,preferences}}).throwOnError()
     if(subscribe)window.dispatchEvent(new Event('pmd-saved'))
     enable(!!data?.email_enabled);remember(!!data)
     if(!data)setHome(emptyHome)
     note(action==='delete'?'Location deleted and holiday emails stopped.':action==='stop'?'Holiday emails stopped.':subscribe?'Saved. I’ll plan a week ahead of public holidays.':'Location saved.')
   }catch{note('Could not update your settings. Try again.')}
   finally{wait(false)}
 }
 return <details className="holiday"><summary>Location &amp; holiday emails · {enabled?'On':'Off'}</summary>
 <LocationFields/>
 <small>Save this location to your account. With emails on, I’ll research a day out seven days before each public holiday and email you a sourced itinerary via Resend when available.</small>
 {draft&&<small>Enabling or updating replaces travel defaults with {draft.group}, {draft.budget?draft.budget+' total':'no budget cap'}, {draft.interests.join(', ')||'open interests'} and {draft.travel?.join(', ')||'flexible travel'}. Social tags and ages stay on this device.</small>}
 <div className="quick">
 {!enabled&&<button disabled={busy} onClick={()=>update('save')}>Save location only</button>}
 {draft&&<button disabled={busy} onClick={()=>update('save',true)}>{enabled?'Update holiday plans':'Save & enable holiday emails'}</button>}
 {enabled&&<button disabled={busy} onClick={()=>update('stop')}>Stop emails</button>}
 {saved&&<button disabled={busy} onClick={()=>update('delete')}>Delete location</button>}
 </div><small aria-live="polite">{message}</small></details>
}

const dayIdeas:Record<string,string>={
 Nature:'a garden walk',Culture:'a gallery visit',Play:'a playful afternoon',Food:'a local food market',
 Events:'a local event',Sports:'a game in the park',Shopping:'a browse through independent shops',
 Wellness:'a quiet afternoon',Running:'a scenic run',Hiking:'a new trail',Cycling:'a scenic bike ride',
 Beaches:'a day by the water',Music:'some live music'
}
function Greeting({db,user}:{db:SupabaseClient;user:User}){
 const [ideas,show]=useState<string[]>([])
 useEffect(()=>{
   let version=0
   const refresh=async()=>{
     const request=++version
     const {data}=await db.rpc('my_preferences',{action:'load'})
     if(request!==version)return
     const interests:string[]=data?.interests??[]
     show(interests.filter(t=>Object.hasOwn(dayIdeas,t)).slice(0,2).map(t=>dayIdeas[t]))
   }
   void refresh()
   window.addEventListener('pmd-saved',refresh)
   window.addEventListener('pmd-stop',refresh)
   return ()=>{version++;window.removeEventListener('pmd-saved',refresh);window.removeEventListener('pmd-stop',refresh)}
 },[db])
 const info=user.user_metadata
 const first=String(info?.given_name||info?.full_name||info?.name||'').trim().split(/\s/)[0]
 const name=/^[\p{L}\p{M}’'-]{1,32}$/u.test(first)?', '+first:''
 const returning=Date.parse(user.last_sign_in_at||'')-Date.parse(user.created_at)>60000
 return <div className="greeting" aria-live="polite"><strong>{returning?'Welcome back':'Welcome'}{name}.</strong>{' '}
 {ideas.length?'How about '+ideas.join(' followed by ')+'?':'What would you love to do next?'}</div>
}


function EmailSettings({db,draft}:{db:SupabaseClient;draft?:Trip}){
 const [zone,setZone]=useState<string|null>(null)
 const [busy,wait]=useState(true)
 const [message,note]=useState('')
 const [ready,mark]=useState(false)
 const [open,expand]=useState(false)
 const local=Intl.DateTimeFormat().resolvedOptions().timeZone
 async function update(action:'enable'|'disable'|'load'){
   wait(true);note('')
   try{
     const {data}=await db.rpc('weekly_reminder',{action,tz:local}).throwOnError()
     setZone(data);mark(true)
     if(action!=='load')note(data?'Weekly reminders enabled.':'Weekly reminders stopped.')
   }catch{note('Could not update reminder settings. Please try again.')}
   finally{wait(false)}
 }
 useEffect(()=>{
   const reveal=()=>{if(location.hash==='#email-settings')expand(true)}
   reveal()
   window.addEventListener('hashchange',reveal)
   void update('load')
   return ()=>window.removeEventListener('hashchange',reveal)
 },[])
 return <details className="email-menu" id="email-settings" open={open} onToggle={e=>expand(e.currentTarget.open)}>
 <summary>Email settings</summary>
 <label className="check"><input type="checkbox" checked={!!zone} disabled={!ready||busy}
 onChange={e=>update(e.target.checked?'enable':'disable')}/>Weekly reminders</label>
 <small>Each Thursday from 9 am ({zone||local}), I’ll email you a reminder to plan the weekend. Turn this off any time.</small>
 <small aria-live="polite">{message}</small>
 {!ready&&!busy&&<button onClick={()=>update('load')}>Retry</button>}
 <HolidaySettings db={db} draft={draft}/>
 </details>
}
