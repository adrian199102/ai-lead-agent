import { SALES_MODEL } from './salesModel.js'
// o200k_base is a local proxy for Luna pending hosted usage calibration; provider framing is not a certified upper bound.
const supportedModels=new Set([SALES_MODEL,'gpt-4.1-mini','gpt-4.1-mini-2025-04-14'])
let encoderPromise
async function loadEncoder(){
  encoderPromise??=Promise.all([import('js-tiktoken/lite'),import('js-tiktoken/ranks/o200k_base')]).then(([{Tiktoken},ranks])=>new Tiktoken(ranks.default))
  return encoderPromise
}
export async function estimateTokenReservation(request,{getEncoder=loadEncoder}={}){
  const fallback=Buffer.byteLength(JSON.stringify(request),'utf8')+256+request.max_completion_tokens
  if(!supportedModels.has(request.model)) return fallback
  try {
    const encoder=await getEncoder()
    // Encode the serialized request, including role labels and JSON mode.
    // Treat special-token-looking user text as ordinary text.
    const count=encoder.encode(JSON.stringify(request),[],[]).length
    if(!Number.isSafeInteger(count)||count<=0) return fallback
    return Math.min(fallback,Math.ceil(count*1.25)+256+request.max_completion_tokens)
  } catch {
    return fallback
  }
}
