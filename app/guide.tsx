'use client'
import {useEffect,useRef,useState} from 'react'
import {Sparkles,Send,ShieldCheck} from 'lucide-react'
import {infer,extractPosts} from '../lib/interests'
import {tags,type Trip} from '../lib/planner'

export function Interests({values,change}:{values:string[];change:(v:string[])=>void}){
 return <div className="row">{tags.map(tag=><button type="button" key={tag} aria-pressed={values.includes(tag)} onClick={()=>change(values.includes(tag)?values.filter(v=>v!==tag):[...values,tag])}>{tag}</button>)}</div>
}

export function Guide({trip,today,apply,forget,working,revise,socialOnly=false}:{working:(busy:boolean)=>void;revise:boolean;trip:Trip;today:string;apply:(patch:Partial<Trip>)=>void;forget:()=>void;socialOnly?:boolean}){
 const [text,write]=useState('')
 const [reply,say]=useState('')
 const [busy,wait]=useState(false)
 const [source,choose]=useState('')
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
     if(!data.url){tab.close();note(data.reason==='not_configured'?`${source} direct connection needs its developer app credentials and API approval. Import an export or paste captions for now.`:'Permission was not granted. You can import an export or paste captions instead.');return}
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
   wait(true);working(true)
   const {city,date,days,group,interests,companions,budget,wish}=trip
   const rev=revision.current
   try{
     const r=await fetch('/api/brief',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({today,message,current:{city,date:date||today,days,group,interests,companions,budget,wish}})})
     if(!r.ok)throw Error()
     const d=await r.json()
     if(rev!==revision.current)return
     apply({city:d.city,date:d.date,days:d.days,group:d.group,interests:d.interests,budget:d.budget,wish:d.wish,companions:d.group==='Solo'?[]:d.companions})
     say(d.reply+' Review the details below, then start your plan.');write('')
   }catch{say('I couldn’t update the brief. You can still use the controls below.')}
   finally{wait(false);working(false)}
 }
 return <div className="guide">
 {!socialOnly&&<>
 <label htmlFor="request"><Sparkles size={18}/> {revise?'What should I change?':'What would make this a great day?'}</label>
 <div className="prompt"><textarea id="request" autoFocus={revise} disabled={busy} rows={2} value={text} maxLength={500} onChange={e=>write(e.target.value)} placeholder="I love hiking, my partner likes cafés. A relaxed Saturday under £60?"/>
 <button type="button" aria-label="Update my brief" disabled={busy||!text.trim()} onClick={()=>ask(text)}><Send size={19}/></button></div>
 <small>Send a request to OpenAI to update your brief. Leave out names and private details.</small>
 <div className="quick">{(revise?['Less walking','Lower the cost','More variety']:['Surprise me','Something free','Rainy day']).map(s=><button key={s} disabled={busy} type="button" onClick={()=>ask(s)}>{s}</button>)}</div>
 <div aria-live="polite">{busy?'Thinking about your group…':reply}</div>
 {trip.wish&&<label>My brief<input maxLength={250} value={trip.wish} onChange={e=>apply({wish:e.target.value})}/></label>}
 {!!trip.interests.length&&<small>Your picks · {trip.interests.join(' · ')}</small>}
 </>}
 {trip.inspired?.length&&!connectMore?<div className="reflection">{acceptedSummary||`From the posts you shared, I think you enjoy ${trip.inspired.join(' and ').toLowerCase()}. I’ll highlight matching ideas on this device.`}
 <button type="button" className="plain" onClick={()=>setConnectMore(true)}>Connect another profile</button>
 <button type="button" className="plain" onClick={()=>{clear();setConnectMore(false);setAcceptedSummary('');say('');forget()}}>Withdraw permission and delete personalised guest trip</button></div>:null}
 {(!trip.inspired?.length||connectMore)&&<details open><summary><ShieldCheck size={17}/>Connect social profiles for tailored recommendations</summary>
 <div className="reflection"><strong>Your social posts stay private.</strong> Your chosen platform provides posts for this one-time check and Vercel hosts the request. We discard captions after classification and do not send posts or profile-derived interests to OpenAI, other AI vendors, or analytics services. They are not used to train models. Plan generation sends the trip details you enter to OpenAI, without your profile data or inferred interests.</div>
 <small>Choose a profile to connect for this trip. We check up to 20 recent captions on this server, classify them in memory, then discard the captions and access token. Posts and inferred interests are never sent to OpenAI or another AI vendor and are not used to train models. Only the interest categories you approve stay in this browser, where they highlight matching places. Plan generation sends the trip details and preferences you enter directly to OpenAI, but excludes your profile and profile-derived interests. Instagram direct access requires a professional account; Facebook and X access depends on their app permissions and API access. You can import an export from another network.</small>
 <div className="quick">{['Instagram','Facebook','X','Other profile export'].map(s=><button type="button" key={s} aria-pressed={source===(s==='Other profile export'?'Other':s)} onClick={()=>{clear();choose(s==='Other profile export'?'Other':s)}}>{s}</button>)}</div>
 {source&&<>
 <label className="check"><input type="checkbox" checked={consent} onChange={e=>e.target.checked?allow(true):clear()}/>I consent to checking up to 20 of my own {source==='Other'?'profile export entries':source+' posts'} for leisure interests for this trip. The captions are not sent to OpenAI or used to train a model. I can review and remove every suggestion.</label>
 {consent&&<>
 {source!=='Other'&&<button type="button" onClick={connect}>Connect {source} for one check</button>}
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
