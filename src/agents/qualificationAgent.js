import { completionSettings, completionOptions } from '../services/salesModel.js'
export function normalizeBudget(value) {
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed ? trimmed.slice(0, 200) : null
  }
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return String(value)
  }
  return null
}

// Same messages used by the reservation estimator and the actual provider call.
export function qualificationMessages(message) {
 return [
      {
        role: 'system',
        content: 'Extract budget and timeline from the lead message. Budget may be a customer-selected range (e.g. USD $5,000–$14,999 or PHP ₱5,000–₱14,999) rather than an exact amount; preserve the range verbatim and never invent a precise number. Return a JSON object with keys budget and timeline. Use null for information not provided. Never invent details.'
      },
      { role: 'user', content: message }
    ]
}
export function estimateQualificationReservation(message) {
 const messages=qualificationMessages(message)
 // Conservative UTF-8 byte estimate plus framing allowance and full completion cap.
 // This is a reservation estimate, not a provider invoice or a hard dollar ceiling.
 return messages.reduce((sum,item)=>sum+Buffer.byteLength(item.role,'utf8')+Buffer.byteLength(item.content,'utf8'),128)+completionSettings().max_completion_tokens
}

export async function qualificationAgent(message, {client,onUsage} = {}) {
  // The selected budget band is supplied explicitly by the customer-facing form.
  // Preserve it as a category, not a falsely precise numeric amount.
  const explicitBand = message.match(/my estimated budget range is ((?:USD|EUR|GBP|PHP|SGD|AUD|CAD|JPY|INR) (?:Below )?[^.\\n]+?)(?=\\.(?:\\s|$)|$)/i)
  const selectedBudget = explicitBand ? explicitBand[1] : null
  // Import the live provider only when the real agent runs. Tests inject a mock
  // extractor and must not require production credentials during module load.
  const openai = client ?? (await import('../services/openai.js')).default
  const completion = await openai.chat.completions.create({
    ...completionSettings(),
    messages: qualificationMessages(message),
  }, completionOptions)
  if(onUsage)onUsage(completion.usage??null)
  if (completion.choices[0]?.finish_reason !== 'stop') throw new Error('Incomplete extraction')

  const raw = completion.choices[0]?.message?.content
  if (!raw) throw new Error('AI returned an empty response')
  const parsed = JSON.parse(raw)
  return {
    budget: selectedBudget || normalizeBudget(parsed.budget),
    timeline: typeof parsed.timeline === 'string' ? parsed.timeline.slice(0, 200) : null
  }
}
