import { verifyCurrentActiveSession } from '@/lib/supabase/active-session'
import { NextRequest, NextResponse } from 'next/server'
import { serverClient } from '@/lib/supabase/server'
export const dynamic='force-dynamic'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export async function POST(request:NextRequest){
 if(process.env.SALES_OUTCOMES_ENABLED!=='true')return NextResponse.json({error:'Not available'},{status:404})
 const db=await serverClient()
 const active = await verifyCurrentActiveSession(db)
 if (active.status !== 200) {
   const message = active.status === 401 ? 'Unauthorized' : 'Authentication unavailable'
   return NextResponse.json({ error: message }, { status: active.status })
 }
 const user = active.user
 let b:Record<string,unknown>
 try{const raw=await request.json();if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error();b=raw}catch{return NextResponse.json({error:'Invalid JSON'},{status:400})}
 if(typeof b.id!=='string'||!uuid.test(b.id)||typeof b.business_id!=='string'||!uuid.test(b.business_id)||typeof b.lead_id!=='string'||!uuid.test(b.lead_id)||typeof b.outcome!=='string'||!['won','lost','pending'].includes(b.outcome)||typeof b.evidence!=='string'||!b.evidence.trim()||b.evidence.length>2000)return NextResponse.json({error:'Invalid outcome parameters'},{status:400})
 const {data:membership,error:membershipError}=await db.from('business_memberships').select('role').eq('business_id',b.business_id).eq('user_id',user.id).maybeSingle()
 if(membershipError)return NextResponse.json({error:'Membership lookup failed'},{status:503})
 if(!membership||!['owner','admin'].includes(membership.role))return NextResponse.json({error:'Access denied'},{status:403})
 const {data,error}=await db.rpc('record_sales_outcome',{p_id:b.id,p_business_id:b.business_id,p_lead_id:b.lead_id,p_outcome:b.outcome,p_evidence:b.evidence.trim()})
 if(error)return NextResponse.json({error:error.code==='23505'?'Event conflict':error.code==='42501'||error.code==='23503'?'Access denied':'Unable to record outcome'},{status:error.code==='23505'?409:error.code==='42501'||error.code==='23503'?403:500})
 return NextResponse.json({result:data})
}
