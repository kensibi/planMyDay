import test from 'node:test'
import assert from 'node:assert/strict'
import {initial,cities,expires,validTrip} from '../lib/planner.ts'

test('guest expiry follows local weekend plus 24 hours across DST',()=>{
  assert.equal(expires({...initial,date:'2027-03-27',days:2}), Date.parse('2027-03-29T23:00:00Z'))
  assert.equal(expires({...initial,date:'2026-12-19',days:2,city:'Tokyo'}), Date.parse('2026-12-21T15:00:00Z'))
})
test('pilot city and duration validation',()=>{
 for(const city of Object.keys(cities))for(const days of [1,2])
  assert.ok(validTrip({...initial,city,days,date:'2027-01-01'}))
 for(const patch of [{date:'2027-02-30'},{city:'<bad>'},{budget:'-1'},{days:0},{interests:['unknown']}])
  assert.equal(validTrip({...initial,city:'London',date:'2027-01-01',...patch}),false)
})
