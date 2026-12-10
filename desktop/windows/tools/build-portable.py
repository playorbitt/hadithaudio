"""Build the source-only checkout into a local Windows x64 portable ZIP."""
from pathlib import Path
from hashlib import sha256
import argparse, json, os, re, shutil, struct, subprocess, tempfile, zipfile

root=Path(__file__).resolve().parents[1]
def x64_pe(exe):
 b=exe.read_bytes()
 return b[:2]==b'MZ' and struct.unpack_from('<H',b,struct.unpack_from('<I',b,0x3c)[0]+4)[0]==0x8664

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--target-dir',type=Path,help='Optional Cargo build cache outside this checkout.')
a=parser.parse_args()
if os.name!='nt':parser.error('Build using x64 Windows with Rust MSVC and the Windows SDK.')
version=(root/'VERSION').read_text().strip()
if not re.fullmatch(r'\d{1,5}\.\d{1,5}\.\d{1,5}',version):parser.error('Invalid VERSION.')
target=(a.target_dir or (root/'target')).resolve()
env=os.environ.copy()
env['HADITH_DESKTOP_EMBEDDED_VERSION']=version
# Standard subcommand deliberately never enables the QA feature or carries a key override.
env.pop('HADITH_DESKTOP_UPDATE_PUBKEY',None)
subprocess.run(['cargo','build','--locked','--release','--target','x86_64-pc-windows-msvc','--target-dir',str(target)],cwd=root,env=env,check=True)
exe=target/'x86_64-pc-windows-msvc/release/hadith-to-desktop.exe'
if not x64_pe(exe):raise ValueError('Compiled executable is not Windows x64')
allowed=json.loads((root/'assets/site-files.json').read_text())
actual={p.relative_to(root/'portable').as_posix() for p in (root/'portable/site').rglob('*') if p.is_file()}
if actual!=set(allowed):raise ValueError('Portable site contains missing or unexpected assets')
data={p:(root/'portable'/p).read_bytes() for p in sorted(allowed)}
data['Hadith.to Desktop.exe']=exe.read_bytes()
data['README.txt']=(root/'assets/portable-readme.txt').read_bytes()+b'\n\n--- Scheherazade New font license ---\n\n'+(root/'assets/Scheherazade-New-OFL.txt').read_bytes()+b'\n\n--- Noto Nastaliq Urdu font license ---\n\n'+(root/'resources/noto-nastaliq-urdu-OFL.txt').read_bytes()
manifest={'version':version+'-win-x64-sync','architecture':'x64','signed':False,
'catalog':'https://media.hadith.to/offline/v1/catalog.json','booksBundled':0,'audioBundled':0,
'files':[{'path':k,'bytes':len(v),'sha256':sha256(v).hexdigest()} for k,v in sorted(data.items())]}
dist=root/'dist';dist.mkdir(exist_ok=True)
out=dist/f'Hadith.to-Desktop-v{version}-win-x64-sync.zip'
tmp=out.with_suffix('.part')
with zipfile.ZipFile(tmp,'w',zipfile.ZIP_DEFLATED,compresslevel=7) as z:
 for k,v in sorted(data.items()):z.writestr(k,v)
 z.writestr('manifest.json',json.dumps(manifest,indent=2))
with zipfile.ZipFile(tmp) as z:
 if z.testzip() is not None or any(z.read(k)!=v for k,v in data.items()):raise ValueError('ZIP validation failed')
tmp.replace(out)
print(f'{out} | SHA-256 {sha256(out.read_bytes()).hexdigest()}')
