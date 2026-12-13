// Standard USD per million input / output tokens. Search is billed separately.
// https://developers.openai.com/api/docs/pricing
export const models={
 'gpt-6-luna':{label:'GPT-6 Luna',input:0.10,output:0.50},
 'gpt-5.4-nano':{label:'GPT-5.4 nano',input:0.20,output:1.25},
 'gpt-6.3-astra':{label:'GPT-6.3 Astra',input:8,output:40}
} as const
export type Model=keyof typeof models
export const defaultModel:Model='gpt-6-luna'
export function isModel(value:unknown):value is Model{
 return typeof value==='string'&&Object.hasOwn(models,value)
}
export function limits(days:number){
 return days===2?{max_output_tokens:3200,max_tool_calls:2}:{max_output_tokens:2200,max_tool_calls:1}
}
