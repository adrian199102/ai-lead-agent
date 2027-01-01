'use client'
import { useEffect, useState } from 'react'
import { LayoutDashboard, Users, MessagesSquare, Settings, ChartNoAxesCombined, ClipboardCheck, ChevronDown, BriefcaseBusiness, ListChecks, CalendarClock, Globe } from 'lucide-react'

const items = [
 {id:'overview',label:'Overview',Icon:LayoutDashboard},
 {id:'leads',label:'Leads',Icon:Users},
 {id:'business-knowledge',label:'Business Knowledge',Icon:Settings},
 {id:'conversations',label:'Conversations',Icon:MessagesSquare},
 {id:'ice-monitoring',label:'Intelligent Conversation Engine',Icon:MessagesSquare},
 {id:'website-chat',label:'Website Chat',Icon:Globe},
 {id:'sales-monitoring',label:'Sales Intelligence',Icon:ChartNoAxesCombined},
 {id:'sales-performance',label:'Sales Performance',Icon:ChartNoAxesCombined},
 {id:'sales-outcomes',label:'Conversion Management',Icon:ClipboardCheck},
 {id:'human-follow-ups',label:'Follow-up Management',Icon:CalendarClock},
 {id:'human-reviews',label:'Qualification Review',Icon:ClipboardCheck},
]
export function DashboardNav({hasWorkspace,showIce=false,showSalesOutcomes=false,showSalesMonitoring=false}:{hasWorkspace:boolean;showIce?:boolean;showSalesOutcomes?:boolean;showSalesMonitoring?:boolean}) {
 const [active,setActive]=useState('overview')
 const [salesOpen,setSalesOpen]=useState(true)
 const [leadManagementOpen,setLeadManagementOpen]=useState(true)
 const leadManagementIds=['human-follow-ups','human-reviews']
 const salesIds=['sales-monitoring','sales-performance','sales-outcomes']
 const visible=items.filter(i=>(hasWorkspace||i.id==='overview')&&(i.id!=='ice-monitoring'||showIce)&&(i.id!=='sales-monitoring'||showSalesMonitoring)&&(!['sales-performance','sales-outcomes'].includes(i.id)||showSalesOutcomes))
 const salesItems=visible.filter(i=>salesIds.includes(i.id))
 const leadManagementItems=visible.filter(i=>leadManagementIds.includes(i.id))
 useEffect(()=>{
  let frame=0
  const update=()=>{
   const sections=items.filter(i=>i.id!=='overview').map(i=>({id:i.id,top:document.getElementById(i.id)?.getBoundingClientRect().top})).filter((i):i is {id:string;top:number}=>typeof i.top==='number').sort((a,b)=>a.top-b.top)
   const current=sections.filter(i=>i.top<=Math.min(100,window.innerHeight/4)) .slice(-1)[0]
   const bottom=window.scrollY>0 && window.scrollY+window.innerHeight>=document.documentElement.scrollHeight-2
   setActive(bottom&&sections.length?sections[sections.length-1].id:current?.id||'overview')
  }
  const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(update)}
  const hash=()=>{const id=window.location.hash.slice(1);if(items.some(i=>i.id===id)&&document.getElementById(id))setActive(id);schedule()}
  hash()
  window.addEventListener('scroll',schedule,{passive:true})
  window.addEventListener('resize',schedule)
  window.addEventListener('hashchange',hash)
  const observer=new ResizeObserver(schedule)
  observer.observe(document.documentElement)
  return()=>{cancelAnimationFrame(frame);observer.disconnect();window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);window.removeEventListener('hashchange',hash)}
 },[hasWorkspace,showIce,showSalesOutcomes,showSalesMonitoring])
 const link=({id,label,Icon}:typeof items[number],nested=false)=><a key={id} href={'#'+id} onClick={()=>setActive(id)} aria-current={active===id?'location':undefined} className={'flex items-center gap-3 rounded-xl p-3 '+(nested?'text-xs ':'')+(active===id?'bg-indigo-50 font-semibold text-indigo-700 hover:bg-indigo-100':'text-slate-500 hover:bg-slate-50 hover:text-indigo-700')}><Icon size={nested?16:18}/>{label}</a>
 return <nav aria-label="Dashboard sections" className="mt-12 space-y-3 text-sm">{visible.map(i=>salesIds.includes(i.id)?i.id===salesItems[0]?.id?<div key="sales"><button type="button" aria-expanded={salesOpen} aria-controls="sales-nav" onClick={()=>setSalesOpen(v=>!v)} className={'flex w-full items-center gap-3 rounded-xl p-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 '+(salesIds.includes(active)?'font-semibold text-indigo-700 hover:bg-indigo-50':'text-slate-500 hover:bg-slate-50 hover:text-indigo-700')}><BriefcaseBusiness size={18}/><span className="flex-1">Sales</span><ChevronDown size={16} className={salesOpen?'':'-rotate-90'}/></button><div id="sales-nav" hidden={!salesOpen} className="ml-5 border-l pl-2">{salesItems.map(s=>link(s,true))}</div></div>:null:leadManagementIds.includes(i.id)?i.id===leadManagementItems[0]?.id?<div key="lead-management"><button type="button" aria-expanded={leadManagementOpen} aria-controls="lead-management-nav" onClick={()=>setLeadManagementOpen(v=>!v)} className={'flex w-full items-center gap-3 rounded-xl p-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 '+(leadManagementIds.includes(active)?'font-semibold text-indigo-700 hover:bg-indigo-50':'text-slate-500 hover:bg-slate-50 hover:text-indigo-700')}><ListChecks size={18}/><span className="flex-1">Lead Management</span><ChevronDown size={16} className={leadManagementOpen?'':'-rotate-90'}/></button><div id="lead-management-nav" hidden={!leadManagementOpen} className="ml-5 border-l pl-2">{leadManagementItems.map(s=>link(s,true))}</div></div>:null:link(i))}</nav>
}
