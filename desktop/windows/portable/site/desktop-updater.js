(() => {
 "use strict";
 if(!window.ipc)return;
 const lastKey="hadithDesktop:update-last-attempt", offerKey="hadithDesktop:update-known-offer";
 const day=24*60*60*1000;
 const trigger=document.createElement("button"),panel=document.createElement("aside");
 trigger.type="button";trigger.id="desktop-update-open";trigger.className="desk-dl-button";trigger.textContent="Check for Updates";
 trigger.style.position="relative";
 const badge=document.createElement("span");
 badge.className="desktop-update-badge";badge.hidden=true;badge.setAttribute("aria-hidden","true");
 badge.style.cssText="position:absolute;inset-inline-end:3px;inset-block-start:3px;width:7px;height:7px;border-radius:50%;background:var(--accent,#9f6317);pointer-events:none";
 trigger.append(badge);
 panel.id="desktop-updater-panel";panel.hidden=true;panel.setAttribute("aria-label","Application updates");
 panel.className="desktop-update-surface";
 const status=document.createElement("p"), version=document.createElement("small");
 status.setAttribute("role","status");
 const title=document.createElement("strong");title.textContent="Application updates";
 const controls=document.createElement("div");controls.style.cssText="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px";
 const make=(label,action)=>{
   const b=document.createElement("button");b.type="button";b.className="pill";b.textContent=label;
   b.addEventListener("click",e=>{if(e.isTrusted)action(e);});return b;
 };
 const request=action=>window.ipc.postMessage(JSON.stringify({action}));
 let lastMemory=0, offerMemory=null, current=null, latest=null, pending=0, busy=false;
 const isVersion=x=>typeof x==="string" && /^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(x);
 const newer=(a,b)=>isVersion(a)&&isVersion(b)&&(()=>{const x=a.split(".").map(Number),y=b.split(".").map(Number),i=x.findIndex((n,k)=>n!==y[k]);return i!==-1&&x[i]>y[i];})();
 const last=()=>{try{return Math.max(lastMemory,+localStorage.getItem(lastKey)||0);}catch{return lastMemory;}};
 const stamp=now=>{lastMemory=now;try{localStorage.setItem(lastKey,String(now));}catch{}};
 const getOffer=()=>{try{return JSON.parse(localStorage.getItem(offerKey)||"null")||offerMemory;}catch{return offerMemory;}};
 const setOffer=o=>{
   offerMemory=o;
   try{
     if(o){const encoded=JSON.stringify(o);if(localStorage.getItem(offerKey)!==encoded)localStorage.setItem(offerKey,encoded);}
     else if(localStorage.getItem(offerKey))localStorage.removeItem(offerKey);
   }catch{}
 };
 function showBadge(){
   const o=getOffer();
   const available=!!(o&&o.current===current&&newer(o.version,current));
   badge.hidden=!available;
   trigger.setAttribute("aria-label",available?"Check for Updates. Update "+o.version+" available.":"Check for Updates");
   trigger.title=available?"Update "+o.version+" available":"";
 }
 function startCheck(manual=false){
   if(pending || ["checking","installing"].includes(latest?.phase))return;
   const now=Date.now(), when=last();
   if(!manual&&when<=now&&now-when<day)return;
   stamp(now);pending=now;
   status.textContent="Checking for updates.";check.disabled=true;install.hidden=true;
   request("check-desktop-update");
   setTimeout(refresh,120);
 }
 function daily(){
   if(navigator.locks?.request){
     navigator.locks.request("hadithDesktop:dailyUpdate",{ifAvailable:true},lock=>{if(lock)startCheck(false);}).catch(()=>startCheck(false));
   }else startCheck(false);
 }
 const check=make("Check again",()=>startCheck(true)), install=make("Download and install",()=>{
   if(pending||latest?.phase!=="available")return;
   if(!window.confirm("Install the signed update and reopen Hadith.to Desktop? Downloads and notes stay on this PC."))return;
   install.disabled=true;
   request("install-desktop-update");
 });
 const close=make("Close",()=>{panel.hidden=true;trigger.focus();});
 install.hidden=true;controls.append(install,check,close);panel.append(title,status,version,controls);
 async function refresh(force=false){
   if((!force&&panel.hidden&&!pending)||busy)return;
   busy=true;
   try{
     const r=await fetch("/desktop-update-state.json",{cache:"no-store"});if(!r.ok)throw Error();
     const s=await r.json();current=isVersion(s.current)?s.current:current;
     if(pending && (Date.now()-pending<200 || s.phase==="idle" || s.phase==="checking")){
       if(Date.now()-pending<120000){showBadge();return;}
       pending=0;
     }else if(pending)pending=0;
     latest=s;
     if(s.phase==="available"&&newer(s.version,current))setOffer({current,version:s.version});
     else if(s.phase==="current"||(getOffer()&&getOffer().current!==current))setOffer(null);
     showBadge();
     status.textContent=s.message;
     version.textContent="Installed version "+s.current+(s.version?" · Update "+s.version:"");
     check.disabled=["checking","installing"].includes(s.phase);
     install.hidden=s.phase!=="available";
     install.disabled=s.phase!=="available";
     if(force&&s.phase==="idle"&&s.message){panel.hidden=false;}
   }catch{
     if(pending&&Date.now()-pending>=120000){pending=0;check.disabled=false;}
     if(!panel.hidden)status.textContent="Updates could not be checked.";
   }finally{busy=false;}
 }
 trigger.addEventListener("click",e=>{
   if(!e.isTrusted)return;
   panel.hidden=false;
   if(latest?.phase!=="available")startCheck(true);
   refresh();close.focus();
 });
 function place(){
   const side=document.querySelector("#side");
   const top=document.querySelector("#top .right");
   const parent=side&&!side.hidden&&side.getBoundingClientRect().width>5?side:top;
   if(parent&&trigger.parentNode!==parent)parent.append(trigger);
   if(!panel.isConnected)document.body.append(panel);
 }
 function init(){
    place();
    refresh(true).finally(daily);
    let queued=false;
    new MutationObserver(()=>{if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;place();});}}).observe(document.body,{subtree:true,childList:true});
    window.addEventListener("resize",place);
    window.addEventListener("focus",daily);
    window.addEventListener("storage",e=>{if(e.key===offerKey){offerMemory=null;showBadge();}});
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)daily();});
    setInterval(refresh,500);
    setInterval(daily,60000);
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
