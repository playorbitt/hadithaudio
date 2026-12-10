use aws_lc_rs::signature::{UnparsedPublicKey, ED25519};
use flate2::read::GzDecoder;
use hmac_sha256::Hash;
use serde::{Deserialize, Serialize};
use std::{
    collections::BTreeSet, fs::{self, OpenOptions}, io::{Read, Write},
    os::windows::{ffi::OsStrExt, fs::{MetadataExt, OpenOptionsExt}, process::CommandExt},
    path::{Path, PathBuf}, process::{Command, Stdio}, sync::{Arc, Mutex}, time::{Duration, SystemTime, UNIX_EPOCH}
};
use windows_sys::Win32::{Foundation::CloseHandle, Storage::FileSystem::{MoveFileExW,MOVEFILE_REPLACE_EXISTING,MOVEFILE_WRITE_THROUGH}, System::Threading::{OpenProcess,WaitForSingleObject}, UI::WindowsAndMessaging::{PostMessageW,WM_CLOSE}};

const ORIGIN:&str="https://media.hadith.to/desktop/windows/x64/";
const EXE:&str="Hadith.to Desktop.exe";
const ROOT:&str=".hadith-update";
const VERSION:&str=env!("HADITH_DESKTOP_EMBEDDED_VERSION");
const MAX_COMPRESSED:usize=24*1024*1024;
const MAX_PLAIN:usize=48*1024*1024;
const PUBLIC_KEY:&str="a3b4c46fff428dc7e98395ae754de66e19076d54d81eec6fca7e03c405eadf5a";
#[cfg(feature="qa-fixture")]
const KEY_HEX:&str=match option_env!("HADITH_DESKTOP_UPDATE_PUBKEY"){Some(k)=>k,None=>PUBLIC_KEY};
#[cfg(not(feature="qa-fixture"))]
const KEY_HEX:&str=PUBLIC_KEY;
const BASELINE_FILES:&[&str]=&[
 EXE,"site/index.html","site/app-reader-continuous-d17c380f7a35.js","site/app.css",
 "site/data.js","site/lang.js","site/desktop-downloads.js","site/desktop-layout.css",
 "site/desktop-sync.js","site/desktop-updater.js","site/allowed-downloads.json","site/offline-word-timings.json",
 "site/settings.json","site/fonts/scheherazade-new.woff2","site/hadith-three-ornaments.svg",
 "site/al-hadith-al-nabawi.svg","site/hadith-footer-fe01923e6b.css"
];
fn allow(p:&str)->bool { BASELINE_FILES.contains(&p) || GLOSS_FILES.contains(&p) }
const GLOSS_FILES:&[&str]=&[];

#[derive(Deserialize,Clone,Debug)]
#[serde(deny_unknown_fields)]
struct Entry { path:String, bytes:usize, sha256:String }
#[derive(Deserialize,Clone,Debug)]
#[serde(deny_unknown_fields)]
struct Manifest { schema:u8, version:String, target:String, bytes:usize, sha256:String, files:Vec<Entry> }
#[derive(Clone,Serialize)]
struct Status { phase:&'static str, current:&'static str, version:Option<String>, message:String }
#[derive(Debug)]
struct Offer { m:Manifest, raw:Vec<u8>, signature:Vec<u8> }
pub struct Updater { base:PathBuf, state:Mutex<Status>, offer:Mutex<Option<Offer>> }

