use crate::downloads::{Downloads, Track};
use serde::Deserialize;
use std::{
    fs::{self, OpenOptions},
    io,
    os::windows::{process::CommandExt},
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::{Arc, Mutex},
};
use windows_sys::Win32::{Foundation::HWND, UI::Controls::Dialogs::*};

#[derive(Default)]
pub struct Export(Mutex<&'static str>);

#[derive(Deserialize)]
struct Request {
    action: String,
    id: String,
}

impl Export {
    fn set(&self, phase: &'static str) {
        *self.0.lock().unwrap() = phase;
    }
    pub fn json(&self) -> Vec<u8> {
        serde_json::to_vec(&serde_json::json!({"phase": *self.0.lock().unwrap()})).unwrap_or_default()
    }
    pub fn dispatch(self: &Arc<Self>, payload: &str, hwnd: HWND, dl: &Downloads) -> bool {
        if payload.len() > 256 { return false; }
        let Ok(req) = serde_json::from_str::<Request>(payload) else { return false };
        if req.action != "export-mp3" { return false; }
        {
            let mut s = self.0.lock().unwrap();
            if *s == "working" { return true; }
            *s = "working";
        }
        let Some((track, source)) = dl.export_source(&req.id) else {
            self.set("not-saved");
            return true;
        };
        let encoder = if track.shared.is_some() {
            let Some(exe) = ffmpeg_path() else {
                self.set("needs-ffmpeg");
                return true;
            };
            Some(exe)
        } else { None };
        let name = format!("{}-{}-{}.mp3", track.collection, track.number, track.language);
        let Some(output) = save_dialog(hwnd, &name) else {
            self.set("canceled");
            return true;
        };
        let protected = dl.root().canonicalize().ok();
        let parent = output.parent().and_then(|p| p.canonicalize().ok());
        if !output.is_absolute() || parent.is_none()
            || output.file_name().is_none_or(|f| f.to_string_lossy().contains(':'))
            || output.extension().is_none_or(|x| !x.eq_ignore_ascii_case("mp3"))
            || protected.zip(parent).is_some_and(|(root,p)| p.starts_with(root))
        {
            self.set("unsupported-location");
            return true;
        }
        let status = self.clone();
        std::thread::spawn(move || {
            status.set(match write_mp3(&source, &output, &track, encoder.as_deref()) {
                Ok(()) => "saved",
                Err(e) if e.kind() == io::ErrorKind::AlreadyExists => "file-exists",
                Err(_) => "error",
            });
        });
        true
    }
}

fn ffmpeg_path() -> Option<PathBuf> {
    // Do not search the current directory, the portable app's directory or arbitrary
    // PATH entries. Use official package manager/system install roots only.
    let mut roots = Vec::new();
    if let Some(local) = std::env::var_os("LOCALAPPDATA") {
        roots.push(PathBuf::from(local).join("Microsoft").join("WinGet").join("Packages"));
    }
    if let Some(pf) = std::env::var_os("ProgramFiles") {
        let pf = PathBuf::from(pf);
        roots.push(pf.join("WinGet").join("Packages"));
        roots.push(pf.join("FFmpeg"));
    }
    let app_dir = std::env::current_exe().ok()
        .and_then(|p| p.parent()?.canonicalize().ok())?;
    let roots: Vec<_> = roots.into_iter().filter_map(|p| p.canonicalize().ok()).collect();
    let allowed = |exe: PathBuf| exe.canonicalize().ok().filter(|p| p.is_file()
        && !p.starts_with(&app_dir)
        && roots.iter().any(|root| p.starts_with(root)));
    for d in std::env::split_paths(&std::env::var_os("PATH")?) {
        if d.is_absolute() {
            if let Some(exe) = allowed(d.join("ffmpeg.exe")) { return Some(exe); }
        }
    }
    // Also discover a new WinGet installation without requiring a fresh PATH.
    for root in roots.iter() {
        for package in fs::read_dir(root).into_iter().flatten().flatten() {
            let name = package.file_name().to_string_lossy().to_ascii_lowercase();
            if !(name.starts_with("gyan.ffmpeg") || name.starts_with("btbn.ffmpeg")) { continue; }
            for version in fs::read_dir(package.path()).into_iter().flatten().flatten() {
                if let Some(exe) = allowed(version.path().join("bin").join("ffmpeg.exe")) { return Some(exe); }
            }
        }
        if let Some(exe) = allowed(root.join("bin").join("ffmpeg.exe")) { return Some(exe); }
    }
    None
}

fn save_dialog(hwnd: HWND, name: &str) -> Option<PathBuf> {
    let w = |s: &str| -> Vec<u16> { s.encode_utf16().chain([0]).collect() };
    let filter = w("MP3 audio (*.mp3)\0*.mp3\0");
    let ext = w("mp3");
    let title = w("Export narration as MP3");
    let suggested = w(name);
    let mut file = vec![0u16; 32768];
    file[..suggested.len()].copy_from_slice(&suggested);
    let mut ofn: OPENFILENAMEW = unsafe { std::mem::zeroed() };
    ofn.lStructSize = std::mem::size_of_val(&ofn) as u32;
    ofn.hwndOwner = hwnd;
    ofn.lpstrFilter = filter.as_ptr();
    ofn.lpstrFile = file.as_mut_ptr();
    ofn.nMaxFile = file.len() as u32;
    ofn.lpstrDefExt = ext.as_ptr();
    ofn.lpstrTitle = title.as_ptr();
    ofn.Flags = OFN_EXPLORER | OFN_NOCHANGEDIR | OFN_PATHMUSTEXIST | OFN_HIDEREADONLY | OFN_NOREADONLYRETURN;
    if unsafe { GetSaveFileNameW(&mut ofn) } == 0 { return None; }
    let end = file.iter().position(|x| *x == 0)?;
    use std::os::windows::ffi::OsStringExt;
    Some(std::ffi::OsString::from_wide(&file[..end]).into())
}

fn ms(n: u64) -> String { format!("{}.{:03}", n / 1000, n % 1000) }

fn write_mp3(source: &Path, output: &Path, track: &Track, encoder: Option<&Path>) -> io::Result<()> {
    let f = OpenOptions::new().write(true).create_new(true).open(output)?;
    let result = (|| {
        if let Some(exe) = encoder {
            let (start, end) = track.start_ms.zip(track.end_ms)
                .ok_or_else(|| io::Error::new(io::ErrorKind::InvalidData, "Missing verified timing"))?;
            if !Command::new(exe)
                .args(["-nostdin", "-hide_banner", "-loglevel", "error", "-xerror", "-protocol_whitelist", "file,pipe", "-ss", &ms(start), "-f", "mp3", "-i"])
                .arg(source)
                .args(["-t", &ms(end - start), "-map", "0:a:0", "-map_metadata", "-1", "-c:a", "libmp3lame", "-q:a", "3", "-f", "mp3", "pipe:1"])
                .stdin(Stdio::null()).stdout(Stdio::from(f)).stderr(Stdio::null())
                .creation_flags(0x08000000) // CREATE_NO_WINDOW
                .status()?.success()
            {
                return Err(io::Error::other("MP3 encoder failed"));
            }
            if fs::metadata(output)?.len() < 256 {
                return Err(io::Error::other("No audio in encoded excerpt"));
            }
        } else {
            let mut f = f;
            if io::copy(&mut fs::File::open(source)?, &mut f)? != track.bytes {
                return Err(io::Error::other("Verified MP3 changed during export"));
            }
            f.sync_all()?;
        }
        Ok(())
    })();
    if result.is_err() {
        let _ = fs::remove_file(output); // only the newly created, never an existing file
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn export_real_local_fixtures() {
        let Some(fixture) = std::env::var_os("HADITH_EXPORT_QA_FIXTURE") else { return; };
        let base = PathBuf::from(fixture);
        let dl = Downloads::load(&base).unwrap();
        let out = base.join(format!("export-qa-{}", std::process::id()));
        fs::create_dir(&out).unwrap();
        let (en, source) = dl.export_source("nawawi40:en:1").unwrap();
        let english = out.join("nawawi40-1-en.mp3");
        write_mp3(&source, &english, &en, None).unwrap();
        assert_eq!(fs::read(&english).unwrap(), fs::read(&source).unwrap());
        assert_eq!(write_mp3(&source, &english, &en, None).unwrap_err().kind(), io::ErrorKind::AlreadyExists);
        assert!(dl.export_source("nawawi40:ur:1").is_none());
        assert!(dl.export_source(r"../nawawi40:en:1").is_none());
        let exe = ffmpeg_path().expect("QA requires WinGet FFmpeg");
        for (number, a, b) in [(1, 4100, 40490), (2, 46420, 92720)] {
            let (cue, source) = dl.export_source(&format!("bukhari:ur:{number}")).unwrap();
            assert_eq!(cue.start_ms.zip(cue.end_ms), Some((a,b)));
            let path = out.join(format!("bukhari-{number}-ur.mp3"));
            let original = fs::metadata(&source).unwrap().modified().unwrap();
            write_mp3(&source, &path, &cue, Some(&exe)).unwrap();
            assert_eq!(fs::metadata(&source).unwrap().modified().unwrap(), original);
            let pcm = Command::new(&exe).args(["-v","error","-i"]).arg(&path)
                .args(["-f","s16le","-ac","1","-ar","16000","pipe:1"]).output().unwrap();
            assert!(pcm.status.success());
            let duration = pcm.stdout.len() as f64 / 32000.0;
            assert!((duration - (b-a) as f64 / 1000.0).abs() < 0.08, "{duration}");
            assert!(fs::metadata(&path).unwrap().len() < cue.bytes / 5);
            println!("{number}: cue={a}-{b} decoded={duration:.3}s saved_bytes={}", fs::metadata(&path).unwrap().len());
        }
        println!("Nawawi 1 English export: {} exact bytes", en.bytes);
    }
}
