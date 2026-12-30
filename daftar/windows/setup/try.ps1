# The installers on a clean Windows: installed without questions, opened, closed, removed. The book must stay.
$ErrorActionPreference = 'Stop'; $bad = 0
function Ok($name, $yes, $info) { if ($yes) { "✓ $name" } else { $script:bad++; "✗ $name   $info" } }
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
function Shot($name) {
  $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i = New-Object System.Drawing.Bitmap $b.Width, $b.Height; $g = [System.Drawing.Graphics]::FromImage($i); $g.CopyFromScreen(0, 0, 0, 0, $i.Size)
  $m = New-Object IO.MemoryStream; $i.Save($m, [System.Drawing.Imaging.ImageFormat]::Jpeg); $t = [Convert]::ToBase64String($m.ToArray())
  for ($k = 0; $k -lt $t.Length; $k += 3000) { "PIC $name " + $t.Substring($k, [Math]::Min(3000, $t.Length - $k)) }
}
foreach ($v in @(@{ file = 'Daftar-Setup-2.1.0.exe'; folder = 'Daftar'; title = 'دفتر الديون' }, @{ file = 'Daftar-Setup-2.1.0-TEST.exe'; folder = 'Daftar-Trial'; title = 'دفتر تجريبي' })) {
  $setup = Join-Path $PSScriptRoot "out\$($v.file)"; $home1 = "$env:LOCALAPPDATA\Programs\UCHIHA\$($v.folder)"; $exe = "$home1\Daftar.exe"; $data = "$env:LOCALAPPDATA\UCHIHA\$($v.folder)"
  $links = @("$env:APPDATA\Microsoft\Windows\Start Menu\Programs\$($v.title).lnk", "$([Environment]::GetFolderPath('Desktop'))\$($v.title).lnk")
  $p = Start-Process $setup -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/LOG=setup.log' -Wait -PassThru
  Ok "$($v.file) installs" ($p.ExitCode -eq 0 -and (Test-Path $exe)) "$($p.ExitCode)"
  if (!(Test-Path $exe)) { Get-Content setup.log | Select-Object -Last 30; continue }
  Ok 'with its icons' (@($links | Where-Object { Test-Path $_ }).Count -eq 2) ($links -join ', ')
  $t = Get-Date; $run = Start-Process $exe -PassThru; $run.WaitForInputIdle(20000) | Out-Null; Start-Sleep 9; $run.Refresh()
  Ok 'it opens' (!$run.HasExited -and $run.MainWindowTitle -eq $v.title) "$($run.HasExited) $($run.MainWindowTitle)"
  Shot "setup-$($v.folder)"
  $run.CloseMainWindow() | Out-Null; Ok 'and closes' ($run.WaitForExit(15000)) ''; if (!$run.HasExited) { Stop-Process $run }
  Ok 'its place is made' (Test-Path "$data\key") ''
  if (Test-Path "$data\log.txt") { Get-Content "$data\log.txt" }
  Start-Process "$home1\unins000.exe" -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES' -Wait; Start-Sleep 3
  Ok 'removed' (!(Test-Path $exe) -and @($links | Where-Object { Test-Path $_ }).Count -eq 0) ''
  Ok 'the book stays' (Test-Path "$data\key") ''
}
if ($bad) { exit 1 }
