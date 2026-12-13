'use client'
import {useState} from 'react'
import {ArrowRight,ShieldCheck,Sparkles} from 'lucide-react'
import {Guide,Interests} from './guide'
import {groups,type Trip} from '../lib/planner'

export function Onboarding({trip,today,update,finish,forget,working}:{trip:Trip;today:string;update:(p:Partial<Trip>)=>void;finish:()=>void;forget:()=>void;working:(busy:boolean)=>void}){
 const [step,setStep]=useState<'choice'|'social'|'basic'>('choice')
 return <section className="onboarding">
  <div className="eyebrow"><Sparkles size={18}/>Your Plan My Day agent</div>
  {step==='choice'&&<>
   <h1>Recommendations that <em>know you.</em></h1>
   <p>Choose how I learn what your group enjoys. You can change this any time.</p>
   <button className="social-choice" onClick={()=>setStep('social')}><span><strong>Connect your social profiles</strong><small>Recommended · Find interests from Instagram, Facebook or X posts, then review every suggestion before I use it.</small></span><ArrowRight/></button>
   <button className="manual-choice" onClick={()=>setStep('basic')}><span><strong>Set my preferences myself</strong><small>Choose activities and trip basics without linking a profile.</small></span><ArrowRight/></button>
   <div className="privacy-note"><ShieldCheck size={19}/><span>Your chosen platform serves the posts, and Vercel hosts the one-time check. We don’t save post text or send posts or inferred interests to OpenAI or analytics. They aren’t used to train AI models.</span></div>
  </>}
  {step==='social'&&<>
   <button className="plain" onClick={()=>setStep('choice')}>Back</button>
   <h1>Connect a profile to <em>get started.</em></h1>
   <p>Choose one or more profiles. I’ll suggest interests for you to approve before I highlight matching ideas.</p>
   <Guide socialOnly trip={trip} today={today} apply={update} forget={forget} working={working} revise={false}/>
   <div className="row"><button className="primary" onClick={finish}>Continue to trip planning <ArrowRight/></button><button className="plain" onClick={()=>setStep('basic')}>Skip social and enter preferences</button></div>
  </>}
  {step==='basic'&&<>
   <button className="plain" onClick={()=>setStep('choice')}>Back</button>
   <h1>What do you <em>enjoy?</em></h1>
   <p>These basics help me start with recommendations that fit. You can change everything later.</p>
   <label>Home town or neighbourhood<input value={trip.city} maxLength={100} placeholder="Leave blank to use your location" onChange={e=>update({city:e.target.value})}/></label>
   <small>Location is optional. The app will ask before using your device location.</small>
   <fieldset className="company"><legend>Who do you usually go with?</legend><div className="row">{groups.map(g=><button key={g} type="button" aria-pressed={trip.group===g} onClick={()=>update({group:g,ages:[],companions:[]})}>{g}</button>)}</div></fieldset>
   <fieldset><legend>Pick interests you want me to look for</legend><Interests values={trip.interests} change={values=>update({interests:values})}/></fieldset>
   <label>Typical group budget (optional)<input type="number" min="0" value={trip.budget} placeholder="No limit" onChange={e=>update({budget:e.target.value})}/></label>
   <button className="primary" onClick={finish}>Continue to trip planning <ArrowRight/></button>
  </>}
 </section>
}
