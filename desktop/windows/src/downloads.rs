use hmac_sha256::Hash as Sha256;
use serde::{Deserialize, Serialize};
use std::{
    collections::BTreeMap,
    fs::{self, File, OpenOptions},
    io::{Read, Seek, SeekFrom, Write},
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicU8, Ordering},
        Arc, Mutex,
    },
    time::Duration,
};
const MAX_TRACK: u64 = 128 * 1024 * 1024;
const HOSTS: [&str; 2] = ["https://media.hadith.to/", "https://cdn.hadith.to/"];
#[derive(Clone, Serialize, Deserialize)]
pub struct Track {
    pub id: String,
    pub collection: String,
    pub number: String,
    pub language: String,
    pub url: String,
    pub bytes: u64,
    #[serde(default)]
    pub etag: Option<String>,
    #[serde(default)]
    pub sha256: Option<String>,
    #[serde(default)]
    pub shared: Option<String>,
    #[serde(default)]
    pub start_ms: Option<u64>,
    #[serde(default)]
    pub end_ms: Option<u64>,
}
#[derive(Serialize, Clone, Default)]
struct State {
    phase: String,
    error: Option<String>,
    done: usize,
    total: usize,
    bytes: u64,
    track_bytes: u64,
    active: Option<String>,
    verified: Vec<String>,
}
pub struct Downloads {
    root: PathBuf,
    tracks: BTreeMap<String, Track>,
    state: Mutex<State>,
    signal: AtomicU8,
    pending: Mutex<Option<Vec<Track>>>,
}
fn token(s: &str) -> bool {
    !s.is_empty()
        && s.len() < 70
        && s.bytes()
            .all(|x| x.is_ascii_lowercase() || x.is_ascii_digit() || x == b'-')
}
fn acceptable(t: &Track) -> bool {
    (match (&t.shared, t.start_ms, t.end_ms) {
        (None, None, None) => true,
        (Some(name), Some(a), Some(b)) => token(name) && b > a && b - a <= 3_600_000,
        _ => false,
    }) && token(&t.collection)
        && token(&t.number)
        && matches!(t.language.as_str(), "ar" | "en" | "ur")
        && t.id == format!("{}:{}:{}", t.collection, t.language, t.number)
        && HOSTS
            .iter()
            .find_map(|h| t.url.strip_prefix(h))
            .is_some_and(|s| {
                s.ends_with(".mp3")
                    && !s.contains(['?', '#', '%', '\\', ':'])
                    && !s.split('/').any(|p| p.is_empty() || p == "." || p == "..")
            })
        && (256..=MAX_TRACK).contains(&t.bytes)
        && t.etag
            .as_ref()
            .is_some_and(|s| s.starts_with('"') && s.ends_with('"') && !s.contains(['\r', '\n']))
}
impl Downloads {
    pub fn load(base: &Path) -> Result<Arc<Self>, String> {
        let tracks: Vec<Track> =
            serde_json::from_slice(include_bytes!("../portable/site/allowed-downloads.json"))
                .map_err(|e| e.to_string())?;
        let root = base.join("downloads");
        let mut index = BTreeMap::new();
        for t in tracks {
            if !acceptable(&t) || index.insert(t.id.clone(), t).is_some() {
                return Err("Invalid pinned download inventory".into());
            }
        }
        let this = Arc::new(Self {
            root,
            tracks: index,
            state: Mutex::new(State {
                phase: "idle".into(),
                ..Default::default()
            }),
            signal: AtomicU8::new(0),
            pending: Mutex::new(None),
        });
        let known: Vec<_> = this
            .tracks
            .values()
            .filter(|t| this.present(t))
            .map(|t| t.id.clone())
            .collect();
        this.state.lock().unwrap().verified = known;
        Ok(this)
    }
    fn destination(&self, t: &Track) -> PathBuf {
        self.root
            .join(&t.collection)
            .join(&t.language)
            .join(format!("{}.mp3", t.shared.as_deref().unwrap_or(&t.number)))
    }
    fn present(&self, t: &Track) -> bool {
        let dst = self.destination(t);
        fs::metadata(&dst)
            .ok()
            .is_some_and(|m| m.is_file() && m.len() == t.bytes)
            && fs::read_to_string(dst.with_extension("verified"))
                .ok()
                .and_then(|s| serde_json::from_str::<Saved>(&s).ok())
                .is_some_and(|r| {
                    r.bytes == t.bytes
                        && r.etag == t.etag
                        && r.source == t.url
                        && r.sha256.len() == 64
                })
    }
    pub fn playable(&self, segments: &str) -> Option<PathBuf> {
        let mut p = segments.split('/');
        let (c, l, n) = (p.next()?, p.next()?, p.next()?.strip_suffix(".mp3")?);
        if p.next().is_some() {
            return None;
        }
        let t = self.tracks.get(&format!("{c}:{l}:{n}")).or_else(|| {
            self.tracks
                .values()
                .find(|t| t.collection == c && t.language == l && t.shared.as_deref() == Some(n))
        })?;
        if !self.state.lock().unwrap().verified.contains(&t.id) {
            return None;
        }
        if !self.present(t) {
            return None;
        }
        self.destination(t).canonicalize().ok().filter(|d| {
            self.root
                .canonicalize()
                .ok()
                .is_some_and(|r| d.starts_with(r))
        })
    }
    pub fn export_source(&self, id: &str) -> Option<(Track, PathBuf)> {
        let t = self.tracks.get(id)?;
        let storage_name = t.shared.as_deref().unwrap_or(&t.number);
        let p = self.playable(&format!("{}/{}/{}.mp3", t.collection, t.language, storage_name))?;
        Some((t.clone(), p))
    }
    pub fn busy(&self)->bool{self.state.lock().unwrap().phase=="running"}
    pub fn root(&self) -> &Path {
        &self.root
    }
    pub fn state_json(&self) -> Vec<u8> {
        serde_json::to_vec(&*self.state.lock().unwrap()).unwrap_or_default()
    }
    pub fn control(self: &Arc<Self>, payload: &str) {
        if payload.len() > 512 {
            return;
        }
        let Ok(r) = serde_json::from_str::<Command>(payload) else {
            return;
        };
        match r.action.as_str() {
            "pause" => {
                if self.state.lock().unwrap().phase == "running" {
                    self.signal.store(1, Ordering::Release);
                }
            }
            "cancel" => {
                self.signal.store(2, Ordering::Release);
                let mut s = self.state.lock().unwrap();
                if s.phase == "paused" {
                    s.phase = "canceled".into();
                }
            }
            "resume" => {
                let jobs = { self.pending.lock().unwrap().clone() };
                if let Some(ts) = jobs {
                    self.start(ts);
                }
            }
            "start" => {
                let jobs = if let Some(id) = r.id {
                    self.tracks.get(&id).into_iter().cloned().collect()
                } else if let (Some(c), Some(l)) = (r.collection, r.language) {
                    self.tracks
                        .values()
                        .filter(|t| {
                            t.collection == c
                                && (l == "all" || t.language == l)
                                && r.number.as_ref().is_none_or(|n| t.number == *n)
                        })
                        .cloned()
                        .collect()
                } else {
                    vec![]
                };
                if !jobs.is_empty() {
                    self.start(jobs)
                }
            }
            _ => {}
        }
    }
    fn start(self: &Arc<Self>, mut jobs: Vec<Track>) {
        let mut seen = std::collections::HashSet::new();
        jobs.retain(|t| seen.insert(t.url.clone()) && !self.present(t));
        jobs.sort_by_key(|t| t.number.parse::<u32>().unwrap_or(u32::MAX));
        {
            let mut s = self.state.lock().unwrap();
            let mut pending = self.pending.lock().unwrap();
            if s.phase == "running" {
                if self.signal.load(Ordering::Acquire) != 0 {
                    return;
                }
                let queue = pending.get_or_insert_with(Vec::new);
                let mut seen: std::collections::HashSet<_> =
                    queue.iter().map(|t| t.url.clone()).collect();
                queue.extend(jobs.into_iter().filter(|t| seen.insert(t.url.clone())));
                s.total = queue.len();
                return;
            }
            if jobs.is_empty() {
                s.phase = "already-saved".into();
                s.active = None;
                s.error = None;
                s.done = 0;
                s.total = 0;
                return;
            }
            s.phase = "running".into();
            s.error = None;
            s.done = 0;
            s.total = jobs.len();
            s.bytes = 0;
            s.track_bytes = 0;
            *pending = Some(jobs);
        }
        self.signal.store(0, Ordering::Release);
        let this = self.clone();
        std::thread::spawn(move || {
            let writer = (|| -> Result<File, String> {
                fs::create_dir_all(&this.root).map_err(err)?;
                let lock = this.root.join(".writer.lock");
                if fs::symlink_metadata(&lock)
                    .ok()
                    .is_some_and(|m| m.file_type().is_symlink())
                {
                    return Err("Unsafe queue lock".into());
                }
                let f = OpenOptions::new()
                    .create(true)
                    .write(true)
                    .open(lock)
                    .map_err(err)?;
                f.try_lock().map_err(|_| {
                    "This portable folder already has a download in progress.".to_string()
                })?;
                Ok(f)
            })();
            let _guard = match writer {
                Ok(f) => f,
                Err(e) => {
                    let mut s = this.state.lock().unwrap();
                    s.phase = "error".into();
                    s.error = Some(e);
                    return;
                }
            };
            let agent = download_agent();
            let mut i = 0;
            loop {
                let t = {
                    let mut s = this.state.lock().unwrap();
                    if this.signal.load(Ordering::Acquire) != 0 {
                        break;
                    }
                    let pending = this.pending.lock().unwrap();
                    let Some(t) = pending.as_ref().and_then(|q| q.get(i)).cloned() else {
                        s.phase = "complete".into();
                        s.active = None;
                        return;
                    };
                    t
                };
                if let Err(e) = this.one(&agent, &t) {
                    if this.signal.load(Ordering::Acquire) == 0 {
                        let mut s = this.state.lock().unwrap();
                        s.phase = "error".into();
                        s.error = Some(e);
                        return;
                    }
                    break;
                }
                let mut s = this.state.lock().unwrap();
                s.done += 1;
                i += 1;
                for a in this
                    .tracks
                    .values()
                    .filter(|a| a.url == t.url && a.etag == t.etag)
                {
                    if !s.verified.contains(&a.id) {
                        s.verified.push(a.id.clone());
                    }
                }
            }
            let mut s = this.state.lock().unwrap();
            s.phase = match this.signal.load(Ordering::Acquire) {
                1 => "paused",
                2 => "canceled",
                _ => "complete",
            }
            .into();
            s.active = None;
        });
    }
    fn one(&self, agent: &ureq::Agent, t: &Track) -> Result<(), String> {
        let dst = self.destination(t);
        let parent = dst.parent().unwrap();
        fs::create_dir_all(parent).map_err(err)?;
        if !parent
            .canonicalize()
            .map_err(err)?
            .starts_with(self.root.canonicalize().map_err(err)?)
        {
            return Err("Download directory moved outside the portable app".into());
        }
        if self.present(t) && trusted_file(&dst, t)?.bytes == t.bytes {
            return Ok(());
        }
        if dst.exists() {
            return Err(
                "Download destination contains an unverified file; won't overwrite it.".into(),
            );
        }
        let version = hex(&Sha256::hash(t.etag.as_deref().unwrap().as_bytes()));
        let part = dst.with_extension(format!("mp3.{}.part", &version[..16]));
        if fs::symlink_metadata(&part)
            .ok()
            .is_some_and(|m| m.file_type().is_symlink())
        {
            return Err("Unsafe partial path".into());
        }
        let mut offset = fs::metadata(&part).map(|m| m.len()).unwrap_or(0);
        if offset >= t.bytes {
            offset = 0;
        }
        {
            let mut s = self.state.lock().unwrap();
            s.active = Some(t.id.clone());
            s.bytes = offset;
            s.track_bytes = t.bytes;
        }
        let etag = t.etag.as_deref().unwrap();
        let mut req = agent
            .get(&t.url)
            .header("If-Match", etag)
            .header("Accept-Encoding", "identity")
            .header("User-Agent", "Hadith.to-Desktop/0.2");
        if offset > 0 {
            req = req.header("Range", format!("bytes={offset}-"));
        }
        let mut res = req.call().map_err(err)?;
        let status = res.status().as_u16();
        if !matches!(status, 200 | 206) {
            return Err(format!(
                "Download source returned HTTP {status}. The partial was kept."
            ));
        }
        if res.headers().get("ETag").and_then(|v| v.to_str().ok()) != Some(etag) {
            return Err("Source version changed or missing; old partial kept.".into());
        }
        if res
            .headers()
            .get("Content-Type")
            .and_then(|v| v.to_str().ok())
            .and_then(|x| x.split(';').next())
            != Some("audio/mpeg")
        {
            return Err("Source did not respond with MPEG audio.".into());
        }
        if status == 200 {
            offset = 0;
        } else if status == 206 && offset > 0 {
            if res
                .headers()
                .get("Content-Range")
                .and_then(|v| v.to_str().ok())
                != Some(format!("bytes {offset}-{}/{}", t.bytes - 1, t.bytes).as_str())
            {
                return Err("Range response did not match the partial file.".into());
            }
        } else {
            return Err(format!("Unexpected HTTP response {status}. Partial kept."));
        }
        if res
            .headers()
            .get("Content-Length")
            .and_then(|h| h.to_str().ok())
            .and_then(|h| h.parse::<u64>().ok())
            .is_some_and(|len| len != t.bytes - offset)
        {
            return Err("Unexpected response length.".into());
        }
        let mut file = OpenOptions::new()
            .create(true)
            .write(true)
            .truncate(offset == 0)
            .open(&part)
            .map_err(err)?;
        file.seek(SeekFrom::Start(offset)).map_err(err)?;
        let mut body = res.body_mut().as_reader();
        let mut buf = [0u8; 65536];
        while offset < t.bytes {
            if self.signal.load(Ordering::Acquire) != 0 {
                file.sync_data().map_err(err)?;
                return Err("Paused or canceled".into());
            }
            let cap = buf.len().min((t.bytes - offset) as usize);
            let n = body.read(&mut buf[..cap]).map_err(err)?;
            if n == 0 {
                return Err("Connection ended early. Resume to retry the remaining bytes.".into());
            }
            file.write_all(&buf[..n]).map_err(err)?;
            offset += n as u64;
            self.state.lock().unwrap().bytes = offset;
        }
        if body.read(&mut buf[..1]).map_err(err)? != 0 {
            return Err("Source is larger than its verified size.".into());
        }
        file.sync_all().map_err(err)?;
        drop(file);
        let receipt = trusted_file(&part, t)?;
        let meta = dst.with_extension("verified");
        let temp = dst.with_extension("verified.part");
        if fs::symlink_metadata(&temp)
            .ok()
            .is_some_and(|m| m.is_file() && !m.file_type().is_symlink())
        {
            fs::remove_file(&temp).map_err(err)?;
        }
        let mut f = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temp)
            .map_err(err)?;
        serde_json::to_writer(&mut f, &receipt).map_err(err)?;
        f.sync_all().map_err(err)?;
        drop(f);
        fs::rename(temp, meta).map_err(err)?;
        fs::rename(&part, &dst).map_err(err)?;
        Ok(())
    }
}
fn download_agent() -> ureq::Agent {
    ureq::Agent::config_builder()
        .max_redirects(0)
        .http_status_as_error(false)
        .timeout_connect(Some(Duration::from_secs(8)))
        .timeout_recv_response(Some(Duration::from_secs(10)))
        .timeout_recv_body(Some(Duration::from_secs(30)))
        .build()
        .into()
}
#[derive(Deserialize)]
struct Command {
    action: String,
    id: Option<String>,
    collection: Option<String>,
    language: Option<String>,
    number: Option<String>,
}
#[derive(Serialize, Deserialize)]
struct Saved {
    source: String,
    etag: Option<String>,
    bytes: u64,
    sha256: String,
}
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}
fn trusted_file(p: &Path, t: &Track) -> Result<Saved, String> {
    let mut f = File::open(p).map_err(err)?;
    let mut head = [0; 10];
    f.read_exact(&mut head).map_err(err)?;
    if !head.starts_with(b"ID3") && !(head[0] == 0xff && head[1] & 0xe0 == 0xe0) {
        return Err("Downloaded bytes are not an MP3 header.".into());
    }
    let mut h = Sha256::new();
    h.update(head);
    let mut count = 10u64;
    let mut b = [0u8; 65536];
    loop {
        let n = f.read(&mut b).map_err(err)?;
        if n == 0 {
            break;
        }
        count += n as u64;
        if count > t.bytes {
            return Err("Invalid length".into());
        }
        h.update(&b[..n]);
    }
    let sha256 = hex(&h.finalize());
    if count != t.bytes || t.sha256.as_ref().is_some_and(|s| s != &sha256) {
        return Err("Track did not match verified length/checksum.".into());
    }
    Ok(Saved {
        source: t.url.clone(),
        etag: t.etag.clone(),
        bytes: count,
        sha256,
    })
}
fn hex(b: &[u8]) -> String {
    b.iter().map(|x| format!("{x:02x}")).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{BufRead, BufReader};
    use std::net::TcpListener;
    fn setup(
        base: &Path,
        size: usize,
        expected_requests: usize,
        corrupt: bool,
    ) -> (
        Arc<Downloads>,
        Track,
        Arc<Mutex<Vec<u64>>>,
        std::thread::JoinHandle<()>,
    ) {
        let s = TcpListener::bind("127.0.0.1:0").unwrap();
        let mut payload = vec![65u8; size];
        payload[..3].copy_from_slice(b"ID3");
        let origin = format!("http://{}/fixture.mp3", s.local_addr().unwrap());
        let t = Track {
            id: "fixture:en:1".into(),
            collection: "fixture".into(),
            number: "1".into(),
            language: "en".into(),
            url: origin,
            bytes: size as u64,
            etag: Some("\"fixture-rev\"".into()),
            sha256: Some(hex(&Sha256::hash(&payload))),
            shared: None,
            start_ms: None,
            end_ms: None,
        };
        let d = Arc::new(Downloads {
            root: base.join("downloads"),
            tracks: BTreeMap::new(),
            state: Mutex::new(State::default()),
            signal: AtomicU8::new(0),
            pending: Mutex::new(None),
        });
        if corrupt {
            payload[100] ^= 1;
        }
        let seen: Arc<Mutex<Vec<u64>>> = Arc::new(Mutex::new(Vec::new()));
        let inspect = seen.clone();
        let handle = std::thread::spawn(move || {
            for _ in 0..expected_requests {
                let (mut c, _) = s.accept().unwrap();
                let mut reader = BufReader::new(c.try_clone().unwrap());
                let mut from = 0usize;
                loop {
                    let mut line = String::new();
                    reader.read_line(&mut line).unwrap();
                    let low = line.trim().to_ascii_lowercase();
                    if let Some(v) = low.strip_prefix("range: bytes=") {
                        from = v.trim_end_matches('-').parse().unwrap();
                    }
                    if low.is_empty() {
                        break;
                    }
                }
                inspect.lock().unwrap().push(from as u64);
                let rang = if from > 0 {
                    format!("Content-Range: bytes {from}-{}/{}\r\n", size - 1, size)
                } else {
                    String::new()
                };
                let status = if from > 0 {
                    "206 Partial Content"
                } else {
                    "200 OK"
                };
                write!(c,"HTTP/1.1 {status}\r\nContent-Type: audio/mpeg\r\nContent-Length: {}\r\nETag: \"fixture-rev\"\r\n{rang}Connection: close\r\n\r\n",size-from).unwrap();
                for b in payload[from..].chunks(65536) {
                    if c.write_all(b).is_err() {
                        break;
                    }
                    if size > 1048576 {
                        std::thread::sleep(Duration::from_millis(5));
                    }
                }
            }
        });
        (d, t, seen, handle)
    }
    fn temp(n: &str) -> PathBuf {
        let ms = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        std::env::temp_dir().join(format!("hadith-dl-test-{}-{n}-{ms}", std::process::id()))
    }
    #[test]
    fn local_small_and_corrupt() {
        for corrupt in [false, true] {
            let p = temp("small");
            let (d, t, seen, h) = setup(&p, 32768, 1, corrupt);
            let a = download_agent();
            let got = d.one(&a, &t);
            h.join().unwrap();
            assert_eq!(*seen.lock().unwrap(), vec![0]);
            assert_eq!(got.is_err(), corrupt);
            assert_eq!(d.present(&t), !corrupt);
            if corrupt {
                assert!(!d.destination(&t).exists());
            }
        }
    }
    #[test]
    fn resumes_after_pause_then_cancels_cleanly() {
        let p = temp("resume");
        let (d, t, seen, h) = setup(&p, 8 * 1024 * 1024, 2, false);
        let a = download_agent();
        let stop = d.clone();
        let signal = std::thread::spawn(move || loop {
            let x = stop.state.lock().unwrap().bytes;
            if x >= 128 * 1024 {
                stop.signal.store(1, Ordering::Release);
                break;
            }
            std::thread::sleep(Duration::from_millis(2));
        });
        assert!(d.one(&a, &t).is_err());
        signal.join().unwrap();
        let offset = d.state.lock().unwrap().bytes;
        assert!(offset > 0 && offset < t.bytes);
        assert!(!d.destination(&t).exists());
        d.signal.store(0, Ordering::Release);
        assert!(d.one(&a, &t).is_ok());
        h.join().unwrap();
        assert_eq!(*seen.lock().unwrap(), vec![0, offset]);
        assert!(d.present(&t));
        assert_eq!(
            trusted_file(&d.destination(&t), &t).unwrap().sha256,
            t.sha256.clone().unwrap()
        );
        d.control("{\"action\":\"cancel\"}");
        assert_eq!(d.signal.load(Ordering::Acquire), 2);
        assert!(d.present(&t)); // cancel never deletes a verified track
    }
}
