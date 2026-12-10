use std::{env, path::{Path,PathBuf}, process::Command};
fn main() {
    println!("cargo:rerun-if-changed=VERSION");
    println!("cargo:rerun-if-env-changed=HADITH_DESKTOP_EMBEDDED_VERSION");
    println!("cargo:rerun-if-env-changed=HADITH_DESKTOP_UPDATE_PUBKEY");
    println!("cargo:rustc-env=HADITH_DESKTOP_EMBEDDED_VERSION={}",env::var("HADITH_DESKTOP_EMBEDDED_VERSION").unwrap_or_else(|_|include_str!("VERSION").trim().to_owned()));
    println!("cargo:rerun-if-changed=resources/hadith-app.ico");
    println!("cargo:rerun-if-changed=resources/app.rc");
    println!("cargo:rerun-if-changed=resources/app.manifest");
    println!("cargo:rerun-if-env-changed=RC");
    println!("cargo:rerun-if-env-changed=WindowsSdkVerBinPath");
    if env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") { return; }
    let arch = if env::var("HOST").unwrap_or_default().starts_with("aarch64") {"arm64"} else {"x64"};
    let from_sdk = env::var_os("WindowsSdkVerBinPath")
        .map(PathBuf::from).map(|x| x.join(arch).join("rc.exe")).filter(|p|p.is_file());
    let installed = || {
        let p = PathBuf::from(env::var_os("ProgramFiles(x86)")?)
            .join(r"Windows Kits\10\bin");
        let mut dirs: Vec<_> = p.read_dir().ok()?.flatten().filter_map(|d| {
            let name = d.file_name();
            let v: Vec<u32> = name.to_str()?.split('.').map(str::parse).collect::<Result<_,_>>().ok()?;
            let rc = d.path().join(arch).join("rc.exe");
            rc.is_file().then_some((v,rc))
        }).collect();
        dirs.sort_by(|a,b|a.0.cmp(&b.0));
        dirs.pop().map(|(_,p)|p)
    };
    let compiler = env::var_os("RC").map(PathBuf::from).or(from_sdk)
        .or_else(installed).unwrap_or_else(||"rc.exe".into());
    let output = PathBuf::from(env::var_os("OUT_DIR").unwrap()).join("app.res");
    let ok = Command::new(compiler).current_dir(Path::new("resources"))
        .arg("/nologo").arg("/fo").arg(&output).arg("app.rc").status()
        .expect("Install the Windows SDK resource compiler (rc.exe) or set RC to its full path.");
    assert!(ok.success(), "Windows icon resource compilation failed");
    println!("cargo:rustc-link-arg={}",output.display());
}
