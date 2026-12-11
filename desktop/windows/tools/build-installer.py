# Build NSIS setup from a locally built portable archive.
from pathlib import Path
from hashlib import sha256
import argparse, json, re, shutil, subprocess, tempfile, zipfile
ROOT=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser()
parser.add_argument('archive',type=Path)
parser.add_argument('--makensis',default=shutil.which('makensis') or shutil.which('makensis.exe'))
args=parser.parse_args()
if not args.makensis: parser.error('Install NSIS 3 and add makensis to PATH, or pass --makensis.')
nsis=str(Path(args.makensis).resolve())
dist=ROOT/'dist';dist.mkdir(exist_ok=True)
stage=tempfile.TemporaryDirectory(prefix='hadith-desktop-installer-')
out=Path(stage.name)
payload=out/'payload';payload.mkdir()
source=args.archive.resolve()
with zipfile.ZipFile(source) as z:
 meta=json.loads(z.read('manifest.json'))
 marker=re.fullmatch(r'(\d{1,5}\.\d{1,5}\.\d{1,5})-win-x64-sync',meta['version'])
 if not marker:raise ValueError('Invalid desktop release version')
 version=marker[1]
 files=sorted(x['path'] for x in meta['files'])
 allowed=set(json.loads((ROOT/'assets/site-files.json').read_text()))|{'Hadith.to Desktop.exe','README.txt'}
 if len(set(files))!=len(files) or set(files)!=allowed or set(z.namelist())!=allowed|{'manifest.json'} or len(z.infolist())!=len(allowed)+1:
  raise ValueError('Portable archive contains missing or unexpected paths')
 for entry in meta['files']:
  name=entry['path']
  item=z.getinfo(name)
  if item.file_size!=entry['bytes'] or not 0<item.file_size<50*1024*1024:
   raise ValueError('Invalid portable archive size')
  data=z.read(item)
  if sha256(data).hexdigest()!=entry['sha256']:
   raise ValueError('Invalid portable archive checksum')
  f=payload/name;f.parent.mkdir(parents=True,exist_ok=True);f.write_bytes(data)
shutil.copyfile(ROOT/'resources/hadith-app.ico',out/'app.ico')
from pathlib import PurePosixPath
def ns(n): return n.replace('/','\\')
s=r'''
Unicode true
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"
Name "Hadith.to Desktop"
OutFile "Hadith.to-Desktop-v@VERSION@-win-x64-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\Hadith.to Desktop"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "hadith.to"
ShowInstDetails show
ShowUninstDetails show
ManifestSupportedOS all
VIProductVersion "@VERSION@.0"
VIAddVersionKey /LANG=1033 "ProductName" "Hadith.to Desktop"
VIAddVersionKey /LANG=1033 "FileDescription" "Hadith.to Desktop Setup"
VIAddVersionKey /LANG=1033 "FileVersion" "@VERSION@"
VIAddVersionKey /LANG=1033 "CompanyName" "Hadith.to"
Icon "app.ico"
UninstallIcon "app.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\Hadith.to Desktop.exe"
!define MUI_FINISHPAGE_RUN_NOTCHECKED
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!define UninstallKey "Software\Microsoft\Windows\CurrentVersion\Uninstall\Hadith.to Desktop"
!define WebViewRegistry "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
!macro CheckAppUnlocked msg
  IfFileExists "$INSTDIR\Hadith.to Desktop.exe" 0 ready
    System::Call 'kernel32::CreateFileW(w "$INSTDIR\Hadith.to Desktop.exe",i 0x40000000,i 0,p 0,i 3,i 0,p 0)p.r0'
    ${If} $0 == -1
      IfSilent locked
      MessageBox MB_OK|MB_ICONEXCLAMATION "${msg}"
      locked:
      SetErrorLevel 3
      Abort
    ${EndIf}
    System::Call 'kernel32::CloseHandle(p r0)'
  ready:
!macroend
Function .onInit
  SetShellVarContext current
  ${IfNot} ${IsNativeAMD64}
    MessageBox MB_OK|MB_ICONSTOP "This installer requires 64-bit Intel or AMD Windows."
    SetErrorLevel 1
    Abort
  ${EndIf}
  SetRegView 32
  ReadRegStr $0 HKLM "${WebViewRegistry}" "pv"
  ${If} $0 == ""
  ${OrIf} $0 == "0.0.0.0"
    ReadRegStr $0 HKCU "${WebViewRegistry}" "pv"
    ${If} $0 == ""
    ${OrIf} $0 == "0.0.0.0"
      IfSilent missing
      MessageBox MB_YESNO|MB_ICONEXCLAMATION "Microsoft Edge WebView2 is required. Open Microsoft's download page, then run setup again?" IDNO missing
      ExecShell "open" "https://developer.microsoft.com/microsoft-edge/webview2/"
      missing:
      SetErrorLevel 2
      Abort
    ${EndIf}
  ${EndIf}
  !insertmacro CheckAppUnlocked "Close the installed Hadith.to Desktop app, then run setup again."
FunctionEnd
Section "Install Hadith.to Desktop"
  SetOverwrite on
'''
for n in files:
 d=str(PurePosixPath(n).parent)
 s+='\n  SetOutPath "$INSTDIR'+('' if d=='.' else '\\'+ns(d))+'"\n  File "payload\\'+ns(n)+'"'
s+=r'''
  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortCut "$SMPROGRAMS\Hadith.to Desktop.lnk" "$INSTDIR\Hadith.to Desktop.exe" "" "$INSTDIR\Hadith.to Desktop.exe" 0
  WriteRegStr HKCU "${UninstallKey}" "DisplayName" "Hadith.to Desktop"
  WriteRegStr HKCU "${UninstallKey}" "DisplayVersion" "@VERSION@"
  WriteRegStr HKCU "${UninstallKey}" "Publisher" "Hadith.to"
  WriteRegStr HKCU "${UninstallKey}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UninstallKey}" "DisplayIcon" "$INSTDIR\Hadith.to Desktop.exe"
  WriteRegStr HKCU "${UninstallKey}" "URLInfoAbout" "https://hadith.to/downloads"
  WriteRegStr HKCU "${UninstallKey}" "UninstallString" '$\"$INSTDIR\Uninstall.exe$\"'
  WriteRegDWORD HKCU "${UninstallKey}" "NoModify" 1
  WriteRegDWORD HKCU "${UninstallKey}" "NoRepair" 1
SectionEnd
Function un.onInit
  SetShellVarContext current
  SetRegView 32
  !insertmacro CheckAppUnlocked "Close Hadith.to Desktop before removing the app. Books and downloads will be kept."
FunctionEnd
Section "Uninstall"
  Delete "$SMPROGRAMS\Hadith.to Desktop.lnk"
'''
for n in files:s+='\n  Delete "$INSTDIR\\'+ns(n)+'"'
for d in ('site/fonts','site'):s+='\n  RMDir "$INSTDIR\\'+ns(d)+'"'
s+=r'''
  Delete "$INSTDIR\Uninstall.exe"
  DeleteRegKey HKCU "${UninstallKey}"
  RMDir "$INSTDIR"
SectionEnd
'''
(out/'hadith-setup.nsi').write_text(s.replace('@VERSION@', version),encoding='utf8')

subprocess.run([nsis,'/V3','hadith-setup.nsi'],cwd=out,check=True)
name=f'Hadith.to-Desktop-v{version}-win-x64-Setup.exe'
result=dist/name
shutil.copyfile(out/name,result)
print(f'{result} | SHA-256 {sha256(result.read_bytes()).hexdigest()}')