fn ver(s:&str)->Option<[u32;3]>{
 let v:Vec<_>=s.split('.').map(|c| {
    if c.is_empty() || c.len()>5 || (c.len()>1&&c.starts_with('0')) || !c.bytes().all(|b|b.is_ascii_digit()) {None} else {c.parse().ok()}
 }).collect::<Option<_>>()?;
 v.try_into().ok()
}
fn hex_bytes(s:&str,len:usize)->Option<Vec<u8>>{
 if s.len()!=len*2||!s.bytes().all(|x|x.is_ascii_digit()||(b'a'..=b'f').contains(&x)){return None}
 (0..len).map(|i|u8::from_str_radix(&s[i*2..i*2+2],16).ok()).collect()
}
fn digest(data:&[u8])->String{Hash::hash(data).iter().map(|x|format!("{x:02x}")).collect()}
fn err(e:impl std::fmt::Display)->String{e.to_string()}
fn plain(p:&Path,dir:bool)->bool{
 fs::symlink_metadata(p).ok().is_some_and(|m|m.file_attributes()&0x400==0 && if dir {m.is_dir()}else{m.is_file()})
}
fn ensure_dir(p:&Path)->Result<(),String>{
 if !p.exists(){fs::create_dir(p).map_err(err)?;}
 if !plain(p,true){return Err("Unexpected directory in the update path.".into())}
 Ok(())
}
fn offer(raw:Vec<u8>,signature:Vec<u8>, key:&[u8])->Result<Offer,String>{
 if raw.len()>32768||signature.len()!=64||UnparsedPublicKey::new(&ED25519,key).verify(&raw,&signature).is_err(){
  return Err("The update signature is invalid. Nothing was installed.".into());
 }
 let m:Manifest=serde_json::from_slice(&raw).map_err(|_|"Invalid signed update manifest.")?;
 if m.schema!=1||m.target!="windows-x64"||ver(&m.version).is_none()||m.bytes==0||m.bytes>MAX_COMPRESSED||hex_bytes(&m.sha256,32).is_none(){return Err("Unsupported signed update.".into())}
 let mut seen=BTreeSet::new();
 let mut total=0usize;
 for x in &m.files {
  if !allow(&x.path)||!seen.insert(x.path.as_str())||x.bytes==0||hex_bytes(&x.sha256,32).is_none(){return Err("Unsafe signed update file list.".into())}
  total=total.checked_add(x.bytes).filter(|v|*v<=MAX_PLAIN).ok_or("The update is too large.")?;
 }
 if !BASELINE_FILES.iter().all(|name|seen.contains(name)){return Err("The signed update is incomplete.".into())}
 Ok(Offer{m,raw,signature})
}
fn key()->Result<Vec<u8>,String>{
 hex_bytes(KEY_HEX,32).ok_or_else(||"This build does not have an update signing key.".into())
}
fn fetch(name:&str,max:usize)->Result<Vec<u8>,String>{
 let agent:ureq::Agent=ureq::Agent::config_builder().max_redirects(0).timeout_global(Some(Duration::from_secs(45))).http_status_as_error(false).build().into();
 let origin=ORIGIN.to_string();
 #[cfg(feature="qa-fixture")]
 let origin=std::env::var("HADITH_QA_UPDATE_ORIGIN").ok().filter(|s|s.strip_prefix("http://127.0.0.1:").and_then(|x|x.strip_suffix('/')).and_then(|p|p.parse::<u16>().ok()).is_some_and(|p|p>0)).unwrap_or(origin);
 let mut r=agent.get(format!("{origin}{name}")).call().map_err(|_|"Could not reach the official update server.")?;
 if r.status()!=200 {return Err(format!("The official update server returned HTTP {}.",r.status()));}
 let mut out=Vec::new();
 r.body_mut().as_reader().take((max+1) as u64).read_to_end(&mut out).map_err(err)?;
 if out.len()>max{return Err("Official update download exceeded its size limit.".into())}
 Ok(out)
}
fn write_new(p:&Path,data:&[u8])->Result<(),String>{
 let mut f=OpenOptions::new().write(true).create_new(true).open(p).map_err(err)?;
 f.write_all(data).map_err(err)?;f.sync_all().map_err(err)
}
fn stage(base:&Path,o:&Offer,bundle:&[u8])->Result<PathBuf,String>{
 if bundle.len()!=o.m.bytes||digest(bundle)!=o.m.sha256{return Err("The downloaded update did not match the signed checksum.".into())}
 let updates=base.join(ROOT);ensure_dir(&updates)?;
 let token=SystemTime::now().duration_since(UNIX_EPOCH).map_err(err)?.as_micros();
 let stage=updates.join(format!("stage-{}-{token}",std::process::id()));
 fs::create_dir(&stage).map_err(err)?;
 let mut z=GzDecoder::new(bundle);
 let mut magic=[0u8;8];z.read_exact(&mut magic).map_err(err)?;
 if &magic!=b"HDTUPD1\n"{return Err("Invalid signed bundle format.".into())}
 for f in &o.m.files{
  let p=stage.join("new");
  ensure_dir(&p)?;
  for part in f.path.split('/').take(f.path.split('/').count()-1).scan(p.clone(),|d,part|{d.push(part);Some(d.clone())}){ensure_dir(&part)?;}
  ensure_dir(&p)?;
  let mut data=vec![0;f.bytes];z.read_exact(&mut data).map_err(err)?;
  if digest(&data)!=f.sha256{return Err("A signed update file has a bad checksum.".into())}
  write_new(&p.join(&f.path),&data)?;
 }
 if z.read(&mut [0]).map_err(err)?!=0{return Err("Unexpected files in signed bundle.".into())}
 write_new(&stage.join("signed.json"),&o.raw)?;
 write_new(&stage.join("signed.sig"),&o.signature)?;
 Ok(stage)
}
fn verify_staged(stage:&Path,o:&Offer)->Result<(),String>{
 if !plain(stage,true)||!plain(&stage.join("new"),true){return Err("Invalid staged update directory.".into())}
 let mut checks=vec![stage.join("new")];
 let expected:BTreeSet<PathBuf>=o.m.files.iter().map(|f|stage.join("new").join(&f.path)).collect();
 let mut found=BTreeSet::new();
 while let Some(dir)=checks.pop(){
  for e in fs::read_dir(&dir).map_err(err)?{
   let p=e.map_err(err)?.path();
   if plain(&p,true)&&[stage.join("new/site"),stage.join("new/site/fonts")].contains(&p){checks.push(p);}
   else if plain(&p,false)&&expected.contains(&p){found.insert(p);}
   else{return Err("Unexpected item in staged update.".into())}
  }
 }
 if found!=expected{return Err("Staged update is incomplete.".into())}
 for f in &o.m.files {
  let p=stage.join("new").join(&f.path);
  if fs::metadata(&p).map_err(err)?.len()!=f.bytes as u64 || digest(&fs::read(p).map_err(err)?)!=f.sha256{
   return Err("The staged update changed before installation.".into())
  }
 }
 Ok(())
}
fn replace(src:&Path,dst:&Path)->Result<(),String>{
 let w=|p:&Path|p.as_os_str().encode_wide().chain([0]).collect::<Vec<_>>();
 if unsafe{MoveFileExW(w(src).as_ptr(),w(dst).as_ptr(),MOVEFILE_REPLACE_EXISTING|MOVEFILE_WRITE_THROUGH)}==0{
   return Err(err(std::io::Error::last_os_error()))
 }
 Ok(())
}
fn newer(version:&str)->bool { ver(version).zip(ver(VERSION)).is_some_and(|(v,cur)|v>cur) }
fn worker(exe:&Path)->Command{
 let mut cmd=Command::new(exe); cmd.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).creation_flags(0x08000000);cmd
}
fn wait_exit(pid:u32)->Result<(),String>{
 // SYNCHRONIZE waits for the exact parent process; never terminates it.
 let h=unsafe{OpenProcess(0x00100000,0,pid)};
 if h.is_null(){
  if std::io::Error::last_os_error().raw_os_error()==Some(87){return Ok(())}
  return Err("Could not confirm the original app has closed.".into())
 }
 let status=unsafe{WaitForSingleObject(h,15000)};unsafe{CloseHandle(h);}
 if status==0{Ok(())}else{Err("The original app did not close. Nothing was replaced.".into())}
}
fn launch(base:&Path)->Result<(),String>{worker(&base.join(EXE)).current_dir(base).spawn().map(|_|()).map_err(err)}
fn verify_signed_files(stage:&Path,k:&[u8])->Result<Offer,String>{
 let p=stage.join("signed.json"); let s=stage.join("signed.sig");
 if !plain(&p,false)||!plain(&s,false)||fs::metadata(&p).map_err(err)?.len()>32768||fs::metadata(&s).map_err(err)?.len()!=64{return Err("Invalid staged signature receipt.".into())}
 offer(fs::read(p).map_err(err)?,fs::read(s).map_err(err)?,k)
}
fn transaction(base:&Path,stage:&Path,o:&Offer)->Result<(),String>{
 verify_staged(stage,o)?;
 let live=base.join(EXE);let site=base.join("site");let backups=stage.join("backup");
 let signed_exe=stage.join("new").join(EXE);
 let mut build=worker(&signed_exe).arg("--desktop-update-health-check").arg(&o.m.version).current_dir(stage.join("new")).spawn().map_err(err)?;
 let deadline=std::time::Instant::now()+Duration::from_secs(10);
 loop {
   if let Some(status)=build.try_wait().map_err(err)?{
     if !status.success(){return Err("The signed update did not pass its local startup check.".into())}
     break
   }
   if std::time::Instant::now()>=deadline {let _=build.kill();let _=build.wait();return Err("The signed startup check timed out.".into())}
   std::thread::sleep(Duration::from_millis(40));
 }
 if !plain(&live,false)||!plain(&site,true){return Err("Update requires the normal portable EXE and site folder.".into())}
 fs::create_dir(&backups).map_err(err)?;
 fs::copy(&live,backups.join(EXE)).map_err(err)?;
 write_new(&stage.join("transaction-started"),b"1")?;
 // Atomically replace the EXE last. Both old program assets stay recoverable.
 fs::rename(&site,backups.join("site")).map_err(err)?;
 if let Err(e)=fs::rename(stage.join("new/site"),&site){
    fs::rename(backups.join("site"),&site).map_err(err)?;return Err(err(e));
 }
 if let Err(e)=replace(&stage.join("new").join(EXE),&live){
    fs::rename(&site,stage.join("failed-site")).map_err(err)?;
    fs::rename(backups.join("site"),&site).map_err(err)?;return Err(e);
 }
 // A stage whose new EXE was committed must never be mistaken for an old
 // interrupted swap after the user later performs a manual version change.
 let _=write_new(&stage.join("transaction-settled"),b"1");
 if let Err(e)=launch(base){
    replace(&backups.join(EXE),&live)?;
    fs::rename(&site,stage.join("failed-site")).map_err(err)?;
    fs::rename(backups.join("site"),&site).map_err(err)?;
    return Err(e);
 }
 Ok(())
}

