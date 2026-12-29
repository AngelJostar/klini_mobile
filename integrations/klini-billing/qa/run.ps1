$ErrorActionPreference = 'Stop'
$php = 'C:/laragon/bin/php/php-8.3.13-Win32-vs16-x64/php.exe'
$phpunit = 'C:/laragon/www/dr-sam/vendor/phpunit/phpunit/phpunit'
$runtime = Join-Path $PSScriptRoot 'runtime'
New-Item -ItemType Directory -Path $runtime -Force | Out-Null

# The SDK can use cURL directly, outside Laravel's HTTP fake.
$disabled = 'curl_exec,curl_multi_exec,fsockopen,pfsockopen,stream_socket_client,stream_socket_sendto,socket_connect,socket_sendto,mail'
& $php -d "sys_temp_dir=$runtime" -d "disable_functions=$disabled" -d 'opcache.enable_cli=0' `
    $phpunit --configuration (Join-Path $PSScriptRoot 'phpunit.xml') --do-not-cache-result @args
exit $LASTEXITCODE
