const trialLabels:Record<string,string>={not_started:'Not started',trialing:'Trial recorded',expired:'Expired',unverified:'Trial evidence unverified'}
const budgetLabels:Record<string,string>={not_configured:'Not configured',disabled:'Disabled',configured:'Configured (diagnostic)',exhausted:'Reservation limit reached',usage_review_required:'Usage review required'}
const paymentLabels:Record<string,string>={no_payment:'No verified payment',subscription_unverified:'Subscription evidence requires verification',renewal_unverified:'Renewal evidence requires verification',adjustment_hold:'Adjustment hold',adjustment_review_required:'Adjustment review required',event_review_required:'New event requires review',payment_covered_candidate:'Sandbox coverage evidence verified'}
function label(mapping:Record<string,string>,key:unknown){
 return typeof key==='string'&&Object.prototype.hasOwnProperty.call(mapping,key)?mapping[key]:null
}
function amount(value:unknown){return typeof value==='string'&&/^\d{1,19}$/.test(value)?value:null}
export default function SandboxBillingStatus({value}:{value:unknown}){
 const v=value&&typeof value==='object'?value as Record<string,unknown>:null
 const trial=label(trialLabels,v?.trial_status),budget=label(budgetLabels,v?.budget_status),payment=label(paymentLabels,v?.sandbox_payment_status)
 const valid=v?.access_granted===false&&trial&&budget&&payment
 const tokens=amount(v?.reserved_tokens),limit=amount(v?.token_limit),calls=amount(v?.reserved_calls),callLimit=amount(v?.model_call_limit)
 return <section className="mt-6 border-t pt-5">
  <h2 className="font-semibold">Workspace billing status</h2>
  <p className="mt-2 text-sm text-slate-600">Sandbox evidence and estimated reservations only. This does not activate a plan or restrict access.</p>
  {!valid?<p role="status" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Billing status unavailable.</p>:<dl className="mt-4 space-y-3 text-sm">
   <div className="flex justify-between gap-4"><dt className="text-slate-600">Trial record</dt><dd className="text-right font-medium">{trial}</dd></div>
   <div className="flex justify-between gap-4"><dt className="text-slate-600">Usage budget</dt><dd className="text-right font-medium">{budget}</dd></div>
   {tokens!==null&&limit!==null&&<div className="flex justify-between gap-4"><dt className="text-slate-600">Reserved tokens</dt><dd className="text-right font-medium">{tokens} / {limit}</dd></div>}
   {calls!==null&&callLimit!==null&&<div className="flex justify-between gap-4"><dt className="text-slate-600">Reserved model calls</dt><dd className="text-right font-medium">{calls} / {callLimit}</dd></div>}
   <div className="flex justify-between gap-4"><dt className="text-slate-600">Sandbox payment evidence</dt><dd className="text-right font-medium">{payment}</dd></div>
  </dl>}
 </section>
}
