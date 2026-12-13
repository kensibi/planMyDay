// Explicit deployment smoke check. Uses synthetic data and makes no paid API calls.
import {applicationKey,job,newTicket,openResult,seal} from '../lib/research.ts'
import assert from 'node:assert/strict'
const ticket=newTicket()
try{
 assert.equal(applicationKey().length,87)
 assert.equal(await job(ticket,'start'),'pending')
 assert.equal(await job(ticket,'read'),'pending')
 assert.equal(await job(ticket,'finish',seal(ticket,{check:true})),'ready')
 assert.equal(openResult(ticket,await job(ticket,'read')).check,true)
 console.log('Encrypted job round trip passed')
}finally{await job(ticket,'remove')}
