$ErrorActionPreference = 'Stop'
$adb = 'C:/Users/Guillermo/AppData/Local/Android/Sdk/platform-tools/adb.exe'
$out = 'C:/laragon/www/klini_mobile/reference/android-zip-review-2026-10-27/klini-mobile/test-results/hospital-menus-20261217'
New-Item -ItemType Directory -Path $out -Force | Out-Null
function Device([string[]] $Arguments) {
  & $adb -H 127.0.0.1 -P 5037 -s emulator-5554 @Arguments | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "ADB failed: $Arguments" }
}
function Snap([string] $name) {
  Device @('shell','uiautomator','dump','--compressed',"/sdcard/$name.xml")
  Device @('pull',"/sdcard/$name.xml","$out/$name.xml")
  $script:ui = [xml](Get-Content "$out/$name.xml" -Raw)
}
function Tap([string] $id) {
  $node=$script:ui.SelectSingleNode("//node[@resource-id='$id']")
  if (-not $node) { throw "Current element missing: $id" }
  $b=[regex]::Match($node.bounds,'\[(\d+),(\d+)\]\[(\d+),(\d+)\]')
  $x=[int](([int]$b.Groups[1].Value+[int]$b.Groups[3].Value)/2)
  $y=[int](([int]$b.Groups[2].Value+[int]$b.Groups[4].Value)/2)
  Device @('shell','input','tap',"$x","$y"); Start-Sleep -Milliseconds 700
}
function Check([string] $id) {
  if (-not $script:ui.SelectSingleNode("//node[@resource-id='$id']")) { throw "Expected: $id" }
}
function Screenshot([string] $name) {
  Device @('shell','screencap','-p',"/sdcard/$name.png")
  Device @('pull',"/sdcard/$name.png","$out/$name.png")
}
Snap 'native-hospital-start'
Tap 'menu-professional-hospitals'; Snap 'native-hospital-list'
Tap 'doctor-hospitals-row-demo-hospital-1'; Snap 'native-hospital-menu'
Check 'doctor-hospital-menu'; Check 'doctor-hospital-general-information'
Tap 'doctor-hospital-general-information'; Snap 'native-hospital-information'; Check 'doctor-hospitals-detail'
Tap 'archive-detail-back'; Snap 'native-hospital-menu-return'; Check 'doctor-hospital-menu'
Tap 'doctor-hospital-integral-services'; Snap 'native-hospital-services'; Check 'doctor-hospital-services-list'
Tap 'doctor-hospital-service-parenteral'; Snap 'native-hospital-service-menu'; Check 'doctor-hospital-service-menu'
Check 'doctor-hospital-new-request-option'; Check 'doctor-hospital-request-history-option'
Screenshot 'native-hospital-service-menu'
Tap 'doctor-hospital-request-history-option'; Snap 'native-hospital-history'; Check 'doctor-hospital-request-history-empty'
Device @('shell','input','keyevent','4'); Start-Sleep -Milliseconds 700
Snap 'native-hospital-history-back'; Check 'doctor-hospital-service-menu'
Tap 'doctor-hospital-new-request-option'; Snap 'native-hospital-new-request'; Check 'doctor-hospital-new-request-note'
Tap 'archive-detail-back'; Snap 'native-hospital-final'; Check 'doctor-hospital-service-menu'
Screenshot 'native-hospital-final'
Write-Output 'PASS: hospital menu, information, services, Nueva solicitud/Historial, and Back; final service menu open.'
