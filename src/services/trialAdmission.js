// Staged Preview-only admission. Never infer a workspace from a browser token.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export function trialAdmissionScope(env) {
 const flag=env.BILLING_TRIAL_ADMISSION_ENABLED
 if(flag===undefined||flag===''||flag==='false') return null
 const business=env.BILLING_TRIAL_ADMISSION_QA_BUSINESS_ID
 if(flag!=='true'||env.VERCEL!=='1'||env.VERCEL_ENV!=='preview'||env.SUPABASE_URL!=='https://rrpglnllrdvculbslxnn.supabase.co'||env.ICE_GUARDRAILS_ENABLED!=='true'||typeof business!=='string'||!uuid.test(business)||business.toLowerCase()===env.PADDLE_SANDBOX_QA_BUSINESS_ID?.toLowerCase()) throw new Error('Invalid trial admission configuration')
 return business.toLowerCase()
}
export const matchesTrialScope=(scope,business)=>typeof scope==='string'&&typeof business==='string'&&scope===business.toLowerCase()