impl Updater {
 pub fn new(base:&Path)->Arc<Self>{
  let receipt=base.join(ROOT).join("notice.txt");
  let previous=if plain(&base.join(ROOT),true)&&plain(&receipt,false)&&fs::metadata(&receipt).is_ok_and(|m|m.len()<=256){
   let text=fs::read_to_string(&receipt).unwrap_or_default();let _=fs::remove_file(receipt);text
  }else{String::new()};
  Arc::new(Self{base:base.into(),state:Mutex::new(Status{phase:"idle",current:VERSION,version:None,message:previous}),offer:Mutex::new(None)})
 }
 pub fn installing(&self)->bool{self.state.lock().unwrap().phase=="installing"}
 pub fn json(&self)->Vec<u8>{serde_json::to_vec(&*self.state.lock().unwrap()).unwrap_or_default()}
 fn status(&self,phase:&'static str,version:Option<String>,message:String){
  *self.state.lock().unwrap()=Status{phase,current:VERSION,version,message};
 }
 pub fn dispatch(self:&Arc<Self>, payload:&str, hwnd:windows_sys::Win32::Foundation::HWND, idle:bool)->bool{
  if payload.len()>128{return false}
  let Ok(value)=serde_json::from_str::<serde_json::Value>(payload) else {return false};
  match value.get("action").and_then(|x|x.as_str()){
   Some("check-desktop-update")=>{
    if matches!(self.state.lock().unwrap().phase,"checking"|"installing"){return true}
    self.status("checking",None,"Checking for updates.".into());
    let this=self.clone();
    std::thread::spawn(move||{
     let run=(||{let key=key()?;offer(fetch("current.json",32768)?,fetch("current.json.sig",64)?,&key)})();
     match run{
       Ok(o) if newer(&o.m.version)=>{let version=o.m.version.clone();*this.offer.lock().unwrap()=Some(o);this.status("available",Some(version),"An update is available.".into());}
       Ok(_)=>{*this.offer.lock().unwrap()=None;this.status("current",None,"No newer signed update is available.".into());}
       Err(e)=>{*this.offer.lock().unwrap()=None;this.status("error",None,e);}
     }
    });true
   }
   Some("install-desktop-update")=>{
    if matches!(self.state.lock().unwrap().phase,"checking"|"installing"){return true}
    if !idle{self.status("error",None,"Finish the current library or audio download first.".into());return true}
    let Some(o)=self.offer.lock().unwrap().take() else{return true};
    if !newer(&o.m.version){return true}
    self.status("installing",Some(o.m.version.clone()),"Downloading and verifying the update. The app will reopen automatically.".into());
    let this=self.clone();let hwnd=hwnd as isize;
    std::thread::spawn(move||{
     let run=(||{
      let bundle=fetch(&format!("hadith-to-desktop-{}.bundle.gz",o.m.version),o.m.bytes)?;
      let stage=stage(&this.base,&o,&bundle)?;
      verify_staged(&stage,&o)?;
      let exe=std::env::current_exe().map_err(err)?;
      if exe.file_name().is_none_or(|n|n!=EXE){return Err("Restore the original application filename before updating.".into())}
      let helper=stage.join("apply.exe");
      fs::copy(exe,&helper).map_err(err)?;
      worker(&helper).arg("--apply-desktop-update").arg(std::process::id().to_string()).current_dir(&this.base).spawn().map_err(err)?;
      unsafe{PostMessageW(hwnd as _,WM_CLOSE,0,0);}
      Ok::<_,String>(())
     })();
     if let Err(e)=run{*this.offer.lock().unwrap()=Some(o);this.status("error",None,e);}
    });true
   }
   _=>false,
  }
 }
}

