(() => {
 "use strict";
 const make=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;};
 const button=(text,fn)=>{const b=make('button',text,'btn');b.type='button';b.onclick=fn;return b;};
 const send=(action,x={})=>window.ipc?.postMessage(JSON.stringify({action,...x}));
 let active=null, timer=null, snapshot="", prior, installed=[], pending=false;
 const status=()=>fetch('/sync-state.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json()});
 function nav(p,n){const a=make('a',n,'pill');a.href=p;return a;}
 function build(q){
  if(!active||!active.isConnected||!active.classList.contains('desktop-sync-page'))return;
  const old=q.installed||[];
  const changed=old.length!==installed.length||old.some(x=>!installed.includes(x));
  installed=old;
  const busy=['syncing','installing'].includes(q.status.phase);
  if(changed&&pending&&q.status.phase==='complete'){
   pending=false;
   if(location.pathname!=="/catalog"){location.assign("/catalog");return;}
   location.reload();return;
  }
  const stamp=JSON.stringify(q);
  if(stamp===snapshot)return;snapshot=stamp;
  const key=document.activeElement?.dataset.syncFocus;
  const top=make('div','', 'desktop-sync-head');
  top.append(make('p','HADITH.TO DESKTOP','desktop-sync-kicker'),make('h1','Your offline library'));
  top.append(make('p',installed.length?'Check for more collections or new text editions. Installed books stay available if sync fails.':'No collections installed. The first launch checks availability once. If offline, connect and choose Sync. Audio is a separate, optional download.'));
  const actions=make('div','','desktop-sync-actions');
  const s=button('Sync',()=>send('sync_catalog'));s.disabled=busy;s.dataset.syncFocus='sync';actions.append(s);
  if(installed.length){actions.append(nav('/collections','Installed collections'),nav('/search','Search installed text'),nav('/topics','Topics'));}
  top.append(actions);active.replaceChildren(top);
  const message=make('p',q.status.message||'Choose Sync when you’re connected.','desktop-sync-status');message.setAttribute('role','status');active.append(message);
  if(q.status.phase==='installing'&&q.status.total){const p=document.createElement('progress');p.max=q.status.total;p.value=q.status.bytes;p.setAttribute('aria-label','Book installation progress');active.append(p);}
  if(q.available?.length){
   const list=make('ul','','desktop-sync-books');
   for(const a of q.available){
    const li=make('li','');const header=make('div','');
    header.append(make('strong',a.title),make('small',a.records.toLocaleString()+' records · '+(a.bytes/1000).toFixed(1)+' KB text pack · '+a.languages.map(l=>({ar:'Arabic',en:'English',ur:'Urdu'}[l])).join(', ')));
    li.append(header);
    if(a.installed)li.append(nav('/'+a.slug+'/','Read offline'));
    if(!a.installed||a.update){
     const b=button(a.update?'Update text':'Install text',()=>{pending=true;send('install_book',{slug:a.slug});});
     b.disabled=busy;b.dataset.syncFocus=a.slug;li.append(b);
    }
    list.append(li);
   }
   active.append(list);
  }
  if(key)active.querySelector(`[data-sync-focus="${CSS.escape(key)}"]`)?.focus();
 }
 async function draw(){
  if(!active?.isConnected)return;
  try{
    const d=await status();
    if(!prior){installed=d.installed;prior=true;}
    build(d);
  }catch{}
 }
 const shell=make('section','','desktop-sync-page page');
 window.desktopShowSync=(main,empty)=>{
  document.body.dataset.page="catalog";
  document.title="Offline Library | Hadith.to";
  active=shell;snapshot="";prior=false;
  main.replaceChildren(active);
  active.replaceChildren(make('h1','Your offline library'),make('p','Loading local availability…'));
  if(timer)clearInterval(timer);timer=setInterval(()=>{if(active?.isConnected)draw();else{clearInterval(timer);timer=null;}},800);
  draw();
 };
 const open=nav('/catalog','Library Sync');open.className='desk-dl-button';open.id='desktop-library-sync';
 function place(){
  const s=document.querySelector('#side'),r=document.querySelector('#top .right');
  const p=s&&s.getBoundingClientRect().width>0?s:r;
  if(p&&open.parentNode!==p)p.append(open);
 }
 place();
 const watch=new MutationObserver(place);
 for(const key of ['side','top']){const n=document.getElementById(key);if(n)watch.observe(n,{childList:true,subtree:true});}
 addEventListener('resize',place);
})();
