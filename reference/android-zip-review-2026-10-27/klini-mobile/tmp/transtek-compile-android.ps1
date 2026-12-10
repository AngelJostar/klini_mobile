param([string]$BuildToolsVersion = '')
$ErrorActionPreference = 'Stop'
$appRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$checkRoot = [System.IO.Path]::GetFullPath((Join-Path $appRoot '.expo/transtek-native-check'))
$androidRoot = [System.IO.Path]::GetFullPath((Join-Path $checkRoot 'app/android'))
if (-not $androidRoot.StartsWith($checkRoot + [System.IO.Path]::DirectorySeparatorChar, [System.StringComparison]::OrdinalIgnoreCase)) { throw 'Unsafe staging path.' }
$owner = Get-Content -LiteralPath (Join-Path $checkRoot 'harness-owner.json') -Raw | ConvertFrom-Json
if ($owner.appRoot -ne $appRoot -or $owner.purpose -ne 'transtek-local-native-check') { throw 'Harness ownership mismatch.' }
$gradle = Join-Path $androidRoot 'gradlew.bat'
if (-not (Test-Path -LiteralPath $gradle -PathType Leaf)) { throw 'Run isolated Expo prebuild first.' }
$gradleArgs = @(':klini-transtek:compileDebugKotlin', '--no-daemon', '--console=plain', '-Pandroid.builder.sdkDownload=false')
if ($BuildToolsVersion) { $gradleArgs += "-Pandroid.buildToolsVersion=$BuildToolsVersion" }
$settings = @{
  JAVA_HOME = 'C:/Program Files/Java/jdk-21.0.12.1'
  ANDROID_HOME = 'C:/Users/Guillermo/AppData/Local/Android/Sdk'
  EXPO_NO_DOTENV = '1'
  EXPO_NO_CLIENT_ENV_VARS = '1'
  CI = '1'
}
$previous = @{}
foreach ($name in $settings.Keys) {
  $previous[$name] = [System.Environment]::GetEnvironmentVariable($name, 'Process')
  [System.Environment]::SetEnvironmentVariable($name, $settings[$name], 'Process')
}
$exitCode = $null
Push-Location -LiteralPath $androidRoot
try {
  & $gradle @gradleArgs 2>&1 | Tee-Object -FilePath (Join-Path $checkRoot 'gradle-compile-android.log')
  $exitCode = $LASTEXITCODE
} finally {
  Pop-Location
  foreach ($name in $settings.Keys) { [System.Environment]::SetEnvironmentVariable($name, $previous[$name], 'Process') }
  @{ command = $gradle; args = $gradleArgs; exitCode = $exitCode; checkedAt = [DateTime]::UtcNow.ToString('o'); scope = 'Isolated module Kotlin compilation, no APK installation.' } | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $checkRoot 'gradle-compile-android-result.json') -Encoding utf8
}
if ($exitCode -ne 0) { throw "Transtek isolated Kotlin compile exited with code $exitCode." }
