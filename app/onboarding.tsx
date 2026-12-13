'use client'
import {useState} from 'react'
import {ArrowRight,ShieldCheck,Sparkles} from 'lucide-react'
import {Guide,Interests} from './guide'
import {groups,type Trip} from '../lib/planner'

export function Onboarding({trip,today,update,finish,forget,working}:{trip:Trip;today:string;update:(p:Partial<Trip>)=>void;finish:()=>void;forget:()=>void;working:(busy:boolean)=>void}){
 const [step,setStep]=useState<'choice'|'social'|'basic'>('choice')
 return <section className="onboarding">
  <div className="eyebrow"><Sparkles size={18}/>Your personal trip planner</div>
  {step==='choice'&&<>
   <h1>A day that feels <em>like you.</em></h1>
   <p>I’ll turn your interests into a day out, from the first stop to a late lunch.</p>
   <button className="social-choice" onClick={()=>setStep('social')}><span><strong>Connect your social profiles</strong><small>Recommended · Instagram, Facebook or X</small></span><ArrowRight/></button>
   <button className="manual-choice" onClick={()=>setStep('basic')}><span><strong>Choose interests myself</strong></span><ArrowRight/></button>
   <div className="privacy-note"><ShieldCheck size={19}/><span>You approve each interest. We don’t save posts, use them for training or send them to AI or analytics services.</span></div>
  </>}
  {step==='social'&&<>
   <button className="plain" onClick={()=>setStep('choice')}>Back</button>
   <h1>What inspires <em>you?</em></h1>
   <p>Choose one or more profiles. I’ll suggest interests for you to approve before I highlight matching ideas.</p>
   <Guide socialOnly trip={trip} today={today} apply={update} forget={forget} working={working} revise={false}/>
   <div className="row"><button className="primary" onClick={finish}>Show me ideas <ArrowRight/></button><button className="plain" onClick={()=>setStep('basic')}>Skip social and enter preferences</button></div>
  </>}
  {step==='basic'&&<>
   <button className="plain" onClick={()=>setStep('choice')}>Back</button>
   <h1>What do you <em>enjoy?</em></h1>
   <p>Pick a few favourites. You can adjust the rest later.</p>
   <details><summary>Starting point &amp; group</summary><label>Home town or neighbourhood<input value={trip.city} maxLength={100} placeholder="Leave blank to use your location" onChange={e=>update({city:e.target.value})}/></label>
   <small>Location is optional. The app will ask before using your device location.</small>
   <fieldset className="company"><legend>Who do you usually go with?</legend><div className="row">{groups.map(g=><button key={g} type="button" aria-pressed={trip.group===g} onClick={()=>update({group:g,ages:[],companions:[]})}>{g}</button>)}</div></fieldset>
   </details><fieldset><legend>Pick interests you want me to look for</legend><Interests values={trip.interests} change={values=>update({interests:values})}/></fieldset>

   <button className="primary" onClick={finish}>Show me ideas <ArrowRight/></button>
  </>}
 </section>
}
