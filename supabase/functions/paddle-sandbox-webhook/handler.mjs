// Dependency-free Edge Function handler; exact bytes, Web Crypto, no PII logging.
const MAX_BYTES=1024*1024
const TYPES=new Set(['transaction.completed','transaction.payment_failed','transaction.past_due','transaction.canceled','subscription.created','subscription.activated','subscription.updated','subscription.past_due','subscription.paused','subscription.resumed','subscription.canceled','subscription.trialing','adjustment.created','adjustment.updated'])
const encoder=new TextEncoder()
const answer=status=>new Response(JSON.stringify({received:status===200}),{status,headers:{'content-type':'application/json','cache-control':'no-store'}})
function parseSignature(signature,nowMs) {
 if(typeof signature!=='string'||signature.length>4096||!Number.isFinite(nowMs)) return null
 let ts;const candidates=[]
 for(const part of signature.split(';')){
  const m=/^([a-zA-Z0-9_]+)=([^=;]+)$/.exec(part.trim())
  if(!m)return null
  if(m[1]==='ts'){if(ts!==undefined||!/^\d{1,12}$/.test(m[2]))return null;ts=m[2]}
  if(m[1]==='h1'){if(!/^[a-fA-F0-9]{64}$/.test(m[2]))return null;candidates.push(Uint8Array.from(m[2].match(/../g),x=>parseInt(x,16)))}
 }
 if(ts===undefined||!candidates.length||!Number.isSafeInteger(Number(ts)*1000)||Math.abs(nowMs-Number(ts)*1000)>5000)return null
 return {ts,candidates}
}
async function readBounded(req){
 if(!req.body)return null
 const length=req.headers.get('content-length')
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_BYTES))return null
 const reader=req.body.getReader(),chunks=[];let total=0
 try{while(true){
  const {done,value}=await reader.read();if(done)break
  total+=value.byteLength
  if(total>MAX_BYTES){await reader.cancel();return null}
  chunks.push(value)
 }}finally{reader.releaseLock()}
 if(!total)return null
 const raw=new Uint8Array(total);let offset=0
 for(const chunk of chunks){raw.set(chunk,offset);offset+=chunk.byteLength}
 return raw
}
async function validate(raw,parsed,secret){
 const prefix=encoder.encode(parsed.ts+':')
 const signed=new Uint8Array(prefix.length+raw.length);signed.set(prefix);signed.set(raw,prefix.length)
 const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify'])
 const matches=await Promise.all(parsed.candidates.map(candidate=>crypto.subtle.verify('HMAC',key,candidate,signed)))
 return matches.some(Boolean)
}
export function createWebhookHandler({getSecret,recordEvent,recordSimulationEvent,clock=Date.now}){
 return async function handle(req){
  if(req.method!=='POST')return answer(405)
  const parsed=parseSignature(req.headers.get('paddle-signature'),clock())
  if(!parsed)return answer(401)
  let secret
  try{secret=getSecret()}catch{return answer(503)}
  if(typeof secret!=='string'||!secret.startsWith('pdl_ntfset_')||secret.length>512)return answer(503)
  if(!/^application\/json(?:\s*;|\s*$)/i.test(req.headers.get('content-type')??''))return answer(415)
  let raw
  try{raw=await readBounded(req)}catch{return answer(400)}
  if(!raw)return answer(413)
  try{if(!await validate(raw,parsed,secret))return answer(401)}catch{return answer(503)}
  let event
  try{event=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))}catch{return answer(400)}
  const isSimulation=/^ntfsimevt_[a-z0-9]{26}$/.test(event?.event_id??'')
  const isPlatform=/^evt_[a-z0-9]{26}$/.test(event?.event_id??'')
  if((!isPlatform&&!isSimulation)||(isSimulation&&!/^ntfsimntf_[a-z0-9]{26}$/.test(event.notification_id??''))||
   (isPlatform&&typeof event.notification_id==='string'&&event.notification_id.startsWith('ntfsim'))||
   typeof event.event_type!=='string'||
   typeof event.occurred_at!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/.test(event.occurred_at)||
   !Number.isFinite(Date.parse(event.occurred_at)))return answer(400)
  if(!TYPES.has(event.event_type))return answer(200)
  const prefix=event.event_type.split('.')[0]
  const pattern=prefix==='transaction'?/^txn_[a-z0-9]{26}$/:prefix==='subscription'?/^sub_[a-z0-9]{26}$/:/^adj_[a-z0-9]{26}$/
  if(!pattern.test(event.data?.id??''))return answer(400)
  try{
   const sink=isSimulation?recordSimulationEvent:recordEvent
   if(typeof sink!=='function')return answer(503)
   const result=await sink({p_event_id:event.event_id,p_event_type:event.event_type,p_occurred_at:event.occurred_at,p_object_id:event.data.id})
   return answer(['recorded','duplicate'].includes(result)?200:503)
  }catch{return answer(503)}
 }
}
