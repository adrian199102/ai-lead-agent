// Exact HTTPS origins only; no wildcard, credentials, paths, query or fragment.
export function normalizeWidgetOrigin(value: unknown): string | null {
 if(typeof value!=='string'||value.length>512||value!==value.trim()||/[\\\s]/u.test(value))return null;
 if(!/^https:\/\/[^/?#]+\/?$/i.test(value))return null;
 try {
  const u=new URL(value);
  if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash||u.hostname.includes('*')||u.hostname.endsWith('.')||u.hostname==='localhost'||!u.hostname.includes('.')||u.hostname.startsWith('[')||/^\d+(?:\.\d+){3}$/.test(u.hostname))return null;
  const labels=u.hostname.split('.');
  if(u.hostname.length>253||labels.some(label=>! /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)))return null;
  if(u.port==='0'||u.origin.length>512)return null;
  return u.origin;
 }catch{return null}
}
export function widgetFrameAncestors(values: unknown) {
 if(!Array.isArray(values)||values.length>20)return "frame-ancestors 'none'";
 const origins=values.map(normalizeWidgetOrigin);
 if(origins.some(x=>!x)||!origins.length)return "frame-ancestors 'none'";
 return 'frame-ancestors '+[...new Set(origins)].join(' ');
}

// Persist only canonical origins, with the same input cap as the SQL setter.
export function normalizeWidgetOrigins(values: unknown): string[] | null {
 if(!Array.isArray(values)||values.length>20)return null;
 const normalized=values.map(normalizeWidgetOrigin);
 if(normalized.some(x=>x===null))return null;
 return [...new Set(normalized.filter((x): x is string => x !== null))].sort();
}
