// Only recreational topics are eligible. No raw posts are retained.
const topics:Record<string,RegExp>={
 Running:/\b(run|runs|running|marathons?|parkrun|jogging|5k|10k)\b/i,
 Hiking:/\b(hikes?|hiking|trekking|hillwalking|trail walks?)\b/i,
 Cycling:/\b(cycling|biking|bikes?|bicycle)\b/i,
 Food:/\b(foodie|restaurants?|caf[eé]s?|baking|cooking|street food)\b/i,
 Nature:/\b(wildlife|birdwatching|gardens?|nature|forests?)\b/i,
 Culture:/\b(museums?|art|galleries|theatre|history)\b/i,
 Beaches:/\b(beach|beaches|surfing|seaside)\b/i,
 Music:/\b(music|concerts?|gigs?|jazz)\b/i,
 Sports:/\b(football|tennis|swimming|basketball)\b/i
}
export function infer(captions:string[]){
 const scores=Object.entries(topics).map(([topic,re])=>({topic,count:captions.filter(c=>re.test(c)).length}))
 return scores.filter(x=>x.count>0).sort((a,b)=>b.count-a.count).slice(0,4).map(x=>x.topic)
}
export function extractPosts(raw:string,provider:string){
 const rows=JSON.parse(raw.replace(/^\s*window\.YTD\.tweets?\.part\d+\s*=\s*/,'').replace(/;\s*$/,''))
 if(!Array.isArray(rows))throw Error()
 const captions:string[]=[]
 for(const row of rows.slice(0,20)){
   const value=provider==='X'?row?.tweet?.full_text:provider==='Instagram'?row?.caption??row?.title??row?.media?.[0]?.title:provider==='Other'?row?.text??row?.caption??row?.description??row?.title??row?.tweet?.full_text??row?.data?.[0]?.post:row?.data?.[0]?.post
   if(typeof value==='string'&&!/^RT @/.test(value))captions.push(value.slice(0,1500))
 }
 return captions
}
