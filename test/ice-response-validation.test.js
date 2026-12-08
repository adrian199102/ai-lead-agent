import test from 'node:test'
import assert from 'node:assert/strict'
import {validateAssistantReply,conversationAgent} from '../src/agents/conversationAgent.js'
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
