import {plan} from '../../../lib/search'
export const maxDuration=120
export function POST(request:Request){return plan(request)}
