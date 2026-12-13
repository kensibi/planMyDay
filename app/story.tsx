'use client'
import {useEffect,useRef,useState} from 'react'
import {Play,Pause,Download} from 'lucide-react'
import {dayAfter,type Plan} from '../lib/planner'

type Scene={day:string;weather?:string;photo?:{src:string;credit:string;url:string;area:boolean}}
type Cut={caption:string;seconds:number;motion:string}
function load(src:string):Promise<HTMLImageElement|null>{
 return new Promise(resolve=>{
   const image=new Image()
   image.crossOrigin='anonymous'
   image.onload=()=>resolve(image)
   image.onerror=()=>resolve(null)
   image.src=src
   setTimeout(()=>resolve(null),7000)
 })
}
export default function Story({plan}:{plan:Plan}){
 const {stops,trip,sceneKey:key}=plan
 const [scenes,setScenes]=useState<Scene[]>([])
 const [selected,select]=useState(0)
 const [message,status]=useState('Loading local forecasts and photos…')
 const [busy,wait]=useState(false)
 const [playing,play]=useState(false)
 const [clip,save]=useState('')
 const [cuts,direct]=useState<Cut[]>([])
 const pictures=useRef<(HTMLImageElement|null)[]>([])
 const canvas=useRef<HTMLCanvasElement>(null)
 const recorder=useRef<MediaRecorder|null>(null)
 const elapsed=useRef(0)
 const controller=useRef<AbortController|null>(null)
 async function fetchScenes(render:boolean,signal:AbortSignal){
   const r=await fetch('/api/scenes',{method:'POST',headers:{'Content-Type':'application/json'},signal,body:JSON.stringify({stops,date:trip.date,key,render})})
   if(!r.ok)throw Error()
   return r.json()
 }
 useEffect(()=>{
   const c=new AbortController()
   controller.current=c
   fetchScenes(false,c.signal).then(async(data:Scene[])=>{
     if(c.signal.aborted)return
     setScenes(data)
     const results=await Promise.all(data.map(s=>s.photo?load(s.photo.src):null))
     if(c.signal.aborted)return
     pictures.current=results
     setScenes(data.map((s,i)=>results[i]?s:{...s,photo:undefined}))
     status('')
   }).catch(()=>{if(!c.signal.aborted)status('Local photos and weather are unavailable.')})
   return ()=>{c.abort();if(recorder.current){recorder.current.onstop=null;recorder.current.stream.getTracks().forEach(t=>t.stop())}}
 },[key])
 useEffect(()=>()=>{if(clip)URL.revokeObjectURL(clip)},[clip])
 function label(i:number){
   const hour=stops[i].visitHour
   return dayAfter(trip.date,Math.floor(i/3))+(hour==null?'':'   ·   '+String(hour).padStart(2,'0')+':00 local')
 }
 function draw(i:number,t:number){
   const ctx=canvas.current?.getContext('2d')
   if(!ctx)return
   const stop=stops[i],pic=pictures.current[i],scene=scenes[i],cut=cuts[i]
   const w=1280,h=720
   const bg=ctx.createLinearGradient(0,0,w,h)
   bg.addColorStop(0,'#0a222b');bg.addColorStop(1,['#08786e','#1c5876','#985224'][i%3])
   ctx.fillStyle=bg;ctx.fillRect(0,0,w,h)
   if(pic){
     const zoom=cut?.motion==='out'?1-t:t
     const scale=Math.max(w/pic.width,h/pic.height)*(1.09+.08*zoom)
     const shift=cut?.motion==='left'?-1:cut?.motion==='right'?1:0
     ctx.drawImage(pic,(w-pic.width*scale)/2+shift*(t-.5)*90,(h-pic.height*scale)/2,pic.width*scale,pic.height*scale)
   }else{
     ctx.strokeStyle='#8ce5dc40';ctx.lineWidth=2
     for(let n=1;n<=12;n++){ctx.beginPath();ctx.ellipse(1020,230,36*n+t*25,20*n+t*25,-.55,0,Math.PI*2);ctx.stroke()}
     ctx.fillStyle='#87e5da';ctx.beginPath();ctx.arc(1020,230,15,0,Math.PI*2);ctx.fill()
   }
   const shade=ctx.createLinearGradient(0,0,0,h)
   shade.addColorStop(0,'#020a11bc');shade.addColorStop(.29,'#040c1133');shade.addColorStop(.65,'#040c11da');shade.addColorStop(1,'#030a10fa')
   ctx.fillStyle=shade;ctx.fillRect(0,0,w,h)
   const line=(value:string,y:number,size:number,color='#fff',weight=500)=>{
     ctx.font=weight+' '+size+'px system-ui';ctx.fillStyle=color;ctx.fillText(value,58,y,w-116)
   }
   line('STOP  '+(i+1)+' / '+stops.length+'     ·     '+label(i),77,30,'#fff',650)
   line(stop.locality||trip.city,355,36,'#95f7e9',650)
   line(stop.name,436,66,'white',750)
   line(cut?.caption||stop.address,498,33)
   line(scene?.weather||'Forecast unavailable',582,36,'#9dece0',650)
   line((pic&&scene?.photo?'Area photo · Wikimedia Commons · '+scene.photo.credit+' · cropped':'Illustrated stop')+'   /   Suggested time · Forecast by Open-Meteo',662,21)
   ctx.fillStyle='#69e1cf';ctx.fillRect(0,h-8,w*(i+t)/stops.length,8)
 }
 useEffect(()=>{if(!playing&&!elapsed.current)draw(selected,0)},[scenes,selected,cuts,playing])
 useEffect(()=>{
   if(!playing||!cuts.length)return
   let frame=0,previous=performance.now()
   function tick(now:number){
     elapsed.current+=Math.min(now-previous,100)/1000;previous=now
     let i=0,local=elapsed.current
     while(i<cuts.length&&local>=cuts[i].seconds){local-=cuts[i].seconds;i++}
     if(i===cuts.length){
       recorder.current?.stop();recorder.current=null;elapsed.current=0;play(false);return
     }
     draw(i,local/cuts[i].seconds);select(i)
     frame=requestAnimationFrame(tick)
   }
   frame=requestAnimationFrame(tick)
   return ()=>cancelAnimationFrame(frame)
 },[playing,cuts])
 async function start(){
   if(playing){recorder.current?.pause();play(false);return}
   if(recorder.current?.state==='paused'){recorder.current.resume();play(true);return}
   const signal=controller.current!.signal
   if(!cuts.length){
     wait(true);status('Astra is preparing your trip story…')
     try{
       const d=await fetchScenes(true,signal)
       if(signal.aborted)return
       direct(d);status('')
     }catch{status('Astra could not prepare a reel. You can still browse each stop.');return}
     finally{wait(false)}
   }
   select(0);draw(0,0)
   if(!clip&&canvas.current?.captureStream&&typeof MediaRecorder!=='undefined'){
     try{
       const stream=canvas.current.captureStream(24)
       const rec=new MediaRecorder(stream)
       const parts:Blob[]=[]
       rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
       rec.onstop=()=>{stream.getTracks().forEach(t=>t.stop());if(parts.length&&!signal.aborted)save(URL.createObjectURL(new Blob(parts,{type:rec.mimeType})))}
       rec.start();recorder.current=rec
     }catch{status('Playback only. Video export is unavailable in this browser.')}
   }
   play(true)
 }
 const item=scenes[selected],stop=stops[selected]
 return <div className="story">
 <canvas width={1280} height={720} ref={canvas} aria-label={stop.name+' · '+label(selected)+' · '+(item?.weather||'No forecast')}/>
 <div className="scene-list">{stops.map((s,i)=><button type="button" key={i} aria-pressed={i===selected} disabled={playing||busy||!!recorder.current} onClick={()=>{elapsed.current=0;select(i)}}><span>{i+1} · {s.name}</span><small>{scenes[i]?.weather||s.locality}</small></button>)}</div>
 <div className="quick"><button type="button" disabled={busy||message.startsWith('Loading')} onClick={start}>{playing?<Pause size={16}/>:<Play size={16}/>}{playing?'Pause':!cuts.length?'Create reel with Astra':elapsed.current?'Resume':'Replay'}</button>
 {clip&&<a download="plan-my-day" href={clip}><Download size={16}/> Save video</a>}</div>
 <small aria-live="polite">{message}</small>
 <small>Suggested local times · Town forecast by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>. Photos show the area and may differ from the venue or weather. Astra directs the captions and motion.</small>
 {item?.photo&&<small><a href={item.photo.url} target="_blank" rel="noreferrer">Wikimedia Commons · {item.photo.credit}</a> · Cropped</small>}
 </div>
}
