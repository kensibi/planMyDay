export const cities = {
  London: ['Europe/London','£'],
  'New York': ['America/New_York','$'],
  Paris: ['Europe/Paris','€'],
  Sydney: ['Australia/Sydney','A$'],
  Tokyo: ['Asia/Tokyo','¥'],
  Singapore: ['Asia/Singapore','S$']
} as const
export type City = string
export function metadata(city:string){
 return Object.hasOwn(cities,city)?cities[city as keyof typeof cities]:undefined
}
export function validLocation(city:unknown):city is string{
 return typeof city==='string'&&city.length<=100&&/^[\p{L}\p{M}\d .,'’()\-]+$/u.test(city)&&/\p{L}/u.test(city)
}
export function validZone(value:unknown):value is string{
 if(typeof value!=='string'||value.length>64)return false
 try{new Intl.DateTimeFormat('en',{timeZone:value});return true}catch{return false}
}
export function roughArea(latitude:number,longitude:number){
 return [latitude,longitude].map(value=>Math.round(value*50)/50)
}
export const groups = ['Solo','Couple','Family','Friends'] as const
export const tags = ['Nature','Culture','Play','Food','Events','Sports','Shopping','Wellness','Running','Hiking','Cycling','Beaches','Music'] as const
export const travelOptions=['Short drives','Train or bus','Cycle routes','Gentle walks','Weekend flights'] as const
export type Travel=typeof travelOptions[number]
export function suggestedTravel(t:Trip){
 const modes:Travel[]=[]
 if(t.group==='Family'&&t.ages.some(a=>a!=='13–17'))modes.push('Short drives')
 if(t.group==='Family'&&t.ages.includes('13–17'))modes.push('Train or bus')
 if(t.interests.includes('Cycling')||t.companions?.some(person=>person.includes('Cycling')))modes.push('Cycle routes')
 return modes
}
export type Trip = {travel?:Travel[]; city:City; zone?:string; currency?:string; date:string; days:number; group:typeof groups[number]; companions?:string[][]; wish?:string; inspired?:string[]; ages:string[]; budget:string; interests:string[]}
export const initial:Trip={city:'',date:'',days:1,group:'Solo',ages:[],budget:'',interests:[]}
export function localDay(city:City, now=new Date(),zone?:string){
  return new Intl.DateTimeFormat('sv-SE',{timeZone:zone??metadata(city)?.[0]}).format(now)
}
export const dayAfter=(date:string,n:number)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10)
// Find midnight after the final local day, then add exactly 24 hours, including DST changes.
export function expires(t:Trip){
  const end=dayAfter(t.date,t.days)
  let lo=Date.parse(end)-86400000, hi=lo+172800000
  while(hi-lo>1){
    const mid=Math.floor((lo+hi)/2)
    if(localDay(t.city,new Date(mid),t.zone)<end) lo=mid
    else hi=mid
  }
  return hi+86400000
}

export type Stop={locality?:string;country?:string;visitHour?:number;name:string;address:string;source:string;note:string;hours:string|null;cost:number|null}
export type Plan={sceneKey?:string;pins?:number[];partial?:boolean;trip:Trip;stops:Stop[];alternatives?:Stop[];signature:string}
export const bands=['0–2','3–5','6–9','10–12','13–17']
export function validTrip(t:Trip){
 return !!t&&validLocation(t.city)&&(!t.zone||validZone(t.zone))&&groups.includes(t.group)
   &&(t.travel===undefined||Array.isArray(t.travel)&&t.travel.length<=travelOptions.length&&t.travel.every(m=>travelOptions.includes(m)))
   &&[1,2].includes(t.days)&&typeof t.date==='string'&&/^\d{4}-\d\d-\d\d$/.test(t.date)
   &&Number.isFinite(Date.parse(t.date))&&dayAfter(t.date,0)===t.date
   &&typeof t.budget==='string'&&/^\d{0,9}$/.test(t.budget)
   &&(t.wish===undefined||typeof t.wish==='string'&&t.wish.length<=250)
   &&(t.inspired===undefined||Array.isArray(t.inspired)&&t.inspired.every(x=>tags.some(tag=>tag===x)))
   &&(t.companions===undefined||(Array.isArray(t.companions)&&t.companions.length<=5&&t.companions.every(p=>Array.isArray(p)&&p.length<=tags.length&&p.every(x=>tags.some(tag=>tag===x)))))
   &&Array.isArray(t.interests)&&t.interests.length<=tags.length&&t.interests.every(x=>tags.some(tag=>tag===x))
}
export function validStops(stops:Stop[],days:number,partial=false){
 return Array.isArray(stops)&&(partial===true?stops.length>0&&stops.length<days*3:stops.length===days*3)&&stops.every(validStop)
}
export function validStop(s:Stop){
 const text=(x:unknown,max:number)=>typeof x==='string'&&x.trim().length>0&&x.length<=max
 return (
   s&&text(s.name,140)&&text(s.address,250)&&text(s.note,500)
   &&(s.hours===null||text(s.hours,200))&&(s.cost===null||(Number.isFinite(s.cost)&&s.cost>=0&&s.cost<=1e9))
   &&text(s.source,2000)&&URL.canParse(s.source)&&new URL(s.source).protocol==='https:'&&!new URL(s.source).username)
}
