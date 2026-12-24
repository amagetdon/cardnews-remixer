# 돈작가 도우미 설치 (윈도우) — PowerShell 에 한 줄:
#   irm https://cardnews-remixer.vercel.app/helper/install.ps1 | iex
# 지우기:
#   $env:DONJAKGA_UNINSTALL=1; irm https://cardnews-remixer.vercel.app/helper/install.ps1 | iex
$ErrorActionPreference = 'Stop'
$Base = if ($env:DONJAKGA_BASE) { $env:DONJAKGA_BASE } else { 'https://cardnews-remixer.vercel.app' }
$Dir = Join-Path $env:LOCALAPPDATA 'DonjakgaHelper'
$Startup = Join-Path ([Environment]::GetFolderPath('Startup')) 'DonjakgaHelper.vbs'

function Stop-Helper {
  Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.CommandLine -like '*donjakga-helper.mjs*' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
}

if ($env:DONJAKGA_UNINSTALL) {
  Stop-Helper
  Remove-Item $Startup -Force -ErrorAction SilentlyContinue
  Remove-Item $Dir -Recurse -Force -ErrorAction SilentlyContinue
  Write-Host "돈작가 도우미를 지웠어요."
  return
}

Write-Host "돈작가 도우미 설치를 시작해요 (1~2분)"
New-Item -ItemType Directory -Force -Path $Dir | Out-Null

# Node 22 이상 — 없으면 도우미 폴더 안에만 받아 둔다
$Node = $null
$cmd = Get-Command node -ErrorAction SilentlyContinue
if ($cmd) { try { if ([int](& $cmd.Source -p "process.versions.node.split('.')[0]") -ge 22) { $Node = $cmd.Source } } catch {} }
if (-not $Node -and (Test-Path "$Dir\node\node.exe")) { $Node = "$Dir\node\node.exe" }
if (-not $Node) {
  Write-Host "1/3 Node 받는 중…"
  $arch = if ([Environment]::Is64BitOperatingSystem) { if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' } } else { 'x86' }
  $sums = (Invoke-WebRequest 'https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt' -UseBasicParsing).Content -split "`n"
  $line = $sums | Where-Object { $_ -match "node-v22\.[0-9.]+-win-$arch\.zip$" } | Select-Object -First 1
  if (-not $line) { throw "Node 파일을 찾지 못했어요" }
  $want, $file = ($line.Trim() -split '\s+')
  $zip = Join-Path $env:TEMP $file
  Invoke-WebRequest "https://nodejs.org/dist/latest-v22.x/$file" -OutFile $zip -UseBasicParsing
  if ((Get-FileHash $zip -Algorithm SHA256).Hash.ToLower() -ne $want.ToLower()) { throw "받은 Node 파일이 맞지 않아요" }
  $tmp = Join-Path $env:TEMP 'donjakga-node'
  Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
  Expand-Archive $zip -DestinationPath $tmp
  Remove-Item "$Dir\node" -Recurse -Force -ErrorAction SilentlyContinue
  Move-Item (Get-ChildItem $tmp | Select-Object -First 1).FullName "$Dir\node"
  Remove-Item $zip, $tmp -Recurse -Force -ErrorAction SilentlyContinue
  $Node = "$Dir\node\node.exe"
}

Write-Host "2/3 도우미 받는 중…"
Invoke-WebRequest "$Base/helper/donjakga-helper.mjs" -OutFile "$Dir\donjakga-helper.mjs" -UseBasicParsing

Write-Host "3/3 컴퓨터 켤 때 저절로 켜지게 등록하는 중…"
$vbs = "CreateObject(""WScript.Shell"").Run """"""$Node"""" """"$Dir\donjakga-helper.mjs"""""", 0, False"
Set-Content -Path $Startup -Value $vbs -Encoding ASCII
Stop-Helper
Start-Process wscript.exe -ArgumentList "`"$Startup`"" -WindowStyle Hidden

for ($i = 0; $i -lt 20; $i++) {
  try { Invoke-RestMethod 'http://127.0.0.1:17345/status' -TimeoutSec 1 | Out-Null; Write-Host "✅ 설치 끝! 돈작가 스튜디오 › API 연결 화면으로 돌아가면 초록불이 켜져요."; return } catch { Start-Sleep -Milliseconds 500 }
}
Write-Host "도우미가 아직 안 켜졌어요. 잠시 뒤 API 연결 화면을 새로고침해 보세요."
