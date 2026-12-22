'use client'
import Script from 'next/script'
import { useRef,useState } from 'react'
import { beginQaCheckout,resumeQaCheckout } from './checkout-action'
type PaddleJs={Environment:{set:(env:'sandbox')=>void};Initialize:(options:{token:string;eventCallback:(event:{name?:string})=>void})=>void;Checkout:{open:(options:{transactionId:string})=>void}}
function paddle(){return (window as Window & {Paddle?:PaddleJs}).Paddle}
export default function SandboxCheckout({businessId,token}:{businessId:string;token:string}){
 const [ready,setReady]=useState(false)
 const [message,setMessage]=useState('Loading sandbox checkout…')
 const [started,setStarted]=useState(false)
 const initialized=useRef(false)
 const clicked=useRef(false)
 function initialize(){
  if(initialized.current)return
  try{
   const sdk=paddle()
   if(!sdk||!/^test_[a-z0-9]+$/i.test(token)||new URLSearchParams(window.location.search).has('_ptxn'))throw Error()
   sdk.Environment.set('sandbox')
   sdk.Initialize({token,eventCallback:event=>{
    if(event.name==='checkout.completed')setMessage('Sandbox checkout completed. Server-side payment verification is still required. No access has been granted.')
    if(event.name==='checkout.closed')setMessage(m=>m.startsWith('Sandbox checkout completed')?m:'Checkout closed. Reload this page to resume the existing unpaid checkout.')
    if(event.name==='checkout.error')setMessage('Checkout reported an error. Contact support before retrying.')
   }})
   initialized.current=true
   setReady(true)
   setMessage('Use Paddle sandbox test payment details only. No real payment or subscription access.')
  }catch{setMessage('Sandbox checkout unavailable. No checkout was created.')}
 }
 async function start(resume:boolean){
  if(!ready||clicked.current)return
  clicked.current=true
  setStarted(true)
  setMessage('Preparing sandbox checkout…')
  try{
   const result=await (resume?resumeQaCheckout(businessId):beginQaCheckout(businessId))
   if(result.status!=='created'&&result.status!=='resumed'){setMessage(result.status==='already_started'?'Checkout already initiated. Reload this page and choose Resume sandbox checkout.':'Checkout unavailable. Contact support before retrying.');return}
   const sdk=paddle()
   if(!sdk)throw Error()
   sdk.Checkout.open({transactionId:result.transactionId})
   setMessage('Sandbox checkout opened. Payment is not yet verified.')
  }catch{setMessage('Checkout unavailable. Contact support before retrying.')}
 }
 return <section className="mt-6 border-t pt-5">
  <h2 className="font-semibold">Sandbox checkout testing</h2>
  <Script src="https://cdn.paddle.com/paddle/v2/paddle.js" strategy="afterInteractive" onReady={initialize} onError={()=>{setReady(false);setMessage('Sandbox checkout unavailable. No checkout was created.')}}/>
  <p role="status" className="mt-2 text-sm text-slate-600">{message}</p>
  <button type="button" onClick={()=>start(false)} disabled={!ready||started} className="mt-4 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">Start sandbox checkout</button>
  <button type="button" onClick={()=>start(true)} disabled={!ready||started} className="ml-3 mt-4 rounded-xl border border-indigo-600 px-4 py-3 text-sm font-semibold text-indigo-700 disabled:opacity-50">Resume sandbox checkout</button>
 </section>
}
