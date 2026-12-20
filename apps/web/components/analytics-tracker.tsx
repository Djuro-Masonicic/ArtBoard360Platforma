'use client';
import {useEffect} from 'react';
import {usePathname,useSearchParams} from 'next/navigation';
import {analyticsPage} from '@/lib/analytics';
import {analyticsAllowed,COOKIE_CONSENT_EVENT} from '@/lib/cookie-consent';
export function AnalyticsTracker({enabled,excluded}:{enabled:boolean;excluded:boolean}){
 const pathname=usePathname(),collection=!!useSearchParams().get('collection');
 useEffect(()=>{
  if(!enabled||excluded)return;
  let lastPage='',lastView=0;
  const send=(page:string)=>{
   if(document.visibilityState!=='visible'||!analyticsAllowed(document.cookie))return;
   try{
    // Tab-local, opt-in identifiers. No cookie/localStorage/fingerprint/IP.
    const key='artboard_analytics_tab_v1',previous=JSON.parse(sessionStorage.getItem(key)||'null');
    const now=Date.now(),visitorId=previous?.visitorId || crypto.randomUUID();
    const sessionId=previous?.at && now-previous.at<1800000?previous.sessionId:crypto.randomUUID();
    sessionStorage.setItem(key,JSON.stringify({visitorId,sessionId,at:now}));
    void fetch('/api/analytics/page',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:crypto.randomUUID(),visitorId,sessionId,page}),credentials:'same-origin',keepalive:true}).catch(()=>{});
   }catch{/* storage/network refusal disables measurement, not navigation */}
  };
  const route=()=>{if(!analyticsAllowed(document.cookie)){try{sessionStorage.removeItem('artboard_analytics_tab_v1')}catch{}return}const page=analyticsPage(pathname,collection);if(page&&lastPage!==pathname&&document.visibilityState==='visible'){lastPage=pathname;send(page)}};
  const view=()=>{if(analyticsPage(pathname)&&Date.now()-lastView>1000){lastView=Date.now();send('artwork')}};
  const consent=()=>{lastPage='';route()};
  route();document.addEventListener('visibilitychange',route);window.addEventListener(COOKIE_CONSENT_EVENT,consent);window.addEventListener('artboard:artwork-view',view);
  return()=>{document.removeEventListener('visibilitychange',route);window.removeEventListener(COOKIE_CONSENT_EVENT,consent);window.removeEventListener('artboard:artwork-view',view)};
 },[pathname,collection,enabled,excluded]);return null;
}
