import test from 'node:test'
import assert from 'node:assert/strict'
import {validateAssistantReply,conversationAgent,isClearlyUnproductive} from '../src/agents/conversationAgent.js'
const question='Could you tell me more about your marketing goals?'
const history=[{direction:'outbound',message:question}]
const alternative='I’m happy to continue. What else would you like to know?'
test('duplicate reply normalized',()=>assert.equal(validateAssistantReply(question.toUpperCase(),history,'Not yet'),alternative))
test('repeated question with new preamble',()=>assert.equal(validateAssistantReply('Thanks for sharing. '+question,history,'Not yet'),'Thanks for sharing.'))
test('summary exception',()=>assert.equal(validateAssistantReply(question,history,'Can you summarize?'),question))
test('unique reply preserved',()=>assert.equal(validateAssistantReply('Of course, we can continue here.',history,'Not yet'),'Of course, we can continue here.'))
test('inbound text not treated as assistant repetition',()=>assert.equal(validateAssistantReply(question,[{direction:'inbound',message:question}],'Hello'),question))
test('repetition preserves engagement and usage but records no progress',async()=>{
 const usage={prompt_tokens:100,completion_tokens:20}
 let calls=0
 const client={chat:{completions:{create:async()=>{calls++;return {usage,choices:[{finish_reason:'stop',message:{content:JSON.stringify({reply:question,productive:true,requiresHumanReview:false,budget:null,timeline:null})}}]}}}}}
 const result=await conversationAgent({message:'Not yet',history},{client,assessQuality:true})
 assert.equal(result.reply,alternative)
 assert.equal(result.productive,false)
 assert.equal(result.fallback,false)
 assert.deepEqual(result.usage,usage)
 assert.equal(calls,1)
})

test('paraphrased marketing goals question is suppressed',()=>assert.equal(validateAssistantReply('What are your main marketing objectives?',history,'Not sure'),alternative))
test('different qualification topic remains available',()=>assert.equal(validateAssistantReply('What is your estimated project budget?',history,'I want more leads'),'What is your estimated project budget?'))
test('paraphrased budget question is suppressed',()=>assert.equal(validateAssistantReply('What is your expected price range?',[{direction:'outbound',message:'What is your estimated project budget?'}],'Not sure'),alternative))

test('observed service preference paraphrase removed without discarding answer',()=>{
 const history=[{direction:'outbound',message:'Which of these areas are you most interested in exploring further?'}]
 const reply='I understand your budget is uncertain. Could you please share which specific service(s) you’re most interested in exploring?'
 assert.equal(validateAssistantReply(reply,history,'Not sure about budget'),'I understand your budget is uncertain.')
})
test('useful answer and explicit extraction survive question removal',async()=>{
 const client={chat:{completions:{create:async()=>({choices:[{finish_reason:'stop',message:{content:JSON.stringify({reply:'Segmentation can help retention. '+question,productive:true,requiresHumanReview:false,budget:'PHP 50,000',timeline:'within three months'})}}]})}}}
 const result=await conversationAgent({message:'My budget is PHP 50,000 and I want to start within three months.',history},{client,assessQuality:true})
 assert.equal(result.reply,'Segmentation can help retention.')
 assert.equal(result.productive,true)
 assert.equal(result.budget,'PHP 50,000')
 assert.equal(result.timeline,'within three months')
})

test('summary request carries latest intent and stored qualification with explicit feasibility constraints',async()=>{
 let request,calls=0
 const reply='Business: small retail business. Goal: customer retention. Budget: PHP 50,000. Target start: within three months. Pricing and feasibility are not confirmed.'
 const client={chat:{completions:{create:async r=>{request=r;calls++;return {choices:[{finish_reason:'stop',message:{content:JSON.stringify({reply,productive:true,requiresHumanReview:false,budget:null,timeline:null})}}]}}}}}
 const result=await conversationAgent({message:'Can you summarize my requirements so far?',history:[{direction:'inbound',message:'I run a small retail business and need help improving customer retention.'},{direction:'outbound',message:'Email automation can help retention.'}],state:{budget:'PHP 50,000',timeline:'within three months'},knowledge:['We provide email marketing automation.']},{client,assessQuality:true})
 const prompt=request.messages[0].content
 const context=JSON.parse(request.messages[1].content)
 assert.match(prompt,/budget fit, delivery feasibility/)
 assert.match(prompt,/list known customer needs, goals, budget and timeline/)
 assert.match(prompt,/do not repeat the prior service explanation or ask a question/)
 assert.match(prompt,/Distinguish target start from delivery date/)
 assert.match(prompt,/Never imply administrative write access/)
 assert.equal(context.message,'Can you summarize my requirements so far?')
 assert.deepEqual(context.state,{budget:'PHP 50,000',timeline:'within three months'})
 assert.deepEqual(context.approvedFacts,['We provide email marketing automation.'])
 assert.equal(result.reply,reply)
 assert.equal(result.budget,null)
 assert.equal(result.timeline,null)
 assert.equal(result.productive,true)
 assert.equal(calls,1)
})

