// Read-only cloud build log inspection. Never prints signed URLs or credentials.
const fs = require('node:fs');
const path = require('node:path');
const base = path.resolve(process.argv[2] || '.local/jcvital-ios15-20261201');
async function main() {
  const build = JSON.parse(fs.readFileSync(path.join(base, 'build-status.json'), 'utf8').replace(/^\uFEFF/, ''));
  const logs = [];
  for (const [index, url] of (build.logFiles || []).entries()) {
    const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!response.ok) continue;
    const content = await response.text();
    fs.writeFileSync(path.join(base, `build-log-${index}.txt`), content);
    for (const line of content.trim().split(/\r?\n/)) {
      try { logs.push(JSON.parse(line)); } catch { /* Ignore non-JSON log lines. */ }
    }
  }
  const errors = logs.filter(row => /error:|fatal error/.test(row.msg || '')).slice(-12).map(row => ({ phase: row.phase, message: row.msg }));
  const moduleEvents = logs.filter(row => /(?:Compiling|SwiftCompile|CompileSwift).*KliniJCVital|Installing KliniJCVital/.test(row.msg || '')).slice(-4).map(row => ({ phase: row.phase, message: row.msg }));
  console.log(JSON.stringify({ status: build.status, completedAt: build.completedAt, error: build.error, lastPhase: logs.at(-1)?.phase, lastTime: logs.at(-1)?.time, errors, moduleEvents }));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
