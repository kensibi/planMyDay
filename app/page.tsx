'use client'
import {LocationProvider} from './location'
import Account from './account'
import {Guide,Interests} from './guide'
import {Onboarding} from './onboarding'
import {pendingKey,research,subscribe,type Pending} from '../lib/client-research'
import {useEffect,useState,useRef} from 'react'
import {ArrowRight,ArrowLeft,MapPin,Compass,CalendarDays,SlidersHorizontal,RefreshCw,ExternalLink,LocateFixed,UserRound,Heart,UsersRound,Baby,Sun,ChevronDown,Pin,Bell,Map as RouteMap,Clock3,CheckCircle2} from 'lucide-react'
import {suggestedTravel,travelOptions,cities,groups,tags,initial,localDay,dayAfter,validTrip,validStops,bands,expires,type Plan,type Trip,metadata,validLocation,validZone,validStop,roughArea} from '../lib/planner'
import {infer} from '../lib/interests'

const groupIcons={Solo:UserRound,Couple:Heart,Friends:UsersRound,Family:Baby}
const key='pmd.guest.v1'
const onboardingKey='pmd.onboarding.v1'

function toggle(items:string[],item:string){
 return items.includes(item)?items.filter(x=>x!==item):[...items,item]
}
function readable(date:string){
 return new Date(date).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'short',timeZone:'UTC'})
}
function profileMatches(item:{name:string;note:string},profile:string[]){
 return infer([item.name+' '+item.note]).filter(tag=>profile.includes(tag))
}
function Journey({title,detail}:{title:string;detail:string}){
 return <div className="journey" aria-live="polite">
 <div className="dial" aria-hidden="true"><Compass size={46} strokeWidth={1.4}/></div>
 <h2>{title}</h2><p>{detail}</p><div className="track" aria-hidden="true"/>
 </div>
}
function Loading({cancel,title,detail}:{cancel:()=>void;title:string;detail:string}){
 const modal=useRef<HTMLDialogElement>(null)
 useEffect(()=>{const d=modal.current!;d.showModal();return ()=>d.close()},[])
 return <dialog ref={modal} onCancel={cancel} aria-label={title}>
 <Journey title={title} detail={detail}/><button className="plain" onClick={cancel}>Cancel</button>
 </dialog>
}
export default function Page(){return <LocationProvider><Planner/></LocationProvider>}
function Planner(){
 const [trip,set]=useState<Trip>(initial)
 const [onboardingDone,finishOnboarding]=useState(false)
 const [active,show]=useState<Plan|null>(null)
 const [editing,edit]=useState(false)
 const [approved,approve]=useState(false)
 const [error,report]=useState('')
 const [storage,warn]=useState(false)
 const {city,days,group,ages,interests}=trip
 const travel=trip.travel??suggestedTravel(trip)
 const symbol=trip.currency??metadata(city)?.[1]??'local currency'
 const [area,locate]=useState<number[]>()
 const [locating,finding]=useState(false)
 const gps=useRef(0)
 function forgetArea(){
   gps.current++;finding(false);locate(undefined)
 }
 const [queued,queue]=useState<Pending|null>(null)
 const [endpoint,subscribeTo]=useState('')
 const [progress,announce]=useState('')
 const [video,showVideo]=useState<{state:string;id?:string}>()
 const [playing,play]=useState(false)
 const [revise,refine]=useState(false)
 const [guideBusy,guideWait]=useState(false)
 const [chosen,pick]=useState('')
 const themes=['Local favourites','Secret gardens','Markets & street food','Art & architecture','Coastal escape','Historic towns']
 const focus=interests.find(i=>trip.companions?.some(c=>c.includes(i)))??interests[0]??trip.companions?.flat()[0]
 const selectedTheme=themes.find(t=>trip.wish===t||trip.wish?.startsWith(t+' · '))
 function chooseTheme(theme:string){
   const original=selectedTheme?trip.wish?.slice(selectedTheme.length+3):trip.wish
   const wish=[theme,original].filter(Boolean).join(' · ')
   if(wish.length>250)return report('Shorten your brief to add a theme.')
   update({wish})
 }
 const parties=[[...new Set([...interests,...trip.inspired??[]])],...trip.companions??[]]
 const shared=tags.filter(tag=>parties.filter(p=>p.includes(tag)).length>1)
 const selectedPins=active&&active.trip.city===city?(active.pins??[]).filter(i=>i<days*3):[]
 const locked=selectedPins.map(i=>({index:i,name:active!.stops[i].name}))
 function removeQueued(item:Pending){
   try{localStorage.removeItem(pendingKey)}catch{}
   queue(null)
   void research({ticket:item.ticket,cancel:true}).catch(()=>{})
 }
 function getArea(proposed?:Trip){
   if(!navigator.geolocation)return report('Location unavailable. Enter a town or neighbourhood.')
   const id=++gps.current
   cancel();finding(true);report('')
   navigator.geolocation.getCurrentPosition(({coords})=>{
     if(id!==gps.current)return
     const rough=roughArea(coords.latitude,coords.longitude)
     locate(rough)
     if(proposed)search(proposed,undefined,rough)
     set(current=>({...current,city:'',zone:undefined,currency:undefined}))
     finding(false)
   },()=>{
     if(id!==gps.current)return
     finding(false);report('Location unavailable. Enter a town or neighbourhood.')
   },{enableHighAccuracy:false,timeout:10000,maximumAge:0})
 }
 const pending=useRef<AbortController|null>(null)
 const [busy,working]=useState(false)
 function cancel(){
   pending.current?.abort();pending.current=null;working(false)
 }
 function receive(proposed:Trip,data:any,index?:number){
   if(!validStops(data.stops,proposed.days,data.partial)||typeof data.signature!=='string')throw Error()
   if(!validLocation(data.city)||!validZone(data.zone)||!Array.isArray(data.alternatives)||!data.alternatives.every(validStop))throw Error()
   forgetArea()
   showVideo(index===undefined?data.video:video);play(false)
   const pins=active?.pins?.filter(i=>active.stops[i]?.name===data.stops[i]?.name)??[]
   pick('')
   save({pins,partial:data.partial===true,trip:{...proposed,city:data.city,zone:data.zone,currency:data.currency},stops:data.stops,alternatives:data.alternatives,signature:data.signature})
   if(index===undefined)window.scrollTo(0,0)
 }
 async function search(proposed:Trip,index?:number,rough=area){
   cancel()
   const controller=new AbortController()
   pending.current=controller;working(true);report('')
   const {city,date,days,group,budget,interests}=proposed
   const swap=active&&index!==undefined?{index,names:active.stops.map(stop=>stop.name),signature:active.signature,preferred:chosen||undefined}:undefined
   try{
     const zone=proposed.zone??metadata(city)?.[0]??Intl.DateTimeFormat().resolvedOptions().timeZone
     const body={trip:{city:rough?'Current area':city.trim(),date,days,group,budget,
        travel:proposed.travel??suggestedTravel(proposed),interests:[...new Set(interests)],companions:proposed.companions,wish:proposed.wish},zone,area:rough,swap,locked:rough?[]:locked}
     if(!swap&&date>localDay(city,new Date(),zone)){
       const result=await research({...body,endpoint},controller.signal)
       if(controller.signal.aborted)return
       const item={trip:proposed,ticket:result.ticket,started:Date.now(),push:result.push}
       try{localStorage.setItem(pendingKey,JSON.stringify(item))}catch{warn(true)}
       forgetArea();subscribeTo('');queue(item);announce('');window.scrollTo(0,0);return
     }
     const res=await fetch('/api/plan',{method:'POST',headers:{'Content-Type':'application/json'},
       body:JSON.stringify(body),signal:controller.signal})
     const data=await res.json()
     if(controller.signal.aborted)return
     if(!res.ok)return report(data.error||'Please retry the search.')
     receive(proposed,data,index)
   }catch{if(!controller.signal.aborted)report('Could not reach the planner. Check your connection and retry.')}
   finally{if(pending.current===controller)cancel()}
 }
 const today=localDay(city,new Date(),trip.zone)
 const defaultDate=dayAfter(today,(6-new Date(today).getUTCDay()+7)%7)
 const advance=(trip.date||defaultDate)>today
 const update=(patch:Partial<Trip>)=>{
   cancel()
   if(patch.city!==undefined&&patch.city!==city){forgetArea();patch.zone=undefined;patch.currency=undefined}
   if(patch.group&&patch.group!==group){approve(patch.group==='Family'&&active?.trip.group==='Family');patch.ages=[]}
   set({...trip,...patch});report('')
 }
 useEffect(()=>{
   if(!queued)return
   let stopped=false,timer:ReturnType<typeof setTimeout>
   const item=queued
   async function check(){
     try{
       if(Date.now()-item.started>23*3600000)throw Error()
       const result=await research({ticket:item.ticket})
       if(stopped)return
       if(result.status==='pending'){timer=setTimeout(check,5000);return}
       if(result.status!=='ready'){removeQueued(item);report('Research expired. Please start another search.');return}
       if(result.data.error){report(result.data.error);removeQueued(item);return}
       receive(item.trip,result.data)
       removeQueued(item)
       announce('Your research is ready.')
     }catch{
       if(stopped)return
       if(Date.now()-item.started<310000){timer=setTimeout(check,8000);return}
       removeQueued(item);report('Research expired or was interrupted. Please start a new search.')
     }
   }
   timer=setTimeout(check,1500)
   return ()=>{stopped=true;clearTimeout(timer)}
 },[queued])

 useEffect(()=>{
   function restore(){
     let raw
     try{raw=localStorage.getItem(key)}catch{warn(true);return}
     if(!raw)return
     try{
       const plan:Plan=JSON.parse(raw)
       const t=plan.trip
       if(!validTrip(t)||!Array.isArray(t.ages)||!t.ages.every(a=>bands.includes(a))||
         (t.group==='Family')!==(t.ages.length>0)||expires(t)<=Date.now()||
         !validStops(plan.stops,t.days,plan.partial)||!Array.isArray(plan.alternatives)||!plan.alternatives.every(validStop)||typeof plan.signature!=='string'||(plan.pins!==undefined&&(!Array.isArray(plan.pins)||!plan.pins.every(i=>Number.isInteger(i)&&plan.stops[i]))))return clear()
       set(t);show(plan);approve(t.group==='Family')
     }catch{clear()}
   }
   restore()
   try{finishOnboarding(localStorage.getItem(onboardingKey)==='done'||!!localStorage.getItem(key))}catch{finishOnboarding(true)}
   try{
     const saved=localStorage.getItem(pendingKey)
     if(saved){
       const item=JSON.parse(saved)
       if(/^[a-f0-9]{64}$/.test(item.ticket)&&Date.now()-item.started<23*3600000&&item.trip&&validTrip({...item.trip,city:item.trip.city||'Current area'})&&Array.isArray(item.trip.ages)){
         set(item.trip);approve(item.trip.group==='Family');edit(true);queue(item)
       }else localStorage.removeItem(pendingKey)
     }
   }catch{warn(true)}
   function sync(event:StorageEvent){
     if(event.storageArea===localStorage&&event.key===pendingKey&&!event.newValue){queue(null);return}
     if(event.storageArea!==localStorage||(event.key!==key&&event.key!==null))return
     reset()
     restore()
   }
   window.addEventListener('storage',sync)
   return ()=>{gps.current++;pending.current?.abort();window.removeEventListener('storage',sync)}
 },[])
 useEffect(()=>{
   if(!active)return
   const deadline=expires(active.trip)
   const check=()=>{
     if(Date.now()>=deadline)clear()
   }
   const timer=setInterval(check,30000)
   document.addEventListener('visibilitychange',check)
   return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',check)}
 },[active])
 function save(plan:Plan){
   if(expires(plan.trip)<=Date.now())return clear()
   refine(false);set(plan.trip);show(plan);edit(false);report('')
   try{localStorage.setItem(key,JSON.stringify(plan));warn(false)}catch{warn(true)}
 }
 function reset(){
   cancel();forgetArea()
   announce('');showVideo(undefined);play(false);refine(false);pick('');subscribeTo('');guideWait(false)
   set(initial);approve(false);show(null);edit(false);report('')
 }
 function clear(){
   if(queued)removeQueued(queued)
   try{localStorage.removeItem(key)}catch{warn(true)}
   reset()
 }
 function startEditing(){
   cancel();edit(true);report('')
 }
 return <>
 <header><button className="brand" onClick={startEditing}><Compass size={31}/>Plan My Day</button></header>
 {onboardingDone&&<Account draft={!queued&&(!active||editing)&&!busy&&!guideBusy?trip:undefined} apply={patch=>{forgetArea();update(patch)}} plan={editing||active?.partial?null:active}/>}
 {progress&&<div className="progress" aria-live="polite"><CheckCircle2 size={18}/>{progress}<button className="plain" onClick={()=>announce('')}>Dismiss</button></div>}
 <main className={!onboardingDone?'welcome':queued?'waiting':active&&!editing?'itinerary':'studio'}>
 {!onboardingDone?<Onboarding trip={trip} today={today} update={update} forget={clear} working={guideWait} finish={()=>{try{localStorage.setItem(onboardingKey,'done')}catch{warn(true)}finishOnboarding(true)}}/>: <>
 {queued?<section className="research">
 <Journey title={'Planning for '+readable(queued.trip.date)} detail="I’m researching places, checking sources and looking for a local video guide."/>
 <small>{queued.push?'I’ll send a browser notification when your plan is ready.':'Your itinerary will appear here automatically.'}</small>
 <button onClick={()=>{removeQueued(queued);reset();if(active){set(active.trip);show(active);approve(active.trip.group==='Family')}}}>Cancel and delete request</button>
 {queued.trip.inspired?.length?<button onClick={clear}>Withdraw and delete guest trip</button>:null}
 </section>:!active||editing?<form onSubmit={event=>{
    event.preventDefault()
    const request=event.currentTarget.querySelector<HTMLTextAreaElement>('#request')
    if(request?.value.trim()){
      event.currentTarget.querySelector<HTMLButtonElement>('.prompt button')?.click()
      return
    }
    if(group==='Family'&&(!approved||!ages.length)){
      event.currentTarget.querySelectorAll<HTMLDetailsElement>('.edit-trip,.tweak:has(.company)').forEach(d=>d.open=true)
      return report('Confirm permission and choose at least one age band.')
    }
    if(locating||busy||guideBusy)return

    const proposed={...trip,date:trip.date||defaultDate}
    if(!area&&!city.trim())return getArea(proposed)
    if(!area&&!validLocation(city.trim()))return report('Enter a town or neighbourhood.')
    search(proposed)
 }}>
 <div className="eyebrow"><Sun size={18}/>{advance?'Planning ahead':'Your day out'}</div>
 <h1>{advance?'A little ':'Let’s go '}<em>{advance?'escape.':'exploring.'}</em></h1>
 <Guide trip={trip} today={today} apply={update} forget={clear} working={guideWait} revise={revise}/>
 <div className="proposal" aria-live="polite">
 <strong>{trip.wish|| (focus?focus+' and a local lunch':group==='Family'?'A family adventure with easy breaks':'A local favourite and a hidden gem')}</strong>
 <p>I’ll compare {city?'places around '+city:'places near you'} with destinations further afield{travel.length?' ('+travel.join(', ').toLowerCase()+')':''}, then put together {days===2?'two days of stops':'three stops'} with a meal{trip.budget?' within your target of '+trip.budget:''}.</p>
 {trip.inspired?.length?<small>I’ll flag matches for {trip.inspired.join(', ').toLowerCase()} on this device.</small>:null}
 <div className="quick"> <button type="button" onClick={()=>{const options=themes.filter(t=>t!==selectedTheme);chooseTheme(options[Math.floor(Math.random()*options.length)])}}><RefreshCw size={13}/>Surprise me</button></div>
 </div>
 {locked.length>0&&<div className="mode">I’ll keep {locked.map(p=>p.name).join(', ')} in this area. Unpin a stop on the itinerary to change it.</div>}

 <details className="edit-trip" open={group==="Family"&&(!approved||!ages.length)}>
 <summary><SlidersHorizontal size={17}/><span>{city||'My location'} · {(trip.date||defaultDate)!==today?readable(trip.date||defaultDate):'Today'} · {days===2?'2 days · ':''}{group}{trip.budget?' · '+(symbol==='local currency'?'':symbol)+trip.budget+' total':''}</span><span>Edit</span></summary>
 <details className="tweak"><summary><MapPin size={16}/>{city||"My location"}<ChevronDown size={16}/></summary>
 <label htmlFor="origin">Where are you starting?</label>
 <div className="origin">
 <span className="field"><MapPin/><input id="origin" value={city} list="places" maxLength={100} autoComplete="off" placeholder={area?'Approximate location selected':'My location · or enter a town'} onChange={e=>{forgetArea();update({city:e.target.value,zone:undefined,currency:undefined,date:''})}}/></span>
 <datalist id="places">{Object.keys(cities).map(c=><option key={c} value={c}/>)}</datalist>
 <button type="button" disabled={busy} onClick={area||locating?()=>{cancel();forgetArea()}:()=>getArea()}><LocateFixed size={16}/>{locating?'Cancel location request':area?'Clear location':'Use my location'}</button>
 </div>
 <small aria-live="polite">{locating?'Locating…':area?'Approximate location selected. ':''}Leave blank to use your location. Only a rough area is shared after permission.</small>
 </details>
 <div className="quick dates">{['Today','Tomorrow','This weekend'].map((label,i)=>{
   const offset=i<2?i:(6-new Date(today).getUTCDay()+7)%7||7
   return <button key={label} type="button" aria-pressed={(trip.date||defaultDate)===dayAfter(today,offset)} onClick={()=>update({date:dayAfter(today,offset),days:i===2?2:1})}>{label}</button>
 })}</div>
 <details className="tweak"><summary><CalendarDays size={16}/>{readable(trip.date||defaultDate)} · {days===1?"One day":"Two days"}<ChevronDown size={16}/></summary>
 <div className="pair">
 <label>Start date<span className="field"><CalendarDays/><input type="date" required min={today} value={trip.date||defaultDate} onChange={e=>update({date:e.target.value})}/></span></label>
 <fieldset><legend>How long?</legend><div className="row">{[1,2].map(n=><button type="button" key={n} aria-pressed={days===n} onClick={()=>update({days:n})}>{n===1?'One day':'Two days'}</button>)}</div></fieldset>
 </div>
 </details>
 <details className="tweak" open={group==="Family"&&(!approved||!ages.length)}><summary><UsersRound size={16}/>{group} · Change group<ChevronDown size={16}/></summary>
 <fieldset className="company"><legend>Who’s coming?</legend><div className="row">{groups.map(g=>{const Icon=groupIcons[g];return <button type="button" key={g} aria-pressed={group===g} onClick={()=>{if(g===group)return;approve(g==='Family'&&active?.trip.group==='Family');update({group:g,ages:[],companions:[]})}}><Icon size={18}/>{g}</button>})}</div></fieldset>
 {group==='Family'&&<>
 <label className="check"><input type="checkbox" checked={approved} onChange={e=>{if(!e.target.checked&&active?.trip.group==='Family')return clear()
   approve(e.target.checked);update({ages:[]})}}/>I’m a guardian or have each guardian’s permission to use age bands for this trip.</label>
 {approved&&active?.trip.group==='Family'&&<small>Unchecking permission deletes this guest trip and its age bands.</small>}
 {approved&&<fieldset><legend>Children’s age bands</legend><div className="row">{bands.map(a=><button type="button" key={a} aria-pressed={ages.includes(a)} onClick={()=>update({ages:toggle(ages,a)})}>{a}</button>)}</div></fieldset>}
 </>}
 {group!=='Solo'&&<details open={!!trip.companions?.length}><summary>What does everyone enjoy? <ChevronDown size={16}/></summary>
 <small>Use interests they’re happy to share. No names needed.</small>
 {(trip.companions??[]).map((values,i)=><fieldset key={i}><legend>Companion {i+1}</legend>
 <Interests values={values} change={v=>update({companions:trip.companions?.map((p,j)=>i===j?v:p)})}/>
 <button className="plain" type="button" onClick={()=>update({companions:trip.companions?.filter((_,j)=>i!==j)})}>Remove</button></fieldset>)}
 {(trip.companions?.length??0)<(group==='Couple'?1:5)&&<button type="button" onClick={()=>update({companions:[...trip.companions??[],[]]})}>Add companion</button>}
 </details>}
 </details>
 <details className="tweak"><summary><SlidersHorizontal size={17}/>Budget, interests & travel<ChevronDown size={16}/></summary>
 <label>Group budget ({symbol})<input type="number" min="0" placeholder="No cap" value={trip.budget} onChange={e=>update({budget:e.target.value})}/></label>
 <fieldset><legend>Interests</legend><div className="row">{tags.map(a=><button type="button" key={a} aria-pressed={interests.includes(a)} onClick={()=>update({interests:toggle(interests,a)})}>{a}</button>)}</div></fieldset>
 <fieldset><legend>How would you like to travel?</legend>
 <small>I’ll compare nearby places with destinations further afield. Change any suggestion. Gentle walks favour flatter paths with rest stops.</small>
 <div className="row">{travelOptions.map(m=><button key={m} type="button" aria-pressed={travel.includes(m)} onClick={()=>update({travel:travel.includes(m)?travel.filter(x=>x!==m):[...travel,m]})}>{m}</button>)}</div>
 <small>Only travel choices go to the planner, including suggestions based on your group. Age bands stay here. Flights are considered for two-day weekends only.</small>
 {trip.travel&&<button type="button" className="plain" onClick={()=>update({travel:undefined})}>Use group suggestions</button>}
 </fieldset>
 {parties.some(p=>p.length>0)&&<div className="match">
 <strong>What I’ll plan around</strong>
 {parties.map((p,i)=>p.length?<small key={i}>{i===0?'You':'Companion '+i} · {p.join(', ')}</small>:null)}
 {shared.length>0&&<strong>Shared interests · {shared.join(', ')}</strong>}
 </div>}
 </details>
 </details>
 {advance&&<div className="alert-opt">
 <button type="button" onClick={async()=>{if(endpoint){subscribeTo('');return}
 try{const url=await subscribe();if(url){subscribeTo(url);return}}catch{}
 report('Push is unavailable. You’ll still receive an in-app update.')}}><Bell size={16}/>{endpoint?'Disable alert for this trip':'Notify me on this device'}</button></div>}
 <button className="primary" disabled={busy||locating||guideBusy}>{advance?'Start research':'Plan my day'} <ArrowRight/></button>
 <small>OpenAI searches using your area and trip preferences. Age bands stay on this device.</small>
 {active&&<div className="row actions">
 <button type="button" className="plain" onClick={()=>{cancel();forgetArea();set(active.trip);approve(active.trip.group==='Family');edit(false);report('')}}>Cancel edits</button>
 <button type="button" className="plain" onClick={clear}>Delete guest trip</button>
 </div>}
 </form>:<section>
 <button className="plain" onClick={startEditing}><ArrowLeft size={16}/> Edit trip</button>
 <h1>{city}<em>.</em></h1>
 <div className="quick"><button type="button" onClick={()=>{startEditing();refine(true)}}><RefreshCw size={15}/>Revise with me</button>
 {trip.inspired?.length?<button onClick={clear}>Withdraw and delete guest trip</button>:null}</div>
 {video&&<div className="mode">{video.state==='reviewed'&&/^[\w-]{11}$/.test(video.id??'')?<><strong>YouTube guide reviewed</strong>
 <small>The guide informed the search. Each place has a separate web source. Playing loads YouTube.</small>
 {playing?<iframe title="Local YouTube guide" src={'https://www.youtube-nocookie.com/embed/'+video.id} referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/>:<button onClick={()=>play(true)}>Watch the guide</button>}</>:<small>Video research was unavailable. This itinerary uses web sources only.</small>}</div>}
  {chosen&&<div className="mode">Tap the swap icon on an unpinned stop to check {chosen} as its replacement. <button onClick={()=>pick('')}>Cancel</button></div>}
 {trip.inspired?.length?<div className="reflection">Your approved profile interests stay on this device. I’ll highlight matching ideas here: {trip.inspired.join(' and ').toLowerCase()}.</div>:null}
 {shared.length>0&&<div className="match">Shared interests · {shared.join(', ')}</div>}
 <p>{group} · {days===1?'One day':'Two days'} · Unscheduled</p>
 <small>Venues and events within reach. Listings may be incomplete and bookings are unconfirmed. Confirm opening hours, routes and restrictions before going. {trip.budget&&'Group budget '+symbol+trip.budget+' is unverified. '}Prices are per person and exclude travel.</small>
 {active.partial&&<div className="shortlist">
 <strong>We found {active.stops.length} of {days*3} stops with sources.</strong>
 <small>Explore these ideas now or search again for a full itinerary.</small>
 <button type="button" disabled={busy} onClick={()=>search(trip)}><RefreshCw size={16}/>Try again</button>
 </div>}
 {Array.from({length:active.partial?1:days},(_,day)=><article key={day}>
 <h2>{active.partial?'Trip ideas':readable(dayAfter(trip.date,day))}</h2>
 {(active.partial?active.stops:active.stops.slice(day*3,day*3+3)).map((item,k)=>
   <div className="stop" key={k}><div><strong>{item.name}</strong>
   {profileMatches(item,trip.inspired??[]).length>0&&<small className="profile-match">Good fit for you · {profileMatches(item,trip.inspired??[]).join(', ')}</small>}
   <small>{item.address}</small>
   <small>{item.note}</small>
   <small>{item.hours??'Hours unknown'} · {item.cost===null?'Price unknown':symbol+' '+item.cost}</small>
   <a href={item.source} target="_blank" rel="noreferrer">Source <ExternalLink size={12}/></a>{' · '}
   <a href={'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(item.name+', '+item.address)} target="_blank" rel="noreferrer">Directions <ExternalLink size={12}/></a></div>
   {!active.partial&&<div className="tools"><button type="button" disabled={busy} aria-pressed={!!active.pins?.includes(day*3+k)} aria-label={'Pin '+item.name} onClick={()=>{
     const pos=day*3+k,pins=active.pins??[]
     save({...active,pins:pins.includes(pos)?pins.filter(p=>p!==pos):[...pins,pos]})
   }}><Pin size={16}/></button><button type="button" disabled={busy||active.pins?.includes(day*3+k)} aria-label={'Swap '+item.name} onClick={()=>search(trip,day*3+k)}><RefreshCw size={16}/></button></div>}</div>
 )}
 {!active.partial&&<a className="route" target="_blank" rel="noreferrer" href={'https://www.google.com/maps/dir/?api=1&'+new URLSearchParams({origin:active.stops[day*3].address,waypoints:active.stops[day*3+1].address,destination:active.stops[day*3+2].address})}><RouteMap size={18}/> Open day route</a>}
 </article>)}
 {active.alternatives&&active.alternatives.length>0&&<details className="nearby">
 <summary>More options ({active.alternatives.length})</summary>
 {active.alternatives.map((item,i)=><div className="stop" key={i}><div>
 <strong>{item.name}</strong><small>{item.address}</small><small>{item.note}</small>
 <small>{item.hours??'Hours unknown'} · {item.cost===null?'Price unknown':symbol+' '+item.cost}</small>
 <a href={item.source} target="_blank" rel="noreferrer">Source</a> · <a href={'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(item.name+', '+item.address)} target="_blank" rel="noreferrer">Directions</a>
 {!active.partial&&<button disabled={busy} type="button" onClick={()=>{pick(item.name);window.scrollTo(0,0)}}>Use this instead</button>}
 </div></div>)}
 </details>}

 <small>Expires 24 hours after the last planned day ends locally.</small>
 <button className="plain" onClick={clear}>Delete guest trip</button>
 </section>}
 </>}
 <aside aria-hidden="true"/>
 {(busy||locating)&&<Loading cancel={locating?forgetArea:cancel} title={locating?'Finding your starting point':active&&!editing?'Updating your itinerary':'Putting your day together'} detail={locating?'Allow location access or cancel to enter a town.':advance?'Preparing your background research.':'I’m checking places and sources for your trip.'}/>}
 {error&&<div role="alert">{error} <button type="button" onClick={()=>report('')}>Dismiss</button></div>}
 {storage&&<div role="status">Browser storage unavailable. This plan may disappear on reload.</div>}
 </main>
 <footer><details><summary>Privacy &amp; storage</summary>
 <p>For adult planners. This browser keeps one guest trip, including any age bands you choose. Use Delete guest trip to remove it. A closed browser checks expiry when you return.</p>
 <p>Advance research uses a random browser ticket to retrieve an encrypted result until retrieval, cancellation or expiry. Optional push alerts carry no trip details. Changing trips or cancelling stops result delivery. External searches already sent cannot be recalled.</p>
 <p>Social imports are optional and are offered first during onboarding. Direct connections read up to 20 of your own recent post captions for a one-time interest check. The chosen platform supplies the captions and Vercel hosts the request; Plan My Day discards the captions after checking them. Captions and profile-derived interests are never sent to OpenAI or analytics and are not used to train models. Only the interests you approve stay in this browser and highlight matching recommendations locally. Trip details and preferences you enter directly are sent to OpenAI for plan generation. Withdraw permission and delete the guest trip to clear approved interests. Manage platform access in the provider's connected-app settings.</p>
 <p>Network location estimates your town, country, region and time zone. Save it to your account to reuse it. Optional holiday emails use saved preferences for research and Resend for delivery. New accounts receive a welcome message via Resend after email confirmation when delivery is enabled. Signing in uses Supabase and stores a session on this device. Google or Facebook will receive your sign-in request if you choose them. Sign out on shared devices. Save defaults stores your chosen preferences and optional town separately in Supabase until you delete them. Saving a trip copy sends the city, dates and stops to the account library. Delete each copy from Saved trips.</p>
 <p>Directions open Google Maps with the venue and city. Check travel times, prices, accessibility and opening hours before visiting. OpenAI processes search requests. Results can contain errors.</p>
 </details></footer></>
}
