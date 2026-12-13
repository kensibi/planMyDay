export type Home={town:string;country:string;region:string;zone:string}
export type Holiday={date:string;title:string}
export const emptyHome:Home={town:'',country:'',region:'',zone:''}
export async function calendar(country:string,region:string,year:number):Promise<Holiday[]>{
 if(!/^[A-Z]{2}$/.test(country)||!/^([A-Z0-9]{1,4})?$/.test(region))throw Error()
 const uk=country==='GB'
 const url=uk?'https://www.gov.uk/bank-holidays.json':'https://date.nager.at/api/v3/PublicHolidays/'+year+'/'+country
 const res=await fetch(url,{next:{revalidate:21600},signal:AbortSignal.timeout(7000)})
 if(!res.ok)throw Error()
 const data=await res.json()
 if(uk){
   const division=region==='SCT'?'scotland':region==='NIR'?'northern-ireland':['ENG','WLS'].includes(region)?'england-and-wales':''
   if(!division)throw Error()
   return data[division].events.filter((h:Holiday)=>h.date.startsWith(year+'-')).map(({date,title}:Holiday)=>({date,title}))
 }
 if(!Array.isArray(data)||!data.length)throw Error()
 return data.filter(h=>h.countryCode===country&&h.types?.includes('Public')&&(h.global===true||h.counties?.includes(country+'-'+region)))
 .map(h=>({date:h.date,title:h.name}))
}
