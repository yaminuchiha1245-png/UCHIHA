; The installer. Built on Windows with Inno Setup:
;   iscc /DApp=<folder of the built program> /DWebView=<MicrosoftEdgeWebview2Setup.exe> [/DTrial] daftar.iss
; It installs for the person who runs it, without asking for an administrator, and leaves the book alone when the program is removed.
#define Version "2.1.0"
#ifdef Trial
  #define Title "دفتر تجريبي"
  #define Folder "Daftar-Trial"
  #define Id "{{6E0B7B0B-7F0E-4E0B-9B53-2A9B3C4C7D11}"
  #define Output "Daftar-Setup-" + Version + "-TEST"
  #define Mark "UCHIHA.Daftar.Trial"
#else
  #define Title "دفتر الديون"
  #define Folder "Daftar"
  #define Id "{{B4D1A6B2-93C5-4B62-8E0B-5B2A7C6D9F20}"
  #define Output "Daftar-Setup-" + Version
  #define Mark "UCHIHA.Daftar"
#endif

[Setup]
AppId={#Id}
AppName={#Title}
AppVersion={#Version}
AppVerName={#Title} {#Version}
AppPublisher=UCHIHA
VersionInfoVersion={#Version}.0
DefaultDirName={localappdata}\Programs\UCHIHA\{#Folder}
PrivilegesRequired=lowest
DisableWelcomePage=no
DisableDirPage=yes
DisableProgramGroupPage=yes
DisableReadyPage=yes
SetupIconFile=..\app\daftar.ico
UninstallDisplayIcon={app}\Daftar.exe
UninstallDisplayName={#Title}
OutputDir=out
OutputBaseFilename={#Output}
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
ArchitecturesInstallIn64BitMode=x64compatible
CloseApplications=yes
RestartApplications=no
ShowLanguageDialog=no

[Languages]
Name: "ar"; MessagesFile: "compiler:Languages\Arabic.isl"

[Tasks]
Name: "desk"; Description: "أيقونة على سطح المكتب"

[Files]
Source: "{#App}\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion
Source: "{#WebView}"; DestDir: "{tmp}"; DestName: "webview.exe"; Flags: deleteafterinstall; Check: NoWebView

[Icons]
Name: "{userprograms}\{#Title}"; Filename: "{app}\Daftar.exe"; AppUserModelID: "{#Mark}"
Name: "{userdesktop}\{#Title}"; Filename: "{app}\Daftar.exe"; AppUserModelID: "{#Mark}"; Tasks: desk

[Run]
Filename: "{tmp}\webview.exe"; Parameters: "/silent /install"; StatusMsg: "تنزيل مكوّن العرض من مايكروسوفت، قد يأخذ دقائق..."; Check: NoWebView
Filename: "{app}\Daftar.exe"; Description: "فتح {#Title}"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
Type: dirifempty; Name: "{localappdata}\Programs\UCHIHA"

[Code]
{ Windows 11, and Windows 10 with its updates, have the part of Edge that draws the pages. }
function Has(Root: Integer; Key: String): Boolean;
var V: String;
begin
  Result := RegQueryStringValue(Root, Key + '\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', V) and (V <> '') and (V <> '0.0.0.0');
end;

function NoWebView: Boolean;
begin
  Result := not (Has(HKLM, 'SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients') or Has(HKLM, 'SOFTWARE\Microsoft\EdgeUpdate\Clients') or Has(HKCU, 'Software\Microsoft\EdgeUpdate\Clients'));
end;

function InitializeSetup: Boolean;
begin
  Result := IsDotNetInstalled(net462, 0);
  if not Result then MsgBox('يحتاج البرنامج إلى Windows 10 أو أحدث، أو إلى ‎.NET Framework 4.6.2‎ على النسخ الأقدم.', mbError, MB_OK);
end;