const priorityHistory=[{direction:'outbound',message:"Do you have a particular area you'd like to start with or specific challenges you're facing?"}]
const priorityQuestion="Could you tell me which specific area you'd like to prioritize first?"
test('observed priority paraphrase suppressed without new constraints',()=>{
 assert.equal(validateAssistantReply('Thanks for clarifying. '+priorityQuestion,priorityHistory,'I am not sure yet'),'Thanks for clarifying.')
})
test('new explicit constraints permit revisiting service priority',()=>{
 assert.equal(validateAssistantReply(priorityQuestion,priorityHistory,'My budget is PHP 50,000 and I want to start within three months.'),priorityQuestion)
})
test('identical previously supplied constraint does not reopen priority question',()=>{
 const message='My budget is PHP 50,000.'
 assert.equal(validateAssistantReply(priorityQuestion,[{direction:'inbound',message},...priorityHistory],message),alternative)
})

test('live QA noise inputs override even an incorrectly productive model response',async()=>{
 const messages=['asdf qwer zxcv','qqq zzz xxx','blabla xyzxyz','zxcv asdf qqq']
 let calls=0
 const client={chat:{completions:{create:async()=>{calls++;return {choices:[{finish_reason:'stop',message:{content:JSON.stringify({reply:'CRM can help retention.',productive:true,requiresHumanReview:true,budget:'99999',timeline:'tomorrow'})}}]}}}}}
 for(const message of messages){
  assert.equal(isClearlyUnproductive(message),true)
  const result=await conversationAgent({message,history:[{direction:'inbound',message:'How can CRM help my business?'}]},{client,assessQuality:true})
  assert.equal(result.productive,false)
  assert.equal(result.requiresHumanReview,false)
  assert.equal(result.budget,null)
  assert.equal(result.timeline,null)
  assert.equal(result.fallback,false)
  assert.equal(result.reply,'Could you share what you would like help with?')
 }
 assert.equal(calls,4)
})
test('conservative noise detector preserves ambiguous, multilingual and legitimate short inputs',()=>{
 for(const message of ['CRM ERP','SMS API','yes','no','PHP 50000','Not sure yet','Hindi pa po','こんにちは','你好','CRM xxx','asdf','My name is Bla Bla','I need help with xyz']){
  assert.equal(isClearlyUnproductive(message),false,message)
 }
})

test('grounding guard qualifies observed unsupported feasibility and summary attribution',async()=>{
 const {validateGrounding}=await import('../src/agents/conversationAgent.js')
 const fit='Focusing on CRM implementation combined with email marketing automation could be a strong approach to improve customer retention effectively within your budget and timeline.'
 assert.match(validateGrounding(fit,'My budget is PHP 50,000.'),/subject to confirmation of pricing and scheduling/)
 assert.doesNotMatch(validateGrounding(fit,'My budget is PHP 50,000.'),/within your budget/)
 const summary='Your budget is PHP 50,000 and a starting timeline within three months. You are interested in CRM implementation combined with email marketing automation.'
 const corrected=validateGrounding(summary,'Can you summarize my requirements so far?')
 assert.match(corrected,/PHP 50,000/)
 assert.match(corrected,/within three months/)
 assert.match(corrected,/A potential option discussed is CRM implementation/)
 assert.equal(validateGrounding('Email automation can send personalized emails.','How can email automation help?'),'Email automation can send personalized emails.')
})

test('summary preserves exact explicit selections but not service inquiries',async()=>{
 const {validateGrounding}=await import('../src/agents/conversationAgent.js')
 const reply='You are interested in CRM implementation.'
 const input='Can you summarize my requirements?'
 for(const message of ['I want CRM implementation.','I prefer CRM implementation.','I am interested in CRM implementation.']){
  assert.equal(validateGrounding(reply,input,[{direction:'inbound',message}]),reply)
 }
 for(const message of ['How can CRM implementation help?','What would you recommend?']){
  assert.equal(validateGrounding(reply,input,[{direction:'inbound',message}]),'A potential option discussed is CRM implementation.')
 }
 assert.equal(validateGrounding(reply,input,[{direction:'outbound',message:'I want CRM implementation.'}]),'A potential option discussed is CRM implementation.')
})

test('summary does not confirm negated, exploratory or contradicted selections',async()=>{
 const {validateGrounding}=await import('../src/agents/conversationAgent.js')
 const reply='You are interested in CRM implementation.'
 const input='Can you summarize my requirements?'
 for(const messages of [["I don't want CRM implementation."],["I want to know more about CRM implementation."],["I want CRM implementation.","I no longer want CRM implementation."],["I want CRM implementation.","I changed my mind about CRM implementation."]]){
  assert.equal(validateGrounding(reply,input,messages.map(message=>({direction:'inbound',message}))),'A potential option discussed is CRM implementation.')
 }
})
