(() => {
 "use strict";
 const language={ar:"Arabic",en:"English",ur:"Urdu"};
 const title={nawawi40:"Nawawi’s Forty Hadith",qudsi40:"Forty Hadith Qudsi",bukhari:"Bukhari · Revelation only (#1–7)"};
 const msg=document.createElement("button"), panel=document.createElement("aside"), current=document.createElement("button"), menu=document.createElement("div");
 let trackContext=null, trigger=null, generation=0, pendingPlay=null;
 const icon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m-4-4 4 4 4-4M5 17v3h14v-3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
 let installedAudioBooks=null;
 let exportWait=false, exportMessage="";
 const exportLabels={working:"Preparing MP3…",saved:"MP3 exported.",canceled:"Export canceled.","not-saved":"Download this recording before exporting.","needs-ffmpeg":"Shared-file export requires FFmpeg from WinGet (Gyan.FFmpeg) or Program Files. Individual MP3s do not.","file-exists":"That name already exists. Choose a different filename.","unsupported-location":"Choose an .mp3 outside the app’s downloads folder.",error:"Export failed. The original recording was not changed."};
 let data=[], state={phase:"idle",verified:[]}, selection="nawawi40", voice="en", tab="collection", timer=null;
 const make=(label,fn,disabled=false)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.onclick=fn;b.disabled=disabled;return b;};
 const el=(tag,str)=>{const n=document.createElement(tag);n.textContent=str;return n;};
 const send=(action,details={})=>{if(window.ipc)window.ipc.postMessage(JSON.stringify({action,...details}));else state={...state,phase:"error",error:"Downloads are available only inside Hadith.to Desktop."};setTimeout(refresh,150);};
 let indexPromise, timingPromise;
 const timingIndex=()=>timingPromise||=fetch('/offline-word-timings.json').then(r=>r.ok?r.json():null).then(x=>x?.version===1?x.tracks:null).catch(()=>null);
 async function timing(track,text){
   if(track?.lang!=="ar"||!crypto.subtle||typeof text!=="string")return null;
   try{
     const entry=(await timingIndex())?.[track.id];
     if(!Array.isArray(entry))return null;
     const [source,etag,bytes,sha,lengths,offsets]=entry;
     if(track.source!==source||track.etag!==etag||track.bytes!==bytes||!Array.isArray(offsets)||!Array.isArray(lengths)||offsets.length!==lengths.length||offsets.length>5000)return null;
     let last=-1,hits=0;
     for(const t of offsets){
       if(t===-1)continue;
       if(!Number.isFinite(t)||t<0||t<last||t>=3600||(track.e&&t>=track.e-track.s))return null;
       last=t;hits++;
     }
     if(!hits||hits*2<offsets.length)return null;
     // Native packs store running text. Only normalize whitespace and then recover the
     // exact source token boundaries; a difference in any other character disables timing.
     const flat=text.trim().replace(/\s+/gu," ");
     const got=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(flat))),b=>b.toString(16).padStart(2,"0")).join("");
     if(got!==sha)return null;
     let pos=0;
     const tokens=lengths.map((len,i)=>{
       if(!Number.isInteger(len)||len<1||pos+len>flat.length)throw Error("Invalid stored boundaries");
       const word={text:flat.slice(pos,pos+len)};
       pos+=len;
       if(i<lengths.length-1 && flat[pos++]!==" ")throw Error("Invalid stored separator");
       if(offsets[i]>=0)word.start=offsets[i];
       return word;
     });
     return pos===flat.length?tokens:null;
   }catch{return null;}
 }
 const audioIndex=()=>indexPromise||=(fetch('/allowed-downloads.json').then(r=>{
   if(!r.ok)throw Error('Audio inventory unavailable');
   return r.json();
 }).then(rows=>new Map(rows.map(t=>[t.id,t]))).catch(e=>{indexPromise=null;throw e;}));
 const readerAudio=Object.freeze({
   choose(opener,collection,number,accept,isCurrent,onlyLang=null){
     return toggleMenu(opener,[collection,number],"first",{accept,isCurrent,onlyLang});
   },
   async available(collection,numbers){
     const tracks=await audioIndex(), out=Object.create(null);
     for(const number of numbers){
       out[number]=Object.keys(language).filter(l=>{
         const t=tracks.get(collection+':'+l+':'+number);
         return t?.collection===collection && t.number===number && t.language===l && (!t.shared || Number(t.start_ms)>=0 && Number(t.end_ms)>Number(t.start_ms));
       });
     }
     return out;
   },
   timing,
   async saved(collection,number){
     const tracks=await audioIndex(), response=await fetch('/download-state.json',{cache:'no-store'});
     if(!response.ok)throw Error('Cannot check downloaded recordings');
     const verified=new Set((await response.json()).verified), saved={};
     for(const language of ['en','ar','ur']){
       const id=collection+':'+language+':'+number, track=tracks.get(id);
       if(!track||!verified.has(id)||track.collection!==collection||track.number!==String(number)||track.language!==language)continue;
       const s=track.shared?Number(track.start_ms)/1000:0,e=track.shared?Number(track.end_ms)/1000:0;
       if(track.shared&&(!Number.isFinite(s)||!Number.isFinite(e)||s<0||e<=s))continue;
       const path='/downloads-media/'+[collection,language,track.shared||String(number)].map(encodeURIComponent).join('/')+'.mp3';
       saved[language]={id,lang:language,path,s,e,source:track.url,etag:track.etag,bytes:track.bytes};
     }
     return saved;
   }
 });
 window.hadithDesktopAudio=readerAudio;
 const path=()=>{const m=location.pathname.match(/^\/([a-z0-9-]+)\/(\d+[a-z]?)\/?$/i)||location.hash.match(/^#\/at\/([a-z0-9-]+)\/(\d+[a-z]?)(?:\/|$)/i);return m?[m[1],m[2]]:[];};
 const fmt=n=>n>=1e6?`${(n/1e6).toFixed(1)} MB`:`${Math.round(n/1000)} KB`;
 const on=(mode)=>{tab=mode;panel.hidden=false;render();panel.querySelector('button')?.focus();refresh();};
 msg.id="desktop-downloads-open";msg.className="desk-dl-button";msg.type="button";msg.textContent="Downloads";msg.onclick=()=>{closeMenu();trackContext=null;on('collection');};
 current.id="desktop-downloads-track";current.className="desk-dl-mini";current.type="button";current.innerHTML=icon;
 current.setAttribute('aria-label','Download Hadith');current.title='Download Hadith';
 current.setAttribute('aria-haspopup','menu');current.setAttribute('aria-expanded','false');current.setAttribute('aria-controls','desktop-track-menu');
 menu.id='desktop-track-menu';menu.hidden=true;menu.setAttribute('role','menu');menu.setAttribute('aria-label','Download Hadith languages');menu.tabIndex=-1;
 current.onclick=()=>toggleMenu(current,path());
 const target=()=>trackContext||path();
 function closeMenu(restore=false){
   ++generation;
   if(trigger){trigger.setAttribute('aria-expanded','false');if(restore&&trigger.isConnected)trigger.focus();}
   trigger=null;menu.hidden=true;menu.replaceChildren();
 }
 async function inventory(){
   if(!booted){const [r,st]=await Promise.all([fetch('/allowed-downloads.json'),fetch('/sync-state.json',{cache:'no-store'}).then(x=>x.json())]);if(!r.ok)throw Error('Inventory unavailable');installedAudioBooks=new Set(st.installed);data=(await r.json()).filter(t=>installedAudioBooks.has(t.collection));booted=true;}
   try{const r=await fetch('/download-state.json',{cache:'no-store'});if(r.ok)state=await r.json();}catch{}
 }
 function placeMenu(){
   if(!trigger||!trigger.isConnected){closeMenu();return;}
   const b=trigger.getBoundingClientRect(),w=menu.offsetWidth,h=menu.offsetHeight;
   menu.style.left=Math.max(8,Math.min(innerWidth-w-8,b.right-w))+'px';
   menu.style.top=Math.max(8,Math.min(innerHeight-h-8,b.bottom+h+6<innerHeight?b.bottom+6:b.top-h-6))+'px';
 }
 const choices=()=>Array.from(menu.querySelectorAll('button:not(:disabled)'));
 function focusChoice(i){
   const ns=choices();if(!ns.length){menu.focus();return;}
   ns.forEach((b,j)=>b.tabIndex=j===i?0:-1);ns[i]?.focus();
 }
 async function toggleMenu(opener,[slug,number],focus='first',playback=null){
   if(trigger===opener&&!menu.hidden){closeMenu(true);return;}
   if(!slug||!number)return;
   closeMenu();const n=++generation;trigger=opener;trigger.setAttribute('aria-expanded','true');
   const isExport=opener.dataset.trackMode==="export";
   menu.setAttribute("aria-label",isExport?"Export saved audio":"Download Hadith languages");
   menu.hidden=false;menu.replaceChildren(el('div','Checking available recordings…'));placeMenu();menu.focus();
   try{await inventory();}catch{if(generation===n){menu.replaceChildren(el('div','Download options could not be loaded.'));placeMenu();}return;}
   if(generation!==n||!opener.isConnected)return;
   menu.replaceChildren();
   const list=data.filter(t=>t.collection===slug&&t.number===number);
   const add=(text,act,disabled=false)=>{const b=make(text,act,disabled);b.setAttribute('role','menuitem');b.setAttribute('aria-disabled',String(disabled));b.tabIndex=-1;menu.append(b);};
   if(isExport){
     const saved=list.filter(t=>state.verified.includes(t.id));
     if(!saved.length)menu.append(el("div",list.length?"No audio is saved for this hadith. Use a language Play button or Downloads first.":"No audio is available for this hadith."));
     for(const track of saved)add("Export MP3 · "+language[track.language],()=>exportTrack(track));
     placeMenu();focusChoice(focus==="last"?choices().length-1:0);return;
   }
   const run=(track)=>{
     closeMenu(true);trackContext=[slug,number];
     if(playback&&track&&playback.isCurrent()){
       if(state.verified.includes(track.id)){playback.accept(track.language);return;}
       pendingPlay={track,...playback};
     } else pendingPlay=null;
     if(track&&state.verified.includes(track.id)){on('track');return;}
     send('start',track?{id:track.id}:{collection:slug,number,language:'all'});
     on('track');
   };
   for(const [lang,name] of Object.entries(language)){
     if(playback?.onlyLang && playback.onlyLang!==lang)continue;
     const track=list.find(t=>t.language===lang), saved=track&&state.verified.includes(track.id);
     const label=!track?name+' - Unavailable':playback?.onlyLang?(saved?'Play '+name:'Download and play '+name+(track.shared?' · '+fmt(track.bytes)+' shared file':'')):saved?name+' - Downloaded':track.shared?name+' - '+fmt(track.bytes)+' shared file':name;
     add(label,()=>run(track),!track||(!playback&&saved));
   }
   if(!playback){
     for(const track of list.filter(t=>state.verified.includes(t.id))){
       add('Export MP3 · '+language[track.language],()=>exportTrack(track));
     }
     add('Download all available languages',()=>run(null),!list.some(t=>!state.verified.includes(t.id)));
   }
   placeMenu();focusChoice(focus==='last'?choices().length-1:0);
 }
 menu.addEventListener('keydown',e=>{
   const ns=choices(),i=ns.indexOf(document.activeElement);
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeMenu(true);}
   else if(e.key==='Tab'){closeMenu(true);}
   else if((e.key==='Enter'||e.key===' ')&&i>=0){e.preventDefault();e.stopPropagation();ns[i].click();}
   else if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)&&ns.length){e.preventDefault();e.stopPropagation();
     focusChoice(e.key==='Home'?0:e.key==='End'?ns.length-1:e.key==='ArrowDown'?(i+1)%ns.length:(i<0?ns.length-1:(i+ns.length-1)%ns.length));}
 });
 document.addEventListener('click',e=>{
   const b=e.target.closest('button[data-dl-collection][data-dl-number]');
   if(!b)return;e.preventDefault();e.stopPropagation();toggleMenu(b,[b.dataset.dlCollection,b.dataset.dlNumber]);
 },true);
 document.addEventListener('keydown',e=>{
   const b=e.target.closest('.desk-dl-mini');
   if(!b||!['ArrowDown','ArrowUp'].includes(e.key))return;e.preventDefault();
   toggleMenu(b,b===current?path():[b.dataset.dlCollection,b.dataset.dlNumber],e.key==='ArrowUp'?'last':'first');
 });
 document.addEventListener('pointerdown',e=>{if(trigger&&!menu.contains(e.target)&&!trigger.contains(e.target))closeMenu();},true);

 panel.id="desktop-downloads-panel";panel.hidden=true;panel.setAttribute("aria-label","Audio downloads");
 let booted=false; // Never request downloads or touch the network on startup.
 function mount(){
  const side=document.querySelector('#side'), top=document.querySelector('#top .right');
  const toolbar=document.querySelector('#toolbar');
  if(side && side.getBoundingClientRect().width>0){if(msg.parentNode!==side)side.append(msg);}
  else if(top && msg.parentNode!==top)top.append(msg);
  const [slug]=path();
  current.remove(); // No duplicate track action in the toolbar.
  if(!panel.isConnected)document.body.append(panel);if(!menu.isConnected)document.body.append(menu);if(trigger&&!trigger.isConnected)closeMenu();
 }
 function render(){
  if(panel.hidden)return;
  const previous=panel.querySelector('.desk-dl-progress');
  if(previous){paintProgress(previous);return;}
  panel.replaceChildren();
  const head=el("header","");head.append(el("strong","Downloads"),make("Close",()=>{panel.hidden=true;panel.replaceChildren();msg.focus();}));panel.append(head);
  const bar=el("nav","");bar.append(make("Collection",()=>change('collection')),make("This hadith",()=>change('track'),!target().length));panel.append(bar);
  if(!booted){panel.append(el("p","Reading the verified offline download list…"));return;}
  if(tab==="collection"){
    const sel=document.createElement("select");sel.setAttribute("aria-label","Collection");
    for(const [slug,name] of Object.entries(title)){if(installedAudioBooks&&!installedAudioBooks.has(slug))continue;const o=el("option",name);o.value=slug;sel.append(o);}
    if(![...sel.options].some(o=>o.value===selection))selection=sel.options[0]?.value||"";
    sel.value=selection;sel.onchange=()=>{selection=sel.value;rebuild();};panel.append(sel);
  }else{
    const [c,n]=target();panel.append(el("h3",c?`${title[c]||c} · ${n}`:"Open a hadith to download it."));
  }
  const [slug,number]=tab==="track"?target():[selection,null];
  for(const [lang,name] of Object.entries(language)){
    const list=data.filter(t=>t.collection===slug&&t.language===lang&&(!number||t.number===number));
    const count=list.filter(t=>state.verified.includes(t.id)).length;
    const row=el("div","");row.className="desk-dl-row";
    const distinct=[...new Map(list.map(t=>[t.url,t])).values()];
    const info=el("span",list.some(t=>t.shared)?`${name} · ${fmt(distinct[0].bytes)} one shared file · ${number?"selected excerpt":list.length+" excerpts"}`:list.length?`${name} · ${number?fmt(list[0].bytes):list.length+' tracks · '+fmt(list.reduce((n,t)=>n+t.bytes,0))}`:`${name} · Not available in this build`);
    row.append(info);
    if(list.length){
      const done=count===list.length;
      if(number&&done){row.append(el("span","Downloaded"),make("Export MP3",()=>exportTrack(list[0]),exportWait));}
      else row.append(make(done?"Saved":number?"Download":"Download all",()=>send("start",number?{id:list[0].id}:{collection:slug,language:lang}),done));
    }
    panel.append(row);
  }
  if(tab==="collection") panel.append(make("Download all available audio",()=>send("start",{collection:slug,language:"all"}),!data.some(t=>t.collection===slug)));
  if(tab==="collection") panel.append(el("small","Tracks are saved beside this app in the downloads folder. Downloading uses the internet; saved tracks play offline."));
  const pr=el("div","");pr.className="desk-dl-progress";panel.append(pr);paintProgress(pr);
 }
 function rebuild(){if(!panel.hidden){panel.replaceChildren();render()}}
 const change=(mode)=>{tab=mode;rebuild();};
 function exportTrack(track){
   if(exportWait)return;
   closeMenu(true);trackContext=[track.collection,track.number];
   exportWait=true;exportMessage="Choose where to save the MP3.";
   on('track');rebuild();send("export-mp3",{id:track.id});
   setTimeout(pollExport,150);
 }
 async function pollExport(){
   if(!exportWait)return;
   try{
     const r=await fetch('/export-state.json',{cache:'no-store'});
     if(!r.ok)throw Error('Export status unavailable');
     const {phase}=await r.json();
     if(phase&&exportLabels[phase])exportMessage=exportLabels[phase];
     if(phase==="working"||!phase){setTimeout(pollExport,250);return;}
   }catch{exportMessage="Could not read the export status.";}
   exportWait=false;rebuild();
 }
 function paintProgress(p){
   p.replaceChildren();
   if(exportMessage){const note=el("p",exportMessage);note.setAttribute("role","status");p.append(note);}
   const label=state.phase==='running'?`Downloading ${state.done+1} of ${state.total} · ${fmt(state.bytes)} of ${fmt(state.track_bytes)}`:
    state.phase==='already-saved'?'All selected recordings were already saved.':
    state.phase==='complete'?`Verified and saved ${state.done} of ${state.total} tracks.`:
    state.phase==='paused'?'Paused. Partial download saved.':
    state.phase==='canceled'?'Canceled. Verified tracks kept; a partial can be reused if you start again.':
    state.phase==='error'?state.error||"Download stopped.":'';
   if(label){const live=el("p",label);live.setAttribute("role","status");p.append(live);}
   if(state.phase==='running'){
     const progress=document.createElement("progress");progress.max=state.track_bytes||1;progress.value=state.bytes;p.append(progress);
     p.append(make('Pause',()=>send("pause")),make('Cancel',()=>send("cancel")));
   }else if(state.phase==='paused'||state.phase==='error'){p.append(make('Resume',()=>send("resume")),make('Cancel',()=>send("cancel")));}
 }
 async function refresh(){
   if(panel.hidden&&!pendingPlay)return;
   if(!booted){try{const [r,st]=await Promise.all([fetch('/allowed-downloads.json'),fetch('/sync-state.json',{cache:'no-store'}).then(x=>x.json())]);if(!r.ok)throw Error('Inventory not present');installedAudioBooks=new Set(st.installed);data=(await r.json()).filter(t=>installedAudioBooks.has(t.collection));booted=true;rebuild();}catch{return;}}
   try{
      const r=await fetch('/download-state.json',{cache:'no-store'});if(!r.ok)return;
      const n=await r.json();
      if(pendingPlay){
        const p=pendingPlay;
        if(!p.isCurrent())pendingPlay=null;
        else if(n.verified.includes(p.track.id)){pendingPlay=null;p.accept(p.track.language);}
        else if(n.phase==='canceled'||n.phase==='error')pendingPlay=null;
      }
      if(n.verified.length!==state.verified.length){state=n;rebuild();}else{state=n;render();}
   }catch{}
 }
 const init=()=>{
   mount();
   let scheduled=false;
   const mo=new MutationObserver(()=>{if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;mount();})});
   for(const id of ['side','top','toolbar']){const e=document.getElementById(id);if(e)mo.observe(e,{childList:true,subtree:true});}
   document.addEventListener('click',e=>{if(e.target.closest('a[href]'))setTimeout(()=>{mount();if(tab==='track')rebuild();},100);},true);
   window.addEventListener('hashchange',()=>{mount();if(tab==='track')rebuild();});
   window.addEventListener('popstate',()=>{mount();if(tab==='track')rebuild();});
   window.addEventListener('resize',()=>{mount();if(trigger)placeMenu();});
   window.addEventListener('scroll',()=>{if(trigger)placeMenu();},{passive:true});
   timer=setInterval(()=>{if(!panel.hidden||pendingPlay)refresh();},350);
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
