# Wallet source regressions — 2026-12-10

Result: **PASS — 81 tests, 1,185 assertions, 0 failures, 0 errors.**

| Existing backend suite | Tests | Assertions |
| --- | ---: | ---: |
| MobileWalletPaymentTest | 29 | 613 |
| MobileWalletConsultationTest | 30 | 413 |
| DoctorConsultationTariffTest | 10 | 84 |
| MobileAuthenticationTest | 12 | 75 |

PHP 8.3.13, PHPUnit 11.5.56, SQLite `:memory:`, 5.578 seconds. Explicit executable: `C:/laragon/bin/php/php-8.3.13-Win32-vs16-x64/php.exe`. No PHP 8.4 installation was located in the inspected standard tool directories; the backend requires PHP 8.2 or newer.

Run: `./tmp/wallet-live-readiness-2026-12-10/run.ps1` from `C:/laragon/www/klini_mobile`.

Isolation: backend source and vendor read-only; environment-file path redirects to this harness's empty directory, inherited payment credentials are removed, configuration cache is refused, database connections are reduced to SQLite in memory before application providers boot, and Laravel HTTP prevents stray requests. Payment tests install fake Stripe responses; no real provider requests are made. Logs, generated package/service manifests, compiled views, PHPUnit reports and PHP temporary files stay under this directory. No backend files, .env files, MySQL database, remote server, account settings, payment flags or funds were changed.

Execution needed the approved unsandboxed exec path because Windows sandbox PHP reported all readable source files as `is_readable=false`. No ACL or vendor modifications were made. The first harness attempt then exposed a Windows cache-path normalization issue before any assertions; adding Laravel's `C:` absolute cache prefix fixed it. Final rerun passed all four suites.

Evidence: `runtime/phpunit-output.txt` and `runtime/junit.xml`.

These simulated source regressions do not establish production Stripe account readiness, signed HTTPS webhook delivery, MySQL concurrent-lock behavior, the current remote migration state, or native iPhone Apple Pay acceptance.
