import {attachFrame} from './frame-controller.mjs';
import {createFrameSession} from './frame-session.mjs';

export function startFrame(hostWindow,doc){
 const status=doc.getElementById('widget-status'),button=doc.getElementById('widget-close'),config=doc.getElementById('widget-config');
 if(!status||!button||!config)return null;
 let controller,session,disposed=false,container;
 try{
  const {widgetId,allowedOrigins,inline}=JSON.parse(config.textContent);
  // Inline frames rely on the server's exact frame-ancestors policy. No parent messaging.
  if(inline===true){
   if(hostWindow.parent===hostWindow){
    status.textContent='Embedding unavailable';
    return null;
   }
   button.remove();
   session=createFrameSession(widgetId);
   container=doc.createElement('section');
   status.after(container);
   mountChat(doc,container,status,session,()=>disposed);
   hostWindow.addEventListener('pagehide',dispose,{once:true});
   return {dispose};
  }
  controller=attachFrame({hostWindow,widgetId,allowedOrigins,onReady(){
   button.disabled=false;
   controller.resize(480);
   session=createFrameSession(widgetId);
   container=doc.createElement('section');
   status.after(container);
   mountChat(doc,container,status,session,()=>disposed);
  }});
 }catch{}
 if(!controller){status.textContent='Embedding unavailable';return null;}
 function close(){controller.close();dispose();}
 function dispose(){
  disposed=true;session?.dispose();container?.remove();controller?.dispose();
  button.removeEventListener('click',close);hostWindow.removeEventListener('pagehide',dispose);
 }
 button.addEventListener('click',close);hostWindow.addEventListener('pagehide',dispose,{once:true});
 return {dispose};
}

export function mountChat(doc,root,status,session,closed){
 function add(parent,tag,text=''){
  const el=doc.createElement(tag);
  el.textContent=text;
  parent.append(el);
  return el;
 }
 function control(type,label){
  const wrap=add(root,'label',label+' ');
  const input=add(wrap,'input');
  input.type=type;
  input.required=true;
  add(root,'br');
  return input;
 }
 status.textContent='Your messages may be reviewed by a person.';
 const method=add(add(root,'label','Preferred contact method '),'select');
 add(method,'option','Email').value='email';
 add(method,'option','Phone').value='phone';
 add(root,'br');
 const contact=control('email','Contact details');
 contact.maxLength=254;
 function update(){
  contact.type=method.value==='phone'?'tel':'email';
  contact.value='';
  contact.placeholder=contact.type==='tel'?'+639171234567':'name@example.com';
 }
 update();method.onchange=update;
 const consent=control('checkbox','I agree to share my messages for lead qualification and follow-up.');
 const permission=control('checkbox','I agree to be contacted about this inquiry. This does not subscribe me to marketing messages.');
 const start=add(root,'button','Start chat');
 start.type='button';
 start.onclick=async()=>{
  if(start.disabled||closed())return;
  if(!contact.value.trim()||!contact.checkValidity()||!permission.checked||!consent.checked){
   status.textContent='Enter your contact details and confirm both permissions.';return;
  }
  const controls=[method,contact,consent,permission,start];
  controls.forEach(el=>el.disabled=true);
  status.textContent='Connecting…';
  try{
   await session.start({method:method.value,contact:contact.value,consent:consent.checked,contactConsent:permission.checked});
  }catch{
   if(closed())return;
   controls.forEach(el=>el.disabled=false);
   status.textContent='Check your email or international phone number and try again, or use the Direct Chat Link.';
   return;
  }
  if(closed())return;
  root.replaceChildren();
  status.textContent='How can we help you?';
  const log=add(root,'div');
  log.setAttribute('role','log');
  log.setAttribute('aria-label','Conversation');
  const message=add(add(root,'label','Your message '),'textarea');
  message.maxLength=4000;
  function bubble(visitor,text,when){
  const item=add(log,'article');
  item.className=visitor?'visitor':'assistant';
  item.setAttribute('aria-label',visitor?'You':'Assistant');
  add(item,'p',text);
  const stamp=add(item,'time',when.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'}));
  stamp.dateTime=when.toISOString();
  log.scrollTop=log.scrollHeight;
 }
 let sentAt;
 const send=add(root,'button','Send message');
  send.type='button';
  message.focus();
  send.onclick=async()=>{
   if(closed()||send.disabled||!message.value.trim())return;
   message.readOnly=true;send.disabled=true;
   sentAt??=new Date();
   status.className='typing';
   status.textContent='Assistant is typing…';
   try{
    const reply=await session.send(message.value);
    if(closed())return;
    bubble(true,message.value.trim(),sentAt);
    bubble(false,reply,new Date());
    sentAt=undefined;
    message.value='';message.readOnly=false;
    status.textContent='';send.textContent='Send message';
   }catch{
    if(closed())return;
    status.textContent='Delivery unconfirmed. Retry this message or use the Direct Chat Link.';
    send.textContent='Retry message';
   }
   status.className='';
   send.disabled=false;
   if(message.readOnly)send.focus();else message.focus();
  };
 };
}
if(typeof window!=='undefined'&&typeof document!=='undefined')startFrame(window,document);
