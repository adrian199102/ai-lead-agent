import test from 'node:test'
import assert from 'node:assert/strict'
import {assessCustomerReadiness} from '../src/services/customerReadiness.js'
const cases=[
 [{state:{budget:'PHP 50000',timeline:'three months'}},'constraints_recorded','undetermined'],
 [{result:{budget:'PHP 50000'}},'partial','undetermined'],
 [{message:"I'm ready to proceed."},'unknown','expressed_interest'],
 [{message:"I'm not ready to proceed."},'unknown','undetermined'],
 [{message:"If I'm ready to proceed, what happens?"},'unknown','undetermined'],
 [{message:'We want to proceed.',result:{denied:true,budget:'5000'}},'unknown','undetermined'],
 [{message:'We want to proceed.',result:{fallback:true}},'unknown','undetermined'],
 [{message:'We want to proceed.',result:{requiresHumanReview:true}},'unknown','undetermined'],
 [{result:{intent:'purchase_ready'}},'unknown','undetermined'],
 [{message:'We want to proceed.',state:{budget:'PHP 50000',timeline:'three months'}},'constraints_recorded','expressed_interest']
]
for(const [i,[input,qualification,readiness]] of cases.entries()) test('readiness scenario '+i,()=>{const r=assessCustomerReadiness(input);assert.equal(r.qualification,qualification);assert.equal(r.readiness,readiness)})
