'use client'
import {useEffect,useRef,useState} from 'react'
import {Sparkles,Send,ShieldCheck} from 'lucide-react'
import {useHome,LocationFields} from './location'
import {infer,extractPosts} from '../lib/interests'
import {tags,type Trip} from '../lib/planner'

export function Interests({values,change}:{values:string[];change:(v:string[])=>void}){
 return <div className="row">{tags.map(tag=><button type="button" key={tag} aria-pressed={values.includes(tag)} onClick={()=>change(values.includes(tag)?values.filter(v=>v!==tag):[...values,tag])}>{tag}</button>)}</div>
}

export function Guide({trip,today,apply,forget,working,revise}:{working:(busy:boolean)=>void;revise:boolean;trip:Trip;today:string;apply:(patch:Partial<Trip>)=>void;forget:()=>void}){
 const [history,append]=useState<{user:string;answer:string}[]>([])
 const thread=useRef<HTMLDivElement>(null)
 const composer=useRef<HTMLTextAreaElement>(null)
 const {home}=useHome()
 const [text,write]=useState('')
 const [busy,wait]=useState(false)
 const [reply,say]=useState('')
 useEffect(()=>{
   if(thread.current)thread.current.scrollTop=thread.current.scrollHeight
   if(history.length&&!busy)composer.current?.focus({preventScroll:true})
 },[history,busy,reply])
 const [source,choose]=useState('')
 const [available,setAvailable]=useState<string[]>([])
 useEffect(()=>{
   if(!source)return
   fetch('/api/social',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({availability:true})})
    .then(r=>r.json()).then(d=>setAvailable(d.sources??[])).catch(()=>setAvailable([]))
 },[source])

 const [consent,allow]=useState(false)
 const [captions,paste]=useState('')
 const [ideas,suggest]=useState<string[]>([])
 const [profileSummary,setProfileSummary]=useState('')
 const [acceptedSummary,setAcceptedSummary]=useState('')
 const [connectMore,setConnectMore]=useState(false)
 const [notice,note]=useState('')
 const popup=useRef<Window|null>(null)
 const revision=useRef(0)
 useEffect(()=>{
   const receive=(event:MessageEvent)=>{
     if(!popup.current||event.origin!==location.origin||event.source!==popup.current||event.data?.type!=='planner-interests')return
     popup.current=null
     const values=event.data.ideas?.interests
     if(!Array.isArray(values)||!values.every(v=>tags.includes(v)))return note('Access was declined or unavailable. You can share selected captions instead.')
     suggest(values);setProfileSummary(typeof event.data.ideas.summary==='string'?event.data.ideas.summary:'');note(values.length?'':'No clear hobbies found in recent posts.')
   }
   window.addEventListener('message',receive)
   return ()=>{window.removeEventListener('message',receive);popup.current?.close();revision.current++}
 },[])
 async function connect(){
   const tab=window.open('about:blank','_blank','popup,width=580,height=720')
   if(!tab)return note('Allow popups or use a posts export.')
   popup.current?.close();popup.current=tab
   try{
     const r=await fetch('/api/social',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({source,consent})})
     const data=await r.json()
     if(popup.current!==tab)return
     if(!data.url){tab.close();note(data.reason==='not_configured'?`${source} direct connection is unavailable. Choose a file or paste captions instead.`:'Permission was not granted. You can import an export or paste captions instead.');return}
     tab.location.replace(data.url)
   }catch{tab.close();note('Direct import is not configured. Use your own export or captions below.')}
 }
 function clear(){popup.current?.close();popup.current=null;revision.current++;choose('');allow(false);paste('');suggest([]);setProfileSummary('');note('')}
 function review(items:string[]){
   const interests=infer(items.slice(0,20))
   suggest(interests);setProfileSummary(interests.length?`Your shared posts suggest you enjoy ${interests.join(', ').toLowerCase()}.`:'');paste('')
   note(interests.length?'':'I couldn’t spot a clear hobby. Tell me what you enjoy instead.')
 }
 async function ask(message:string){
   if(!message.trim()||busy)return
   say('');wait(true);working(true)
   const {city,date,days,group,interests,companions,budget,wish}=trip
   const rev=revision.current
   try{
     const r=await fetch('/api/brief',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({region:home.region,country:home.country,zone:trip.zone||home.zone||Intl.DateTimeFormat().resolvedOptions().timeZone,message,previousReply:history.at(-1)?.answer,current:{city,date,days,group,interests,companions,budget,wish}})})
     const d=await r.json()
     if(rev!==revision.current)return
     if(!r.ok)return say(d.error||'Please try again.')
     apply({city:d.city,date:d.date,days:d.days,group:d.group,interests:d.interests,budget:d.budget,wish:d.wish,companions:d.group==='Solo'?[]:d.companions})
     append(rows=>[...rows,{user:message.trim(),answer:d.reply}]);write('')
   }catch{say('I couldn’t update the brief. You can still use the controls below.')}
   finally{wait(false);working(false)}
 }
 return <div className="guide">
 <div ref={thread} className="thread" role="log" aria-label="Trip conversation" aria-live="polite">
 <div className="bubble agent"><Sparkles size={18}/><span>{revise?'What should I change about this itinerary?':'Tell me what you’d love to do and who’s coming. I can suggest a weekend or public holiday if you don’t have a date yet.'}</span></div>
 {history.map((turn,i)=><div key={i}><div className="bubble you">{turn.user}</div><div className="bubble agent"><Sparkles size={18}/><span>{turn.answer}</span></div></div>)}
 {busy&&<div className="bubble agent">Thinking through your options…</div>}
 {reply&&<div className="bubble agent">{reply}</div>}
 </div>
 <div className="prompt"><textarea ref={composer} aria-label="Message Plan My Day" id="request" autoFocus={revise} readOnly={busy} rows={1} value={text} maxLength={500} onChange={e=>write(e.target.value)}
 onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void ask(text)}}}
 placeholder={history.length?'Tell me what to change…':'A train trip with friends, under £80…'}/>
 <button type="button" aria-label="Send message" disabled={busy||!text.trim()} onClick={()=>ask(text)}><Send size={19}/></button></div>
 <small>Messages go to OpenAI. Leave out private details.</small>
 <details className="region"><summary>Calendar · {[home.country,home.region].filter(Boolean).join(' / ')||'Set location'}</summary><LocationFields/></details>
 {trip.inspired?.length&&!connectMore?<div className="reflection">{acceptedSummary||`From the posts you shared, I think you enjoy ${trip.inspired.join(' and ').toLowerCase()}. I’ll highlight matching ideas on this device.`}
 <button type="button" className="plain" onClick={()=>setConnectMore(true)}>Connect another profile</button>
 <button type="button" className="plain" onClick={()=>{clear();setConnectMore(false);setAcceptedSummary('');say('');forget()}}>Withdraw permission and delete personalised guest trip</button></div>:null}
 {(!trip.inspired?.length||connectMore)&&<details className="social-link"><summary><ShieldCheck size={17}/>Connect social profiles · Optional</summary>
 <small>Review up to 20 captions. Files stay on this device. For direct connections, Vercel processes captions once and discards them. No model training or sharing with AI or analytics services.</small>
 <div className="quick">{['Instagram','Facebook','X','Other profile export'].map(s=><button type="button" key={s} aria-pressed={source===(s==='Other profile export'?'Other':s)} onClick={()=>{clear();choose(s==='Other profile export'?'Other':s)}}>{s}</button>)}</div>
 {source&&<>
 <label className="check"><input type="checkbox" checked={consent} onChange={e=>e.target.checked?allow(true):clear()}/>Check up to 20 of my own {source==='Other'?'profile export entries':source+' posts'} for leisure interests for this trip. I’ll review the suggestions first.</label>
 {consent&&<>
 {source!=='Other'&&!available.includes(source)&&<small>Direct access to {source} isn’t available. Paste your posts or choose an export to check them on this device.</small>}
 {available.includes(source)&&<button type="button" onClick={connect}>Connect {source} for one check</button>}
 {source==='Instagram'&&<small>Direct login requires a professional account. Personal accounts can use an export.</small>}
 <label>{source==='Other'?'Paste text or upload an export from another profile':'Paste captions or load your '+source+' posts export'}<textarea maxLength={10000} value={captions} onChange={e=>paste(e.target.value)} placeholder="One caption per line"/></label>
 <input type="file" accept=".json,.js,.txt,.csv" aria-label="Choose exported posts" onChange={async e=>{
   const file=e.target.files?.[0];e.target.value=''
   if(!file)return
   const rev=revision.current
   try{if(file.size>4000000)throw Error();const raw=await file.text();if(rev===revision.current)review(source==='Other'?(file.name.endsWith('.txt')||file.name.endsWith('.csv')?raw.split(/\r?\n/):extractPosts(raw,source)):extractPosts(raw,source))}
   catch{note('Choose your posts JSON or tweets.js file under 4 MB, or paste individual captions.')}
 }}/>
 <button type="button" disabled={!captions.trim()} onClick={()=>review(captions.split('\n'))}>Review my interests</button>
 <small>{notice}</small>
 {!!ideas.length&&<><p>I think you might enjoy {ideas.join(' and ').toLowerCase()}. Did I get that right?</p>
 <div className="quick">{ideas.map(v=><button type="button" key={v} onClick={()=>suggest(ideas.filter(x=>x!==v))}>{v} ×</button>)}</div>
 <small>Approved tags stay with this guest trip in this browser and highlight matching places. They are excluded from the AI search request. Delete the guest trip to remove them; saved itinerary copies are separate.</small>
 <button type="button" onClick={()=>{const combined=[...new Set([...(trip.inspired??[]),...ideas])];setAcceptedSummary(`Your connected profiles suggest you enjoy ${combined.join(', ').toLowerCase()}. I’ll highlight matching ideas on this device.`);apply({inspired:combined});clear();setConnectMore(false)}}>Use these interests</button></>}
 <button type="button" className="plain" onClick={clear}>Discard and withdraw</button>
 </>}
 </>}
 </details>}
 </div>
}
