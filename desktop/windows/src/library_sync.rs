use flate2::read::GzDecoder;
use hmac_sha256::Hash;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::{BTreeMap, HashSet},
    fs::{self, File, OpenOptions},
    io::{BufRead, BufReader, Read, Write},
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    time::Duration,
};
pub const RELEASE: &str = "https://media.hadith.to/offline/v1/";
struct GlossPin { path: &'static str, digest: &'static str, bytes: u64 }
fn gloss_pin(slug: &str) -> Option<GlossPin> {
    let (path,digest,bytes)=match slug {
        // Only the reviewed source mappings are allowed. Nawawi source positions were shifted.
        "qudsi40"=>("qudsi40-1-fae49f74e35e3241.json","fae49f74e35e3241f8331a1f287e99667a1bd2dd839434f9db730d9dfd87c6c4",4_974),
        _=>return None,
    };
    Some(GlossPin{path,digest,bytes})
}
fn gloss_cache_valid(path: &Path, pin: &GlossPin) -> bool {
    path.metadata().ok().is_some_and(|m|m.is_file()&&m.len()==pin.bytes)
        && fs::read(path).ok().is_some_and(|b|b.len() as u64==pin.bytes&&sha(&Hash::hash(&b))==pin.digest)
}
const MAX_MANIFEST: u64 = 1_048_576;
const MAX_GZ: u64 = 48 * 1024 * 1024;
const MAX_DECODED: u64 = 95 * 1024 * 1024;
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
fn sha(b: &[u8]) -> String {
    b.iter().map(|x| format!("{x:02x}")).collect()
}
fn token(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 64
        && s.bytes()
            .all(|x| x.is_ascii_lowercase() || x.is_ascii_digit() || x == b'-')
}
fn digest_valid(s: &str) -> bool {
    s.len() == 64
        && s.bytes()
            .all(|x| x.is_ascii_digit() || matches!(x, b'a'..=b'f'))
}
fn num(s: &str) -> bool {
    let mut cs = s.chars().peekable();
    let mut n = 0;
    while cs.peek().is_some_and(|c| c.is_ascii_digit()) {
        n += 1;
        cs.next();
    }
    n > 0
        && n < 8
        && match cs.next() {
            None => true,
            Some(c) => c.is_ascii_lowercase() && cs.next().is_none(),
        }
}
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Book {
    id: String,
    pub slug: String,
    title: String,
    arabic_title: String,
    path: String,
    bytes: u64,
    sha256: String,
    decoded_bytes: u64,
    decoded_sha256: String,
    record_count: usize,
    languages: Vec<String>,
}
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Catalog {
    schema_version: u32,
    version: String,
    books: Vec<Book>,
}
#[derive(Clone, Serialize, Deserialize)]
struct Installed {
    book: Book,
    folder: String,
    books: usize,
}
#[derive(Default, Serialize, Clone)]
struct Status {
    phase: String,
    message: String,
    bytes: u64,
    total: u64,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Row {
    id: String,
    number: String,
    arabic: String,
    #[serde(default)]
    english: String,
    #[serde(default)]
    urdu: String,
    #[serde(default)]
    chapter_id: Option<String>,
    #[serde(default)]
    chapter_title: Option<String>,
}
pub struct Library {
    root: PathBuf,
    base: String,
    catalog: Mutex<Option<Catalog>>,
    installed: Mutex<BTreeMap<String, Installed>>,
    status: Mutex<Status>,
    search_slot: Mutex<()>,
}
impl Library {
    pub fn open(app: &Path) -> Result<Arc<Self>, String> {
        let root = app.join("library");
        let base = RELEASE.to_owned();
        #[cfg(feature = "qa-fixture")]
        let base = std::env::var("HADITH_FIXTURE_ORIGIN")
            .ok()
            .filter(|p| {
                let s = p
                    .strip_prefix("http://127.0.0.1:")
                    .and_then(|s| s.strip_suffix('/'));
                s.is_some_and(|s| s.parse::<u16>().is_ok())
            })
            .unwrap_or(base);
        let catalog = read_json(&root.join("catalog.json"))
            .ok()
            .filter(valid_catalog);
        let installed: BTreeMap<String, Installed> =
            read_json(&root.join("installed.json")).unwrap_or_default();
        let installed = installed
            .into_iter()
            .filter(|(k, v)| {
                *k == v.book.slug
                    && valid_book(&v.book)
                    && v.folder == folder(&v.book)
                    && root
                        .join("versions")
                        .join(&v.folder)
                        .join("index.json")
                        .is_file()
            })
            .collect();
        Ok(Arc::new(Self {
            root,
            base,
            catalog: Mutex::new(catalog),
            installed: Mutex::new(installed),
            search_slot: Mutex::new(()),
            status: Mutex::new(Status {
                phase: "idle".into(),
                message: "Connect to the internet, then click Sync to check the catalog.".into(),
                ..Default::default()
            }),
        }))
    }
    pub fn busy(&self)->bool{matches!(self.status.lock().unwrap().phase.as_str(),"syncing"|"installing")}
    pub fn autofetch_once(self: &Arc<Self>) {
        if self.catalog.lock().unwrap().is_some() {
            return;
        }
        if fs::create_dir_all(&self.root).is_err() {
            return;
        }
        let path = self.root.join("first-catalog-check");
        if OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(path)
            .is_ok()
        {
            self.action(None);
        }
    }
    pub fn state(&self) -> Vec<u8> {
        let cat = self.catalog.lock().unwrap();
        let items = self.installed.lock().unwrap();
        let st = self.status.lock().unwrap();
        serde_json::to_vec(&json!({"catalogVersion":cat.as_ref().map(|c|&c.version),"available":cat.as_ref().map(|c|c.books.iter().map(|b|json!({"slug":b.slug,"title":b.title,"records":b.record_count,"bytes":b.bytes,"languages":b.languages,"installed":items.contains_key(&b.slug),"update":items.get(&b.slug).is_some_and(|i|i.book.sha256!=b.sha256)})).collect::<Vec<_>>()).unwrap_or_default(),"installed":items.values().map(|x|&x.book.slug).collect::<Vec<_>>(),"status":*st})).unwrap_or_default()
    }
    pub fn known(&self, slug: &str) -> bool {
        self.installed.lock().unwrap().contains_key(slug)
    }
    pub fn collections(&self) -> Vec<u8> {
        let items = self.installed.lock().unwrap();
        let mut start = 0;
        let v=items.values().map(|e|{let offset=start;start+=e.book.record_count;
   json!({"slug":e.book.slug,"en":e.book.title,"ar":e.book.arabic_title,"count":e.book.record_count,"books":e.books,"start":offset,"api":0,"cdn":0,"ua":0,"langs":e.book.languages,"by":0,"en_n":0,"offlineAudio":0})}).collect::<Vec<_>>();
        serde_json::to_vec(&v).unwrap_or_default()
    }
    pub fn book_file(&self, request: &str) -> Option<(PathBuf, String)> {
        let (slug, name) = request.split_once('/')?;
        if !token(slug)
            || !(name == "index.json"
                || name == "gloss1.json" && gloss_pin(slug).is_some()
                || name
                    .strip_prefix('b')
                    .and_then(|s| s.strip_suffix(".json"))
                    .is_some_and(|n| !n.is_empty() && n.bytes().all(|k| k.is_ascii_digit())))
        {
            return None;
        }
        let item = self.installed.lock().unwrap().get(slug)?.clone();
        let directory = self
            .root
            .join("versions")
            .join(&item.folder)
            .canonicalize()
            .ok()?;
        let path = directory.join(name).canonicalize().ok()?;
        if !path.starts_with(&directory) {
            return None;
        }
        if name=="gloss1.json" && !gloss_cache_valid(&path,&gloss_pin(slug)?) { return None; }
        Some((directory, name.into()))
    }
    pub fn command(self: &Arc<Self>, raw: &str, download: &Arc<super::downloads::Downloads>) {
        if raw.len() > 512 {
            return;
        }
        let Ok(q) = serde_json::from_str::<Value>(raw) else {
            return;
        };
        match q.get("action").and_then(Value::as_str) {
            Some("sync_catalog") => self.action(None),
            Some("install_book") => {
                if let Some(s) = q.get("slug").and_then(Value::as_str) {
                    if token(s) {
                        self.action(Some(s.to_owned()))
                    }
                }
            }
            Some("start") => {
                let slug = q.get("collection").and_then(Value::as_str).or_else(|| {
                    q.get("id")
                        .and_then(Value::as_str)
                        .and_then(|x| x.split_once(':').map(|p| p.0))
                });
                if slug.is_some_and(|s| self.known(s)) {
                    download.control(raw);
                }
            }
            Some("pause" | "resume" | "cancel") => download.control(raw),
            _ => {}
        }
    }
    fn action(self: &Arc<Self>, slug: Option<String>) {
        {
            let mut s = self.status.lock().unwrap();
            if matches!(s.phase.as_str(), "syncing" | "installing") {
                return;
            }
            *s = Status {
                phase: if slug.is_some() {
                    "installing"
                } else {
                    "syncing"
                }
                .into(),
                message: if slug.is_some() {
                    "Receiving and checking text"
                } else {
                    "Checking the catalog"
                }
                .into(),
                ..Default::default()
            };
        }
        let this = self.clone();
        std::thread::spawn(move || {
            let agent = agent();
            let result = if let Some(slug) = slug {
                this.install(&agent, &slug)
            } else {
                this.sync(&agent)
            };
            let mut st = this.status.lock().unwrap();
            match result {
                Ok(msg) => {
                    st.phase = "complete".into();
                    st.message = msg
                }
                Err(e) => {
                    st.phase = "error".into();
                    st.message = format!("{e} Installed books have not been changed.")
                }
            }
        });
    }
    fn sync(&self, agent: &ureq::Agent) -> Result<String, String> {
        let mut res = response(agent, &format!("{}catalog.json", self.base))?;
        let mut data = Vec::new();
        res.body_mut()
            .as_reader()
            .take(MAX_MANIFEST + 1)
            .read_to_end(&mut data)
            .map_err(err)?;
        if data.len() as u64 > MAX_MANIFEST {
            return Err("The online catalog is larger than permitted.".into());
        }
        let new: Catalog = serde_json::from_slice(&data).map_err(|_| {
            "Not a supported online catalog. The publishing endpoint may not be ready."
        })?;
        if !valid_catalog(&new) {
            return Err("The online catalog did not pass the validation checks.".into());
        }
        fs::create_dir_all(&self.root).map_err(err)?;
        write_json(&self.root.join("catalog.json"), &new)?;
        let len = new.books.len();
        *self.catalog.lock().unwrap() = Some(new);
        let books: Vec<_> = self.installed.lock().unwrap().values().filter(|v|gloss_pin(&v.book.slug).is_some()).cloned().collect();
        let mut failed=0;
        for item in books {
            let path=self.root.join("versions").join(item.folder);
            if self.fetch_gloss(agent,&item.book.slug,&path).is_err(){failed+=1;}
        }
        let note=if failed==0 { "" } else { " Some offline word meanings could not be downloaded. Text is still available; retry Sync when connected." };
        Ok(format!("Synced catalog: {len} available collections. Install text to read offline.{note}"))
    }
    fn fetch_gloss(&self, agent: &ureq::Agent, slug: &str, directory:&Path) -> Result<bool,String> {
        let Some(pin)=gloss_pin(slug) else {return Ok(false);};
        let final_path=directory.join("gloss1.json");
        if gloss_cache_valid(&final_path,&pin){return Ok(true);}
        let mut res=response(agent,&format!("{}gloss/{}",self.base,pin.path))?;
        let mut bytes=Vec::new();
        res.body_mut().as_reader().take(pin.bytes+1).read_to_end(&mut bytes).map_err(err)?;
        if bytes.len() as u64!=pin.bytes || sha(&Hash::hash(&bytes))!=pin.digest {return Err("Word meanings failed SHA-256 or size checks.".into());}
        let suffix=std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(err)?.as_nanos();
        let tmp=directory.join(format!("gloss1.{}-{suffix}.part",std::process::id()));
        let result=(||{
            let file=OpenOptions::new().write(true).create_new(true).open(&tmp).map_err(err)?;
            let mut file=file;
            file.write_all(&bytes).map_err(err)?;
            file.sync_all().map_err(err)?;
            drop(file);
            fs::rename(&tmp,&final_path).map_err(err)?;
            Ok(true)
        })();
        if result.is_err(){let _=fs::remove_file(&tmp);}
        result
    }
    fn install(&self, agent: &ureq::Agent, slug: &str) -> Result<String, String> {
        let book = {
            self.catalog
                .lock()
                .unwrap()
                .as_ref()
                .and_then(|c| c.books.iter().find(|x| x.slug == slug))
                .cloned()
        }
        .ok_or("Sync before choosing a collection.")?;
        if self
            .installed
            .lock()
            .unwrap()
            .get(slug)
            .is_some_and(|e| e.book.sha256 == book.sha256)
        {
            return Ok("This edition is already installed.".into());
        }
        let versions = self.root.join("versions");
        fs::create_dir_all(&versions).map_err(err)?;
        let lock = self.root.join(".install.lock");
        let f = OpenOptions::new()
            .write(true)
            .create(true)
            .open(lock)
            .map_err(err)?;
        f.try_lock()
            .map_err(|_| "Another app window is installing a collection.")?;
        let serial = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map_err(err)?
            .as_nanos();
        let tmp = self
            .root
            .join(format!("work-{}-{serial}", std::process::id()));
        fs::create_dir(&tmp).map_err(err)?;
        let result = (|| {
            let gz = tmp.join("pack.gz");
            {
                let mut s = self.status.lock().unwrap();
                s.total = book.bytes;
                s.bytes = 0;
            }
            let mut res = response(agent, &format!("{}{}", self.base, book.path))?;
            let mut input = res.body_mut().as_reader();
            let mut output = File::create(&gz).map_err(err)?;
            let mut buf = [0u8; 65536];
            let mut count = 0u64;
            let mut h = Hash::new();
            loop {
                let n = input.read(&mut buf).map_err(err)?;
                if n == 0 {
                    break;
                }
                count += n as u64;
                if count > book.bytes {
                    return Err("Text pack exceeded its pinned size.".into());
                }
                h.update(&buf[..n]);
                output.write_all(&buf[..n]).map_err(err)?;
                self.status.lock().unwrap().bytes = count;
            }
            output.sync_all().map_err(err)?;
            drop(output);
            if count != book.bytes || sha(&h.finalize()) != book.sha256 {
                return Err("Text pack failed SHA-256 or size checks.".into());
            }
            let files = tmp.join("reader");
            fs::create_dir(&files).map_err(err)?;
            let books = unpack(&book, &gz, &files)?;
            let dest = versions.join(folder(&book));
            if !dest.exists() {
                fs::rename(files, &dest).map_err(err)?;
            }
            let mut installed = self.installed.lock().unwrap();
            let mut staged = installed.clone();
            staged.insert(
                slug.into(),
                Installed {
                    book: book.clone(),
                    folder: folder(&book),
                    books,
                },
            );
            write_json(&self.root.join("installed.json"), &staged)?;
            *installed = staged;
            drop(installed);
            let note=match self.fetch_gloss(agent,slug,&dest) {
                Ok(true)=>" Offline word meanings downloaded.",
                Ok(false)=>"",
                Err(_)=>" Text is ready. Offline word meanings could not download; retry Sync when connected.",
            };
            Ok(format!("Installed {}: {} records available offline.{note}",book.title,book.record_count))
        })();
        let _ = fs::remove_dir_all(&tmp);
        result
    }
    pub fn search(&self, q: &str) -> Vec<u8> {
        let Ok(_slot) = self.search_slot.try_lock() else {
            return b"{\"busy\":true,\"total\":0,\"results\":[]}".to_vec();
        };
        let items = self.installed.lock().unwrap().clone();
        let words: Vec<_> = fold(q)
            .split_whitespace()
            .filter(|s| !s.is_empty())
            .take(12)
            .map(str::to_owned)
            .collect();
        let mut list = vec![];
        let mut total = 0usize;
        if !words.is_empty() {
            for e in items.values() {
                for b in 1..=e.books {
                    let folder = self.root.join("versions").join(&e.folder);
                    let p = folder.join(format!("b{b}.json"));
                    let Ok(rows) = read_json::<Vec<Value>>(&p) else {
                        continue;
                    };
                    for r in rows {
                        let ar = r["t"].as_str().unwrap_or("");
                        let en = r["en"].as_str().unwrap_or("");
                        let ur = r["ur"].as_str().unwrap_or("");
                        let hay = fold(&format!("{ar} {en} {ur}"));
                        if !words.iter().all(|t| hay.contains(t)) {
                            continue;
                        }
                        total += 1;
                        if list.len() < 120 {
                            let arabic = q.chars().any(|c| ('؀'..='ۿ').contains(&c));
                            let text = if arabic || en.is_empty() { ar } else { en };
                            list.push(json!({"slug":e.book.slug,"title":e.book.title,"n":r["n"],"snippet":text.chars().take(330).collect::<String>()}));
                        }
                    }
                }
            }
        }
        serde_json::to_vec(&json!({"total":total,"results":list})).unwrap_or_default()
    }
}
fn fold(s: &str) -> String {
    s.chars()
        .filter_map(|c| match c {
            'ؐ'..='ؚ' | 'ـ' | 'ً'..='ٟ' | 'ٰ' | 'ۖ'..='ۭ' | '̀'..='ͯ' => None,
            'أ' | 'إ' | 'آ' | 'ٱ' => Some('ا'),
            'ى' => Some('ي'),
            c if c.is_alphanumeric() => Some(c.to_lowercase().next().unwrap_or(c)),
            _ => Some(' '),
        })
        .collect()
}
fn read_json<T: serde::de::DeserializeOwned>(p: &Path) -> Result<T, String> {
    serde_json::from_reader(File::open(p).map_err(err)?).map_err(err)
}
fn write_json<T: Serialize>(p: &Path, v: &T) -> Result<(), String> {
    let tmp = p.with_extension(format!("{}.temp", std::process::id()));
    let mut f = File::create(&tmp).map_err(err)?;
    serde_json::to_writer(&mut f, v).map_err(err)?;
    f.sync_all().map_err(err)?;
    drop(f);
    fs::rename(tmp, p).map_err(err)
}
fn valid_catalog(c: &Catalog) -> bool {
    let mut seen = HashSet::new();
    c.schema_version == 1
        && token(&c.version)
        && c.books.len() <= 400
        && c.books
            .iter()
            .all(|b| valid_book(b) && seen.insert(&b.slug))
}
fn valid_book(b: &Book) -> bool {
    token(&b.slug)
        && (b.id == b.slug
            || b.id
                .strip_prefix("shamela:")
                .is_some_and(|n| num(n) && b.slug == format!("shamela-{n}")))
        && b.title.chars().count() <= 300
        && !b.title.is_empty()
        && !b.arabic_title.is_empty()
        && b.arabic_title.chars().count() <= 300
        && digest_valid(&b.sha256)
        && digest_valid(&b.decoded_sha256)
        && (b.sha256.len() == 64
            && b.path == format!("packs/{}-{}.jsonl.gz", b.slug, &b.sha256[..16])
            || cfg!(feature = "qa-fixture") && b.path == format!("packs/{}.jsonl.gz", b.slug))
        && b.bytes >= 20
        && b.bytes <= MAX_GZ
        && b.decoded_bytes >= 20
        && b.decoded_bytes <= MAX_DECODED
        && b.record_count > 0
        && b.record_count <= 45_000
        && !b.languages.is_empty()
        && b.languages.len() <= 3
        && b.languages
            .iter()
            .all(|a| matches!(a.as_str(), "ar" | "en" | "ur"))
}
fn agent() -> ureq::Agent {
    ureq::Agent::config_builder()
        .max_redirects(0)
        .http_status_as_error(false)
        .timeout_connect(Some(Duration::from_secs(8)))
        .timeout_recv_body(Some(Duration::from_secs(65)))
        .build()
        .into()
}
fn response(agent: &ureq::Agent, url: &str) -> Result<wry::http::Response<ureq::Body>, String> {
    let res = agent
        .get(url)
        .header("Accept-Encoding", "identity")
        .header("User-Agent", "Hadith.to-Desktop/0.5")
        .call()
        .map_err(|e| format!("Cannot reach the catalog source: {e}"))?;
    if res.status().as_u16() != 200 {
        return Err(format!("The source returned HTTP {}. If the app is online, the desktop catalog may not be published yet.",res.status()));
    }
    Ok(res)
}
fn folder(b: &Book) -> String {
    format!("{}-{}", b.slug, &b.sha256[..16])
}
fn unpack(book: &Book, gz: &Path, dest: &Path) -> Result<usize, String> {
    let unzip = GzDecoder::new(File::open(gz).map_err(err)?);
    let mut buf = BufReader::new(unzip.take(book.decoded_bytes + 1));
    let mut line = Vec::new();
    let mut total = 0_u64;
    let mut count = 0_usize;
    let mut h = Hash::new();
    let mut keys = HashSet::new();
    let mut index = Vec::new();
    let mut rows = Vec::new();
    let mut ids = Vec::new();
    let mut ch: Option<String> = None;
    let mut title = String::new();
    let mut part = 1;
    fn flush(
        dest: &Path,
        p: usize,
        rows: &mut Vec<Value>,
        ids: &mut Vec<String>,
        ix: &mut Vec<Value>,
        title: &str,
    ) -> Result<(), String> {
        if rows.is_empty() {
            return Ok(());
        }
        write_json(&dest.join(format!("b{p}.json")), rows)?;
        ix.push(json!({"id":p,"t":title,"ns":ids.join(",")}));
        rows.clear();
        ids.clear();
        Ok(())
    }
    loop {
        line.clear();
        let n = (&mut buf)
            .take(512_001)
            .read_until(b'\n', &mut line)
            .map_err(err)?;
        if n == 0 {
            break;
        }
        total += n as u64;
        if n > 512_000 || total > book.decoded_bytes {
            return Err("Decoded text exceeded its size ceiling.".into());
        }
        h.update(&line);
        let r: Row =
            serde_json::from_slice(&line).map_err(|_| "A narration record is not valid JSON.")?;
        let (cid, key) =
            r.id.rsplit_once(':')
                .ok_or("A narration is missing its stable ID.")?;
        if cid != book.id || !num(key) || !num(&r.number) || !keys.insert(key.to_owned()) {
            return Err("A narration ID is invalid or duplicated.".into());
        }
        if !book.id.starts_with("shamela:") && key != r.number {
            return Err("The canonical number does not match its source ID.".into());
        }
        count += 1;
        if count > book.record_count {
            return Err("Unexpected narration count.".into());
        }
        if ch != r.chapter_id || rows.len() >= 128 {
            if !rows.is_empty() {
                flush(dest, part, &mut rows, &mut ids, &mut index, &title)?;
                part += 1
            }
            ch = r.chapter_id.clone();
        }
        title = r
            .chapter_title
            .filter(|t| !t.is_empty() && t.chars().count() <= 250)
            .unwrap_or_else(|| book.title.clone());
        let unavailable = r.arabic.is_empty() && r.english.is_empty() && r.urdu.is_empty();
        rows.push(json!({"n":key,"t":r.arabic,"en":r.english,"ur":r.urdu,"sourceId":r.id,"sourceNumber":r.number,"offlineTextUnavailable":unavailable}));
        ids.push(key.to_owned());
    }
    if total != book.decoded_bytes
        || sha(&h.finalize()) != book.decoded_sha256
        || count != book.record_count
    {
        return Err("Decoded checksum or narration count did not match.".into());
    }
    flush(dest, part, &mut rows, &mut ids, &mut index, &title)?;
    write_json(&dest.join("index.json"), &json!({"base":"","books":index}))?;
    Ok(index.len())
}

#[cfg(test)]
mod sync_tests {
    use super::*;
    #[test]
    fn synthetic_pack_indexes_stable_ids_and_rejects_wrong_digest() {
        use flate2::{write::GzEncoder, Compression};
        let rows = concat!(
            "{\"id\":\"fixture:1\",\"number\":\"1\",\"arabic\":\"synthetic one\",\"chapterId\":\"a\"}\n",
            "{\"id\":\"fixture:2\",\"number\":\"2\",\"arabic\":\"synthetic two\",\"chapterId\":\"b\"}\n",
        )
        .as_bytes();
        let mut zip = GzEncoder::new(Vec::new(), Compression::default());
        zip.write_all(rows).unwrap();
        let compressed = zip.finish().unwrap();
        let sha256 = sha(&Hash::hash(&compressed));
        let mut book = Book {
            id: "fixture".into(),
            slug: "fixture".into(),
            title: "Synthetic test".into(),
            arabic_title: "Synthetic fixture".into(),
            path: format!("packs/fixture-{}.jsonl.gz", &sha256[..16]),
            bytes: compressed.len() as u64,
            sha256,
            decoded_bytes: rows.len() as u64,
            decoded_sha256: sha(&Hash::hash(rows)),
            record_count: 2,
            languages: vec!["ar".into()],
        };
        assert!(valid_book(&book));
        let p = std::env::temp_dir().join(format!("hadith-synthetic-sync-{}", std::process::id()));
        fs::create_dir(&p).unwrap();
        let gz = p.join("fixture.jsonl.gz");
        fs::write(&gz, compressed).unwrap();
        let valid = p.join("valid");
        fs::create_dir(&valid).unwrap();
        assert_eq!(unpack(&book, &gz, &valid).unwrap(), 2);
        let index: Value = read_json(&valid.join("index.json")).unwrap();
        let chapter: Value = read_json(&valid.join("b2.json")).unwrap();
        assert_eq!(index["books"][0]["ns"], "1");
        assert_eq!(index["books"][1]["ns"], "2");
        assert_eq!(chapter[0]["sourceId"], "fixture:2");

        let rejected = p.join("rejected");
        fs::create_dir(&rejected).unwrap();
        book.decoded_sha256 = "0".repeat(64);
        assert_eq!(
            unpack(&book, &gz, &rejected).unwrap_err(),
            "Decoded checksum or narration count did not match."
        );
        assert!(!rejected.join("index.json").exists());

        for name in ["valid/index.json", "valid/b1.json", "valid/b2.json",
                     "rejected/b1.json", "fixture.jsonl.gz"] {
            fs::remove_file(p.join(name)).unwrap();
        }
        fs::remove_dir(valid).unwrap();
        fs::remove_dir(rejected).unwrap();
        fs::remove_dir(p).unwrap();
    }

