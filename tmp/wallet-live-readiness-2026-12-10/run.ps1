$ErrorActionPreference = 'Stop'
$harnessDirectory = $PSScriptRoot
$phpExecutable = 'C:/laragon/bin/php/php-8.3.13-Win32-vs16-x64/php.exe'
$phpunitExecutable = 'C:/laragon/www/dr-sam/vendor/phpunit/phpunit/phpunit'
$runtimeDirectory = Join-Path $harnessDirectory 'runtime'
New-Item -ItemType Directory -Path $runtimeDirectory -Force | Out-Null
& $phpExecutable -d "sys_temp_dir=$runtimeDirectory" -d 'allow_url_fopen=0' $phpunitExecutable --configuration (Join-Path $harnessDirectory 'phpunit.xml') --do-not-cache-result --log-junit (Join-Path $runtimeDirectory 'junit.xml') 2>&1 | Tee-Object -FilePath (Join-Path $runtimeDirectory 'phpunit-output.txt') | Select-Object -Last 24
exit $LASTEXITCODE
