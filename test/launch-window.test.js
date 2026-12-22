import test from 'node:test'
import assert from 'node:assert/strict'
import {conversationAgent,validateAssistantReply} from '../src/agents/conversationAgent.js'

const message='A welcome email. Our budget is PHP 150,000 and we want to launch within 30 days.'
const question='Is the 30-day target for the launch date?'
const history=[{direction:'inbound',message:'We use Salesforce and need automated email follow-ups for new leads.'},{direction:'outbound',message:'What would you like the follow-ups to do?'}]
test('volunteered launch window preserves productive qualification and grounded response',async()=>{
  for(const prefix of ['','I cannot confirm delivery feasibility. ']){
    const content=JSON.stringify({reply:prefix+question,productive:true,requiresHumanReview:false,budget:'PHP 150,000',timeline:'within 30 days'})
    const client={chat:{completions:{create:async()=>({choices:[{finish_reason:'stop',message:{content}}]})}}}
    const result=await conversationAgent({message,history},{client,assessQuality:true})
    assert.equal(result.productive,true)
    assert.equal(result.budget,'PHP 150,000')
    assert.equal(result.timeline,'within 30 days')
    assert.equal(result.reply,prefix.trim()||'Your launch target is within 30 days. Delivery feasibility still needs to be checked.')
  }
})
test('prior inbound timing is known but kickoff, ambiguous dates and new requirements stay distinct',()=>{
  const prior=[...history,{direction:'inbound',message}]
  assert.equal(validateAssistantReply('Thanks. '+question,prior,'We use Salesforce.'),'Thanks.')
  for(const phrase of ['We have 30 days.','We start within 30 days.','Can we launch within 30 days?','We might launch within 30 days.','Our launch date changed.']){
    assert.equal(validateAssistantReply(question,phrase.includes('changed')?prior:history,phrase),question)
  }
  for(const q of ['Is the 30-day launch date flexible?','What should trigger the welcome email?','Is the 60-day target for the launch date?']){
    assert.equal(validateAssistantReply(q,history,message),q)
  }
})
