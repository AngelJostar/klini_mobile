$ErrorActionPreference = 'Stop'
$adb = 'C:/Users/Guillermo/AppData/Local/Android/Sdk/platform-tools/adb.exe'
$out = 'C:/laragon/www/klini_mobile/reference/android-zip-review-2026-10-27/klini-mobile/test-results/office-list-20261217'
New-Item -ItemType Directory -Path $out -Force | Out-Null
function AdbCommand([string[]] $Arguments) {
  $result = & $adb -H 127.0.0.1 -P 5037 -s emulator-5554 @Arguments
  if ($LASTEXITCODE -ne 0) { throw "ADB failed: $Arguments" }
  return $result
}
function Snapshot([string] $name) {
  AdbCommand @('shell','uiautomator','dump','--compressed',"/sdcard/$name.xml") | Out-Null
  AdbCommand @('pull',"/sdcard/$name.xml","$out/$name.xml") | Out-Null
  $script:ui = [xml](Get-Content "$out/$name.xml" -Raw)
}
function TapId([string] $id) {
  $node = $script:ui.SelectSingleNode("//node[@resource-id='$id']")
  if (-not $node) { throw "Missing current element: $id" }
  $b = [regex]::Match($node.bounds,'\[(\d+),(\d+)\]\[(\d+),(\d+)\]')
  if (-not $b.Success) { throw "Invalid bounds: $id" }
  $cx = [int](([int]$b.Groups[1].Value + [int]$b.Groups[3].Value)/2)
  $cy = [int](([int]$b.Groups[2].Value + [int]$b.Groups[4].Value)/2)
  AdbCommand @('shell','input','tap',"$cx","$cy") | Out-Null
  Start-Sleep -Milliseconds 650
}
function AssertId([string] $id) {
  if (-not $script:ui.SelectSingleNode("//node[@resource-id='$id']")) { throw "Expected: $id" }
}
function Shot([string] $name) {
  AdbCommand @('shell','screencap','-p',"/sdcard/$name.png") | Out-Null
  AdbCommand @('pull',"/sdcard/$name.png","$out/$name.png") | Out-Null
}
Snapshot 'office-start'
if ($script:ui.SelectSingleNode("//node[@resource-id='doctor-module-back-home']")) {
  TapId 'doctor-module-back-home'; Snapshot 'office-home'
} elseif ($script:ui.SelectSingleNode("//node[@resource-id='archive-close']")) {
  TapId 'archive-close'; Snapshot 'office-home'
}
if (-not $script:ui.SelectSingleNode("//node[@resource-id='menu-professional-office']")) {
  TapId 'home-tab-archive'; Snapshot 'office-archive'
}
TapId 'menu-professional-office'; Snapshot 'office-list'
AssertId 'doctor-offices-list'
$rows = $script:ui.SelectNodes("//node[starts-with(@resource-id,'doctor-offices-row-')]")
if ($rows.Count -ne 3) { throw "Expected 3 offices, found $($rows.Count)" }
Shot 'office-list'
foreach ($id in @('roma','valle','virtual')) {
  TapId "doctor-offices-row-demo-office-$id"; Snapshot "office-admin-$id"
  AssertId 'office-admin-panel'
  if ($script:ui.SelectNodes("//node[starts-with(@resource-id,'office-admin-option-')]").Count -ne 8) { throw 'Expected 8 admin options' }
  if ($id -eq 'roma') {
    Shot 'office-admin-roma'
    TapId 'office-admin-option-team'; Snapshot 'office-team-roma'; AssertId 'office-team-panel'
    TapId 'archive-detail-back'; Snapshot 'office-admin-return'
  }
  TapId 'archive-detail-back'; Snapshot "office-list-return-$id"; AssertId 'doctor-offices-list'
}
TapId 'doctor-module-back-home'; Snapshot 'office-footer-home'; AssertId 'menu-professional-office'
TapId 'menu-professional-office'; Snapshot 'office-list-final'; AssertId 'doctor-offices-list'
Shot 'office-list-final'
Write-Output 'PASS: native 3 offices, all 8 admin menus, team, Back and home; final office list open.'
