import test from 'node:test'
import assert from 'node:assert/strict'
import { selectSalesAction } from '../src/services/salesDecision.js'

const cases=[
 ['guardrail denial overrides intent',{result:{denied:true,requiresHumanReview:true,intent:'recommendation'}},'defer','guardrail_denial'],
 ['fallback',{result:{fallback:true}},'clarify','model_fallback'],
 ['unproductive',{result:{productive:false,intent:'budget'}},'clarify','unproductive_input'],
 ['human review overrides recommendation',{result:{requiresHumanReview:true,intent:'recommendation'}},'human_review','review_requested'],
 ['summary with incomplete constraints',{result:{intent:'requirements_summary'}},'summarize','summary_requested'],
 ['pricing question',{result:{intent:'pricing inquiry'}},'answer_inquiry','customer_question'],
 ['service question with complete constraints',{result:{intent:'service_inquiry'},state:{budget:'PHP 50000',timeline:'three months'}},'answer_inquiry','customer_question'],
 ['recommendation',{result:{intent:'solution-recommendation'}},'recommend_solution','recommendation_requested'],
 ['new budget and existing timeline',{result:{intent:'budget_update',budget:'PHP 50000'},state:{timeline:'three months'}},'review_requirements','constraints_recorded'],
 ['existing constraints',{result:{intent:'qualification'},state:{budget:'PHP 50000',timeline:'three months'}},'review_requirements','constraints_recorded'],
 ['missing timeline',{result:{intent:'budget',budget:'PHP 50000'}},'continue_qualification','constraints_incomplete'],
 ['blank constraints',{result:{intent:'qualification',budget:' ',timeline:''}},'continue_qualification','constraints_incomplete'],
 ['unknown intent',{result:{intent:'execute_payment'}},'discover_requirements','intent_unmapped'],
 ['empty input',{},'discover_requirements','intent_unmapped']
]
for(const [name,input,action,reason] of cases) test(name,()=>assert.deepEqual(selectSalesAction(input),{action,reason}))
