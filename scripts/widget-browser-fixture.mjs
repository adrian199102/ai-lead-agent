import https from 'node:https';
import {readFileSync} from 'node:fs';
const origin=process.env.QA_WIDGET_ORIGIN,id=process.env.QA_WIDGET_ID;
if(process.env.QA_CONFIRM!=='isolated-preview-only'||typeof origin!=='string'||!/^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(origin)||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id??''))throw new Error('Explicit isolated preview configuration required');
const key=readFileSync(process.env.QA_TLS_KEY_FILE),cert=readFileSync(process.env.QA_TLS_CERT_FILE);
for(const port of [8443,8444]){
 const server=https.createServer({key,cert},(req,res)=>{
  if(req.headers.host!=='widget-qa.example.test:'+port||req.url!=='/'){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src "+origin+"; frame-src "+origin+"; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"});
  res.end('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Isolated widget QA</title><body><h1>Isolated widget QA — port '+port+'</h1><p>No customer data or chat submissions.</p><a href="'+origin+'/chat/'+id+'" target="_blank" rel="noopener noreferrer">Hosted chat fallback</a><script async src="'+origin+'/widget-preview/bootstrap.js" data-widget-id="'+id+'"></script></body></html>');
 });
 server.listen(port,'127.0.0.1',()=>console.log('QA fixture listening on loopback port '+port));
}
