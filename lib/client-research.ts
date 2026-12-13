import type {Trip} from './planner'
export type Pending={ticket:string;trip:Trip;started:number;push:boolean}
export const pendingKey='pmd.pending.v1'
export async function research(body:unknown,signal?:AbortSignal){
 const response=await fetch('/api/research',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal})
 if(!response.ok)throw Error('Research unavailable')
 return response.json()
}
export async function subscribe(){
 if(!('Notification' in window)||!('serviceWorker' in navigator)||!('PushManager' in window))return
 if(await Notification.requestPermission()!=='granted')return
 const {key}=await (await fetch('/api/research')).json()
 if(!key)return
 await navigator.serviceWorker.register('/notify.js')
 const registration=await navigator.serviceWorker.ready
 const existing=await registration.pushManager.getSubscription()
 const subscription=existing??await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key})
 return subscription.endpoint
}
