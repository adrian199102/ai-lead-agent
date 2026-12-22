// One shared provider configuration for ICE, lead extraction and usage reporting.
export const SALES_MODEL = 'gpt-6-luna'
export const completionOptions = Object.freeze({timeout:10000,maxRetries:0})
export function completionSettings(model=SALES_MODEL) {
  return {
    model, max_completion_tokens:500, response_format:{type:'json_object'},
    ...(model===SALES_MODEL ? {reasoning_effort:'none'} : {})
  }
}