pub fn health_if_requested()->bool{
 let mut args=std::env::args().skip(1);
 if args.next().as_deref()!=Some("--desktop-update-health-check"){return false}
 let valid=args.next().is_some_and(|v|v==VERSION)&& std::env::current_exe().ok().and_then(|p|p.parent().map(|x|x.join("site"))).is_some_and(|p|plain(&p,true)&&BASELINE_FILES.iter().copied().filter_map(|x|x.strip_prefix("site/")).all(|x|plain(&p.join(x),false)));
 std::process::exit(if valid{0}else{2});
}
pub fn recover_interrupted(base:&Path){
 let dir=base.join(ROOT);if !plain(&dir,true){return}
 let lock=dir.join("install.lock");
 if lock.exists()&&!plain(&lock,false){return}
 let Ok(_l)=OpenOptions::new().create(true).truncate(false).write(true).share_mode(0).open(lock) else{return};
 let Ok(k)=key() else{return};
 let live=base.join(EXE);let site=base.join("site");
 // If power was lost after moving the original site but before the signed executable
 // was atomically committed, put the original site back. User data is never involved.
 let mut stages=fs::read_dir(&dir).into_iter().flatten().flatten().map(|e|e.path()).filter(|d|plain(d,true)&&d.file_name().is_some_and(|n|n.to_string_lossy().starts_with("stage-"))).collect::<Vec<_>>();
 stages.sort();
 for stage in stages.into_iter().rev(){
  if !plain(&stage.join("transaction-started"),false)||plain(&stage.join("transaction-settled"),false){continue}
  let backup=stage.join("backup"); if !plain(&backup,true)||!plain(&backup.join("site"),true)||!plain(&backup.join(EXE),false){continue}
  let Ok(o)=verify_signed_files(&stage,&k) else{continue};
  if !newer(&o.m.version)||!plain(&live,false){continue}
  let Ok(old)=fs::read(backup.join(EXE)) else{continue};let Ok(installed)=fs::read(&live) else{continue};
  if digest(&old)!=digest(&installed){continue}
  if site.exists(){
   if !plain(&site,true)||!plain(&stage.join("new"),true)||stage.join("new/site").exists(){continue}
   if fs::rename(&site,stage.join("interrupted-site")).is_err(){continue}
  }
  if fs::rename(backup.join("site"),&site).is_ok(){let _=write_new(&stage.join("transaction-settled"),b"1");break}
 }
}
pub fn apply_if_requested()->Option<Result<(),String>>{
 let mut args=std::env::args().skip(1);
 if args.next().as_deref()!=Some("--apply-desktop-update"){return None}
 let run=(||{
   let pid=args.next().and_then(|s|s.parse::<u32>().ok()).filter(|v|*v!=0).ok_or("Invalid update parent.")?;
   let own=std::env::current_exe().map_err(err)?;
   let stage=own.parent().ok_or("Invalid update location.")?;
   let updates=stage.parent().ok_or("Invalid update location.")?;
   let base=updates.parent().ok_or("Invalid update location.")?;
   if own.file_name().is_none_or(|n|n!="apply.exe")||updates.file_name().is_none_or(|n|n!=ROOT)||!stage.file_name().is_some_and(|n|n.to_string_lossy().starts_with("stage-"))||!plain(updates,true)||!plain(stage,true){
    return Err("Invalid update location.".into())
   }
   let k=key()?;
   let o=verify_signed_files(stage,&k)?;
   if !newer(&o.m.version){return Err("Update is not newer than this app.".into())}
   wait_exit(pid)?;
   let lock=updates.join("install.lock");
   let _single=OpenOptions::new().create(true).truncate(false).write(true).share_mode(0).open(lock).map_err(|_|"An update is already being installed.")?;
   let result=transaction(base,stage,&o);
   if let Err(e)=result{
    let notice=updates.join("notice.txt");
    let text=format!("Update could not be installed. Existing library and downloads were not changed. {}",e.chars().take(120).collect::<String>());
    let _=write_new(&notice,text.as_bytes());
    let _=launch(base);
    return Err(e);
   }
   Ok(())
 })();Some(run)
}

