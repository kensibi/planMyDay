'use client'
import {createContext,useContext,useState,useEffect,type ReactNode} from 'react'
import {emptyHome,type Home} from '../lib/calendar'
const Location=createContext({home:emptyHome,setHome:(_value:Home)=>{}})
export const useHome=()=>useContext(Location)
export function LocationProvider({children}:{children:ReactNode}){
 const [detected,detect]=useState(emptyHome)
 const [override,change]=useState<Home>()
 useEffect(()=>{
   const zone=Intl.DateTimeFormat().resolvedOptions().timeZone
   fetch('/api/location',{cache:'no-store'}).then(r=>r.json()).then(h=>detect({...h,zone:h.zone||zone})).catch(()=>detect({...emptyHome,zone}))
 },[])
 return <Location.Provider value={{home:override??detected,setHome:value=>change(value===emptyHome?undefined:value)}}>{children}</Location.Provider>
}
export function LocationFields(){
 const {home,setHome}=useHome()
 return <div className="home-grid">
 <label>Town<input maxLength={100} value={home.town} onChange={e=>setHome({...home,town:e.target.value})}/></label>
 <label>Country code<input maxLength={2} placeholder="US" value={home.country} onChange={e=>setHome({...home,country:e.target.value.toUpperCase(),region:''})}/></label>
 <label>Region code<input maxLength={4} placeholder="CA" value={home.region} onChange={e=>setHome({...home,region:e.target.value.toUpperCase()})}/></label>
 <label>Time zone<input value={home.zone} placeholder="America/Los_Angeles" onChange={e=>setHome({...home,zone:e.target.value})}/></label>
 <small>Check your approximate network location. Use two-letter country codes and the local part of a region code, like US / CA or GB / SCT. Regional coverage varies.</small>
 </div>
}
