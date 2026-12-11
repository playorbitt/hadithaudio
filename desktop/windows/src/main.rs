#![windows_subsystem = "windows"]
mod downloads;
mod exports;
mod updater;
mod library_sync;
use percent_encoding::percent_decode_str;
use raw_window_handle::{
    HandleError, HasWindowHandle, RawWindowHandle, Win32WindowHandle, WindowHandle,
};
use std::{
    borrow::Cow,
    fs::{self, File},
    io::{Read, Seek, SeekFrom},
    num::NonZeroIsize,
    path::{Path, PathBuf},
    ptr::{null, null_mut},
};
use windows_sys::Win32::{
    Foundation::*, Graphics::Gdi::*, System::LibraryLoader::*, UI::WindowsAndMessaging::*,
};
use wry::{
    http::{self, Request, Response},
    WebViewBuilder, WebViewBuilderExtWindows,
};
const POLICY:&str="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; media-src 'self' blob:; connect-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'self'; form-action 'self'";
const START: &str = "http://hadith.localhost/";
struct Host(HWND);
impl HasWindowHandle for Host {
    fn window_handle(&self) -> Result<WindowHandle<'_>, HandleError> {
        let h = Win32WindowHandle::new(
            NonZeroIsize::new(self.0 as isize).ok_or(HandleError::Unavailable)?,
        );
        Ok(unsafe { WindowHandle::borrow_raw(RawWindowHandle::Win32(h)) })
    }
}
fn ws(s: &str) -> Vec<u16> {
    s.encode_utf16().chain([0]).collect()
}
fn json_response(body: Vec<u8>) -> Response<Cow<'static, [u8]>> {
    Response::builder()
        .status(200)
        .header("Content-Type", "application/json; charset=utf-8")
        .header("Cache-Control", "no-store")
        .header("Content-Security-Policy", POLICY)
        .body(Cow::Owned(body))
        .unwrap()
}
fn error(status: u16, msg: &str) -> Response<Cow<'static, [u8]>> {
    Response::builder()
        .status(status)
        .header("Content-Type", "text/plain; charset=utf-8")
        .body(Cow::Owned(msg.as_bytes().to_vec()))
        .unwrap()
}
fn mime(p: &Path) -> &'static str {
    match p.extension().and_then(|x| x.to_str()).unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "ico" => "image/x-icon",
        "woff2" => "font/woff2",
        "mp3" => "audio/mpeg",
        _ => "application/octet-stream",
    }
}
fn filepath(root: &Path, req: &str) -> Option<PathBuf> {
    let path = percent_decode_str(req).decode_utf8().ok()?;
    if path.contains(['\\', ':', '\0']) {
        return None;
    }
    let mut out = root.to_path_buf();
    let mut pieces = 0;
    for p in path.split('/').filter(|x| !x.is_empty()) {
        if p == "." || p == ".." || p.ends_with(['.', ' ']) || p.starts_with('.') {
            return None;
        }
        pieces += 1;
        out.push(p);
    }
    if pieces == 0 {
        return Some(root.join("index.html"));
    }
    if out.is_file() {
        return out.canonicalize().ok().filter(|x| x.starts_with(root));
    }
    if out.extension().is_none()
        && !matches!(
            path.split('/').nth(1),
            Some("d" | "s" | "audio" | "audio-index" | "fonts" | "ed")
        )
    {
        return Some(root.join("index.html"));
    }
    Some(out)
}
fn media_range(header: &str, len: u64) -> Option<(u64, u64)> {
    let (a, b) = header.strip_prefix("bytes=")?.split_once('-')?;
    if len == 0 {
        return None;
    }
    if a.is_empty() {
        let tail = b.parse::<u64>().ok()?;
        if tail == 0 {
            return None;
        }
        return Some((len.saturating_sub(tail), len - 1));
    }
    let a = a.parse::<u64>().ok()?;
    let b = if b.is_empty() {
        len - 1
    } else {
        b.parse::<u64>().ok()?.min(len - 1)
    };
    if a > b {
        return None;
    }
    Some((a, b))
}
fn serve(root: &Path, req: Request<Vec<u8>>) -> Response<Cow<'static, [u8]>> {
    if req.method() != http::Method::GET && req.method() != http::Method::HEAD {
        return error(405, "Offline files are read-only.");
    }
    let packaged: Option<(&'static str, &'static [u8])> = match req.uri().path() {
        "/fonts/noto-nastaliq-urdu-arabic.woff2" => Some(("font/woff2", include_bytes!("../resources/noto-nastaliq-urdu-arabic.woff2"))),
        "/fonts/noto-nastaliq-urdu-OFL.txt" => Some(("text/plain; charset=utf-8", include_bytes!("../resources/noto-nastaliq-urdu-OFL.txt"))),
        _ => None,
    };
    if let Some((mime, bytes)) = packaged {
        return Response::builder().status(200).header("Content-Type", mime)
            .header("Content-Length", bytes.len().to_string())
            .body(Cow::Borrowed(if req.method()==http::Method::HEAD {&[] as &[u8]} else {bytes})).unwrap();
    }
    let Some(file) = filepath(root, req.uri().path()) else {
        return error(403, "Not an offline route.");
    };
    let Ok(mut f) = File::open(&file) else {
        return error(404, "This file is not in the offline library.");
    };
    let Ok(meta) = f.metadata() else {
        return error(404, "Missing file.");
    };
    if !meta.is_file() {
        return error(404, "Missing file.");
    }
    let len = meta.len();
    let mut b = Response::builder()
        .header("Content-Type", mime(&file))
        .header("Content-Security-Policy", POLICY)
        .header("X-Content-Type-Options", "nosniff")
        .header("Accept-Ranges", "bytes");
    let cap = if mime(&file) == "audio/mpeg" {
        Some(1024_u64 * 1024)
    } else {
        None
    };
    let (first, last) = if let Some(raw) = req.headers().get("range") {
        let Some((a, z)) = raw.to_str().ok().and_then(|s| media_range(s, len)) else {
            return b
                .status(416)
                .header("Content-Range", format!("bytes */{len}"))
                .body(Cow::Borrowed(&[] as &[u8]))
                .unwrap();
        };
        let z = cap
            .map(|limit| z.min(a.saturating_add(limit - 1)))
            .unwrap_or(z);
        b = b
            .status(206)
            .header("Content-Range", format!("bytes {a}-{z}/{len}"));
        (a, z)
    } else if let Some(cap) = cap.filter(|c| *c < len && req.method() == http::Method::GET) {
        b = b
            .status(206)
            .header("Content-Range", format!("bytes 0-{}/{len}", cap - 1));
        (0, cap - 1)
    } else {
        (0, len.saturating_sub(1))
    };
    let take = if len == 0 { 0 } else { last - first + 1 };
    if take > 60_000_000 {
        return error(413, "Offline asset exceeds the local read limit.");
    }
    if req.method() == http::Method::HEAD {
        return b
            .header("Content-Length", take)
            .body(Cow::Borrowed(&[] as &[u8]))
            .unwrap();
    }
    if f.seek(SeekFrom::Start(first)).is_err() {
        return error(500, "Offline read failed.");
    }
    let mut v = Vec::with_capacity(take as usize);
    if f.take(take).read_to_end(&mut v).is_err() {
        return error(500, "Offline read failed.");
    }
    b.header("Content-Length", v.len())
        .body(Cow::Owned(v))
        .unwrap()
}
fn initial_bounds(work: RECT) -> (i32, i32, i32, i32) {
    let width = (work.right - work.left - 16).max(1).min(1280);
    let height = (work.bottom - work.top - 16).max(1).min(870);
    (
        work.left + ((work.right - work.left - width) / 2).max(0),
        work.top + ((work.bottom - work.top - height) / 2).max(0),
        width,
        height,
    )
}
unsafe extern "system" fn wnd(h: HWND, m: u32, w: WPARAM, l: LPARAM) -> LRESULT {
    match m {
        WM_DPICHANGED if l != 0 => {
            let rect = &*(l as *const RECT);
            SetWindowPos(h, null_mut(), rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top,
                SWP_NOZORDER | SWP_NOACTIVATE);
            0
        }
        WM_DESTROY => {
            PostQuitMessage(0);
            0
        }
        _ => DefWindowProcW(h, m, w, l),
    }
}
fn run() -> Result<(), String> {
    if updater::health_if_requested(){return Ok(());}
    if let Some(done)=updater::apply_if_requested(){return done;}
    let base = std::env::current_exe().map_err(|e| e.to_string())?;
    updater::recover_interrupted(base.parent().unwrap());
    let site = base
        .parent()
        .unwrap()
        .join("site")
        .canonicalize()
        .map_err(|e| format!("Keep the site folder beside the EXE. {e}"))?;
    if !site.join("index.html").is_file() {
        return Err("Missing offline website files.".into());
    }
    let lib = library_sync::Library::open(base.parent().unwrap())?;
    if std::env::args_os().nth(1).is_some_and(|s| s == "--check") {
        for p in [
            "/",
            "/catalog",
            "/desktop-downloads.js",
            "/desktop-sync.js",
            "/allowed-downloads.json",
        ] {
            if serve(&site, Request::get(p).body(Vec::new()).unwrap()).status() != 200 {
                return Err(format!("{p}: missing app asset"));
            }
        }
        if site.join("audio").exists() || site.join("d").exists() || site.join("s").exists() {
            return Err("No audio or library files should be present in the portable app.".into());
        }
        fs::write(base.parent().unwrap().join("desktop-smoke.txt"),"PASS: fresh app-only shell, no bundled text or audio, installed library initialization").map_err(|e|e.to_string())?;
        return Ok(());
    }
    lib.autofetch_once();
    let dl = downloads::Downloads::load(base.parent().unwrap())?;
    let export = std::sync::Arc::new(exports::Export::default());
    let export_ipc = export.clone();
    let updater=updater::Updater::new(base.parent().unwrap());
    let updater_ipc=updater.clone();
    let ipc = dl.clone();
    let ipc_library = lib.clone();
    unsafe {
        let instance = GetModuleHandleW(null());
        let c = ws("HadithOfflineWebsiteWin32");
        // Match the Explorer icon resource in the title bar and on the taskbar.
        let app_icon = 101usize as *const u16; // MAKEINTRESOURCEW(101)
        let large_icon = LoadImageW(instance, app_icon, IMAGE_ICON,
            GetSystemMetrics(SM_CXICON), GetSystemMetrics(SM_CYICON), LR_SHARED);
        let small_icon = LoadImageW(instance, app_icon, IMAGE_ICON,
            GetSystemMetrics(SM_CXSMICON), GetSystemMetrics(SM_CYSMICON), LR_SHARED);
        let cls = WNDCLASSW {
            style: CS_HREDRAW | CS_VREDRAW,
            lpfnWndProc: Some(wnd),
            cbClsExtra: 0,
            cbWndExtra: 0,
            hInstance: instance,
            hIcon: if large_icon.is_null() { LoadIconW(null_mut(), IDI_APPLICATION) } else { large_icon },
            hCursor: LoadCursorW(null_mut(), IDC_ARROW),
            hbrBackground: CreateSolidBrush(0xFFFFFF),
            lpszMenuName: null(),
            lpszClassName: c.as_ptr(),
        };
        if RegisterClassW(&cls) == 0 {
            return Err("Could not initialize the desktop window.".into());
        }
        let mut work: RECT = std::mem::zeroed();
        let (x, y, width, height) =
            if SystemParametersInfoW(SPI_GETWORKAREA, 0, (&mut work as *mut RECT).cast(), 0) != 0 {
                initial_bounds(work)
            } else {
                (CW_USEDEFAULT, CW_USEDEFAULT, 960, 620)
            };
        let hwnd = CreateWindowExW(
            0,
            c.as_ptr(),
            ws("Hadith.to Desktop — Offline").as_ptr(),
            WS_OVERLAPPEDWINDOW | WS_CLIPCHILDREN,
            x,
            y,
            width,
            height,
            null_mut(),
            null_mut(),
            instance,
            null(),
        );
        if hwnd.is_null() {
            return Err("Could not open the desktop window.".into());
        }
        if !large_icon.is_null() {
            SendMessageW(hwnd, WM_SETICON, ICON_BIG as usize, large_icon as isize);
        }
        if !small_icon.is_null() {
            SendMessageW(hwnd, WM_SETICON, ICON_SMALL as usize, small_icon as isize);
        }
        let root = site.clone();
        let view=WebViewBuilder::new().with_url("hadith://localhost/")
   .with_asynchronous_custom_protocol("hadith".into(),move |_id,req,responder| {
        let route=req.uri().path().to_owned();
        if route=="/sync-search.json" {
           let q=req.uri().query().and_then(|s|s.strip_prefix("q=")).and_then(|t|percent_decode_str(t).decode_utf8().ok()).map(|x|x.chars().take(200).collect::<String>()).unwrap_or_default();
           let lib=lib.clone();
           std::thread::spawn(move||responder.respond(json_response(lib.search(&q))));
           return;
        }
        let response=if route=="/d/collections.json"{json_response(lib.collections())}
        else if route=="/sync-state.json"{json_response(lib.state())}
        else if route=="/desktop-update-state.json"{json_response(updater.json())}
        else if route=="/export-state.json"{json_response(export.json())}
        else if route=="/download-state.json"{json_response(dl.state_json())}
        else if let Some(rel)=route.strip_prefix("/d/"){
           if let Some((path,file))=lib.book_file(rel){serve(&path,Request::get(format!("/{file}")).body(Vec::new()).unwrap())}
           else{error(404,"Install the collection before reading offline.")}
        }
        else if let Some(item)=route.strip_prefix("/downloads-media/"){
           if dl.playable(item).is_none(){error(404,"This track is not downloaded and verified.")}
           else if let Ok(base)=dl.root().canonicalize(){
                let mut forwarded=Request::builder().uri(format!("/{item}")).method(req.method());
                if let Some(range)=req.headers().get("Range"){forwarded=forwarded.header("Range",range);}
                serve(&base,forwarded.body(Vec::new()).unwrap())
           }else{error(404,"Missing local track")}
        }
        else{serve(&root,req)};
        responder.respond(response);
   })
   .with_ipc_handler(move |req|{ if req.uri().to_string().starts_with(START){if !updater_ipc.dispatch(req.body(),hwnd,!ipc.busy()&&!ipc_library.busy()) && !updater_ipc.installing() && !export_ipc.dispatch(req.body(),hwnd,&ipc){ipc_library.command(req.body(),&ipc);}} })
   .with_navigation_handler(|url|url.starts_with(START))
   .with_new_window_req_handler(|_,_|wry::NewWindowResponse::Deny)
   .with_default_context_menus(false)
   .with_additional_browser_args("--disable-background-networking --disable-component-update --no-pings --disable-sync --disable-features=msEdgeSidebarV2")
   .build(&Host(hwnd)).map_err(|e|format!("Could not open the website in the local Windows WebView2 runtime: {e}"))?;
        ShowWindow(hwnd, SW_SHOW);
        UpdateWindow(hwnd);
        let mut m: MSG = std::mem::zeroed();
        while GetMessageW(&mut m, null_mut(), 0, 0) > 0 {
            TranslateMessage(&m);
            DispatchMessageW(&m);
        }
        drop(view);
    }
    Ok(())
}
fn main() {
    if let Err(e) = run() {
        unsafe {
            MessageBoxW(
                null_mut(),
                ws(&e).as_ptr(),
                ws("Hadith.to Desktop").as_ptr(),
                MB_ICONERROR,
            );
        }
        std::process::exit(1);
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn window_fits_work_area() {
        let work = RECT {
            left: 45,
            top: 30,
            right: 1366,
            bottom: 728,
        };
        let (x, y, w, h) = initial_bounds(work);
        assert!(x >= work.left && y >= work.top && x + w <= work.right && y + h <= work.bottom);
        assert_eq!(h, 682);
        let hd = RECT {
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1040,
        };
        assert_eq!(initial_bounds(hd), (320, 85, 1280, 870));
    }
    #[test]
    fn ranges() {
        assert_eq!(media_range("bytes=1-5", 10), Some((1, 5)));
        assert_eq!(media_range("bytes=-3", 10), Some((7, 9)));
        assert_eq!(media_range("bytes=100-", 10), None);
    }
}