#[cfg(test)]
mod tests {
 use super::*;
 use aws_lc_rs::signature::{Ed25519KeyPair,KeyPair};
 #[test] fn rejects_untrusted_update_bytes_and_paths(){
  let k=Ed25519KeyPair::from_seed_unchecked(&[0x41;32]).unwrap(); // ephemeral fixture, not the production key
  let b=vec![17u8;128];
  let entries=BASELINE_FILES.iter().map(|p|serde_json::json!({"path":p,"bytes":1,"sha256":digest(&[0])})).collect::<Vec<_>>();
  let mut m=serde_json::json!({"schema":1,"version":"0.5.6","target":"windows-x64","bytes":b.len(),"sha256":digest(&b),"files":entries});
  let bytes=serde_json::to_vec(&m).unwrap();
  let sig=k.sign(&bytes).as_ref().to_vec();
  let o=offer(bytes.clone(),sig.clone(),k.public_key().as_ref()).unwrap();
  assert!(stage(Path::new("nonexistent-test-dir"),&o,&[0u8;128]).unwrap_err().contains("checksum"));
  let mut bad=bytes;bad[0]^=1;
  assert!(offer(bad,sig,k.public_key().as_ref()).unwrap_err().contains("signature"));
  m["files"][0]["path"]=serde_json::json!("site/../library/notes.json");
  let bad=serde_json::to_vec(&m).unwrap();
  let signed=k.sign(&bad).as_ref().to_vec();
  assert!(offer(bad,signed,k.public_key().as_ref()).unwrap_err().contains("Unsafe"));
  for impossible in ["0.5.0-extra","0.05.7","0.5.123456","0.5.9/../"] { assert!(ver(impossible).is_none()); }
 }
}