    #[test]
    fn public_candidate_packs_match_windows_installer() {
        let Ok(folder) = std::env::var("HADITH_TEST_CANDIDATE") else {
            return;
        };
        let root = PathBuf::from(folder);
        let c: Catalog = read_json(&root.join("catalog.json")).unwrap();
        assert!(valid_catalog(&c));
        let p = std::env::temp_dir().join(format!("hadith-install-review-{}", std::process::id()));
        fs::create_dir(&p).unwrap();
        let mut count = 0;
        for b in &c.books {
            let source = root.join(&b.path);
            let mut raw = File::open(&source).unwrap();
            let mut h = Hash::new();
            let mut bytes = 0;
            let mut buf = [0u8; 65536];
            loop {
                let n = raw.read(&mut buf).unwrap();
                if n == 0 {
                    break;
                }
                h.update(&buf[..n]);
                bytes += n as u64;
            }
            assert_eq!(bytes, b.bytes, "size {}", b.slug);
            assert_eq!(sha(&h.finalize()), b.sha256, "SHA {}", b.slug);
            let dir = p.join(&b.slug);
            fs::create_dir(&dir).unwrap();
            let n = unpack(b, &source, &dir).unwrap_or_else(|e| panic!("{}: {e}", b.slug));
            assert!(n > 0);
            count += b.record_count;
        }
        assert_eq!(c.books.len(), 48);
        println!(
            "Accepted and compiled {} versioned packs; {} stable source records.",
            c.books.len(),
            count
        );
    }
}
