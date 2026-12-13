export function fixture(days=1,swap){
 return {city:'London',zone:'Europe/London',currency:'GBP',alternatives:[],signature:'signature',stops:Array.from({length:days*3},(_,i)=>({
   name:(swap?.index===i?'Alternative ':'Stop ')+i,address:'Street '+i,
   source:'https://example.org/'+i,note:'Test venue',cost:null,hours:null
 }))}
}
export function enterLocation(w,city='London'){
 const input=w.document.querySelector('#origin')
 Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype,'value').set.call(input,city)
 input.dispatchEvent(new w.Event('input',{bubbles:true}))
}
