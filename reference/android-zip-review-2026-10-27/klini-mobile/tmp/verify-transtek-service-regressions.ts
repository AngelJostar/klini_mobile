import { chromium, expect, type Browser, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { captureProfile } from '../src/domain/family';
import { STORAGE_KEY, validateAppState } from '../src/domain/reducer';

const metro = 'http://127.0.0.1:8102', origin = 'http://127.0.0.1:8110';
const output = 'test-results/transtek-service-regressions-20261201', fixturePath = 'tmp/transtek-service-regression-fixture.tmp.tsx';
const scaleId = '11111111-2222-3333-4444-555555555555', otherId = '66666666-7777-8888-9999-AAAAAAAAAAAA', jcId = 'AABBCCDD-1122-3344-5566-778899AABBCC';

async function fixtureText() {
  // Reuse the already-audited native transport simulator, without executing its
  // larger UI test. These tests exercise the production hook and providers.
  const original = await readFile('tmp/verify-transtek-ui.ts', 'utf8');
  const marker = 'const fixture = `', start = original.indexOf(marker) + marker.length;
  const end = original.indexOf('`;\n\nfunction initialState()', start);
  if (start < marker.length || end < start) throw new Error('Missing shared fixture.');
  let fixture = original.slice(start, end).replaceAll('${scaleId}', scaleId).replaceAll('${otherId}', otherId).replaceAll('${jcId}', jcId);
  fixture = "import AsyncStorage from '@react-native-async-storage/async-storage';\n" + fixture;
  fixture = fixture.replace('window.__scaleQA={snapshot:', 'window.__scaleQA={controller:()=>scaleSession.controller,snapshot:');
  const hooks = `
const diskWrite=AsyncStorage.setItem.bind(AsyncStorage);let holdNextDisk=false,pendingDisk,nextSnapshotDeferred=false,pendingSnapshot,lastStopDone=false,lastRetryDone=false;
AsyncStorage.setItem=async(key,value)=>{calls.diskWrites=(calls.diskWrites||0)+1;if(key===${JSON.stringify(STORAGE_KEY)}&&holdNextDisk){holdNextDisk=false;pendingDisk=deferred();await pendingDisk.promise;}return diskWrite(key,value);};
const readState=scaleNative.getConnectionState;
scaleNative.getConnectionState=async()=>{if(nextSnapshotDeferred){nextSnapshotDeferred=false;pendingSnapshot=deferred();return pendingSnapshot.promise;}return readState();};
window.__scaleRegression={holdDisk:()=>holdNextDisk=true,diskPending:()=>!!pendingDisk,releaseDisk:()=>{pendingDisk?.resolve();pendingDisk=undefined;},holdSnapshot:()=>nextSnapshotDeferred=true,snapshotPending:()=>!!pendingSnapshot,releaseSnapshot:(id,userNumber)=>{const response={ownerId:owner,status:'waiting',deviceId:id,deviceName:id===scale.id?scale.name:other.name,userNumber};pendingSnapshot?.resolve(response);pendingSnapshot=undefined;},resume:id=>{const selected=id===scale.id?scale:other;void window.__scaleQA.controller().resume(selected);},stop:()=>{lastStopDone=false;void window.__scaleQA.controller().disconnect().then(()=>lastStopDone=true);},stopDone:()=>lastStopDone,retry:()=>{lastRetryDone=false;void window.__scaleQA.controller().retryLink().then(()=>lastRetryDone=true);},retryDone:()=>lastRetryDone,scan:()=>{void window.__scaleQA.controller().scan();},stopScan:()=>{void window.__scaleQA.controller().stopScan();},pair:id=>{void window.__scaleQA.controller().pair(id);},stateSlot:userNumber=>event({ownerId:owner,status:'waiting',deviceId:paired?.id,deviceName:paired?.name,userNumber}),lateScan:()=>{event({ownerId:owner,status:'scanning'});emit('onDevice',{ownerId:owner,id:'STALE-SCAN-DEVICE',name:'Equipo tardío QA',rssi:-50});},seedPrivate:()=>{bindings['patient-sofia:'+scale.id]=7;bindings['patient-sofia:'+other.id]=7;persist();}};
`;
  return fixture.replace("AppRegistry.registerComponent('ScaleUIQA'", hooks + "\nAppRegistry.registerComponent('ScaleUIQA'");
}

function seed() {
  const state = createDemoState(new Date('2026-12-01T12:00:00-06:00'));
  state.linkedHealthDevices = [
    { id: jcId, name: 'JC QA coexistente', provider: 'jc-vital-v8', kind: 'bracelet', linkedAt: '2026-12-01T12:00:00.000Z', autoConnect: true },
    { id: scaleId, name: 'Transtek QA precisa', provider: 'transtek', kind: 'scale', linkedAt: '2026-12-01T12:00:00.000Z', autoConnect: false },
    { id: otherId, name: 'Transtek QA alternativa', provider: 'transtek', kind: 'scale', linkedAt: '2026-12-01T12:00:00.000Z', autoConnect: false },
  ];
  state.family = { ownerId: state.profile.id, profiles: { [state.profile.id]: captureProfile(state, 'Perfil principal') } };
  expect(validateAppState(state)).toBe(true);
  return state;
}

async function main() {
  await mkdir(output, { recursive: true }); const fixture = await fixtureText();
  try { await writeFile(fixturePath, fixture, { flag: 'wx' }); } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || await readFile(fixturePath, 'utf8') !== fixture) throw error; }
  if (process.argv.includes('--prepare-only')) { console.log('Prepared targeted service fixture for Metro indexing.'); return; }
  const server = createServer(async (request, response) => {
    if (request.url?.startsWith('/assets/')) { try { const asset = await fetch(metro + request.url); response.setHeader('Content-Type', asset.headers.get('content-type') || 'application/octet-stream'); response.end(Buffer.from(await asset.arrayBuffer())); } catch { response.statusCode = 502; response.end(); } return; }
    response.setHeader('Content-Type', 'text/html;charset=utf-8'); response.end('<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{margin:0;width:100%;height:100%;overflow:hidden}#root{display:flex;flex-direction:column}</style><div id="root"></div><script src="' + metro + '/tmp/transtek-service-regression-fixture.tmp.bundle?platform=web&dev=true&hot=false&lazy=false"></script></html>');
  });
  let browser: Browser | undefined, page: Page | undefined, completed = false;
  const checks: string[] = [], errors: string[] = [], forbidden: string[] = [], evidence: Record<string, unknown> = {};
  try {
    const bundle = await fetch(metro + '/tmp/transtek-service-regression-fixture.tmp.bundle?platform=web&dev=true&hot=false&lazy=false'); const text = await bundle.text();
    if (!bundle.ok || !text.includes('__scaleRegression')) throw new Error('Fixture not indexed: ' + bundle.status + ' ' + text.slice(0, 180));
    await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(8110, '127.0.0.1', resolve); });
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const context = await browser.newContext({ viewport: { width: 393, height: 852 }, timezoneId: 'America/Mexico_City', reducedMotion: 'reduce' });
    await context.route('**/*', async route => { const request = route.request(), url = new URL(request.url()); if (![origin, metro].includes(url.origin) || request.method() !== 'GET') { forbidden.push(request.method() + ' ' + url.origin + url.pathname); await route.abort(); } else await route.continue(); });
    await context.addInitScript(({ state, key }) => {
      localStorage.setItem(key, JSON.stringify(state));
      sessionStorage.setItem('qa-transtek-bindings', JSON.stringify({ ['patient-sofia:11111111-2222-3333-4444-555555555555']: 7, ['patient-sofia:66666666-7777-8888-9999-AAAAAAAAAAAA']: 7 }));
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function(storageKey, value) { if (this === localStorage && storageKey === key && (window as any).__scaleDiskFailures > 0) { (window as any).__scaleDiskFailures--; throw new Error('Fallo sintético al guardar Transtek'); } write.call(this, storageKey, value); };
    }, { state: seed(), key: STORAGE_KEY });
    page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin); await expect.poll(async () => page!.evaluate(() => (window as any).__scaleQA?.snapshot()?.ready)).toBe(true);
    const snapshot = () => page!.evaluate(() => (window as any).__scaleQA.snapshot());
    const call = (method: string, args: unknown[] = [], regression = true) => page!.evaluate(({ method, args, regression }) => (window as any)[regression ? '__scaleRegression' : '__scaleQA'][method](...args), { method, args, regression });
    await expect.poll(async () => (await snapshot()).jc.status).toBe('connected'); const jcDisconnect = (await snapshot()).calls.jcDisconnect;

    // A pending disk preference must not revive a connection after explicit stop.
    const resumesBeforeStop = (await snapshot()).calls.resume.length;
    await call('holdDisk'); await call('resume', [scaleId]); await expect.poll(() => call('diskPending')).toBe(true);
    await call('stop'); await expect.poll(async () => (await snapshot()).scale.status).toBe('disconnected'); await call('releaseDisk'); await expect.poll(() => call('stopDone')).toBe(true);
    expect((await snapshot()).calls.resume.length).toBe(resumesBeforeStop); expect((await snapshot()).state.linkedHealthDevices.find((item: any) => item.id === scaleId).autoConnect).toBe(false);
    checks.push('disconnect wins over a pending preference write; its old resume continuation never reaches native transport');

    await call('resume', [scaleId]); await expect.poll(async () => (await snapshot()).scale.status).toBe('waiting');
    const firstTime = Date.parse('2026-12-01T18:00:00Z') / 1000;
    await call('weight', [68.45, firstTime], false); await expect.poll(async () => (await snapshot()).scale.history.length).toBe(1);
    await call('holdSnapshot'); await call('resume', [scaleId]); await expect.poll(() => call('snapshotPending')).toBe(true);
    await call('stateSlot', [3]); await call('weight', [99.95, firstTime + 60, true, { userNumber: 3 }], false);
    expect((await snapshot()).scale.history.every((item: any) => item.userNumber === 7)).toBe(true); expect((await snapshot()).scale.reading.weightKg).toBe(68.45);
    await call('releaseSnapshot', [scaleId, 3]); await expect.poll(async () => (await snapshot()).scale.status).toBe('error');
    expect((await snapshot()).scale.history.every((item: any) => item.userNumber === 7)).toBe(true); expect((await snapshot()).scale.reading.weightKg).toBe(68.45);
    checks.push('same-device resume retains its approved slot7 and rejects unsolicited slot3 weights and a conflicting slot3 binding snapshot without mixing caches');

    await call('resume', [scaleId]); await expect.poll(async () => (await snapshot()).scale.status).toBe('waiting');
    await call('holdSnapshot'); await call('resume', [otherId]); await expect.poll(() => call('snapshotPending')).toBe(true);
    await call('stateSlot', [3]); await call('weight', [99.85, firstTime + 120, true, { deviceId: otherId, deviceName: 'Transtek QA alternativa', userNumber: 3 }], false);
    await call('weight', [69.05, firstTime + 120, true, { deviceId: otherId, deviceName: 'Transtek QA alternativa', userNumber: 7 }], false);
    expect((await snapshot()).scale.userNumber).toBeUndefined(); expect((await snapshot()).scale.history).toEqual([]); expect((await snapshot()).scale.reading).toBeUndefined();
    await call('releaseSnapshot', [otherId, 7]); await expect.poll(async () => (await snapshot()).scale.history.length).toBe(1);
    const staged = await snapshot(); expect(staged.scale.userNumber).toBe(7); expect(staged.scale.reading.weightKg).toBe(69.05); expect(staged.scale.history[0].userNumber).toBe(7); expect(staged.scale.history[0].deviceId).toBe(otherId);
    evidence.stagedReplay = { history: staged.scale.history.map((item: any) => ({ deviceId: item.deviceId, userNumber: item.userNumber, weightKg: item.weightKg, measuredAt: item.measuredAt })), discardedForeignWeight: 99.85 };
    checks.push('pre-snapshot weights remain unpublished until binding confirmation; the authenticated slot7 backlog replays and foreign slot3 is discarded');

    const beforeSwitch = (await snapshot()).calls.resume.length;
    await call('holdDisk'); await call('resume', [scaleId]); await expect.poll(() => call('diskPending')).toBe(true);
    await call('resume', [otherId]); await call('releaseDisk'); await expect.poll(async () => (await snapshot()).calls.resume.length).toBe(beforeSwitch + 1);
    expect((await snapshot()).calls.resume.slice(beforeSwitch)).toEqual([otherId]); expect((await snapshot()).scale.device.id).toBe(otherId);
    expect((await snapshot()).state.linkedHealthDevices.find((item: any) => item.id === otherId).autoConnect).toBe(true);
    checks.push('a newer B selection wins over an older A resume blocked on persistence; the stale A native resume is never issued');

    // Reproduce failed pair-result A, then move to B and invoke the old retry.
    await call('scan'); await expect.poll(async () => (await snapshot()).scale.status).toBe('scanning'); await call('pair', [scaleId]);
    const userRequest = await call('challenge', [], false); await page.evaluate(async requestId => { await (window as any).__scaleQA.controller().respondToPairing({ requestId, kind: 'user', userNumber: 7 }); }, userRequest.requestId);
    const confirmRequest = await call('challenge', [], false); await page.evaluate(async requestId => { await (window as any).__scaleQA.controller().respondToPairing({ requestId, kind: 'confirm', confirmed: true }); }, confirmRequest.requestId);
    await call('failWrites', [1], false); const codeRequest = await call('challenge', [], false); await page.evaluate(async requestId => { await (window as any).__scaleQA.controller().respondToPairing({ requestId, kind: 'code', code: 'QA7code' }); }, codeRequest.requestId);
    await expect.poll(async () => !!(await snapshot()).scale.linkError).toBe(true); await call('resume', [otherId]); await expect.poll(async () => (await snapshot()).scale.status).toBe('waiting'); expect((await snapshot()).scale.linkError).toBe('');
    const beforeRetry = await snapshot(); await call('retry'); await expect.poll(() => call('retryDone')).toBe(true);
    expect((await snapshot()).calls.diskWrites).toBe(beforeRetry.calls.diskWrites); expect((await snapshot()).state.linkedHealthDevices.find((item: any) => item.id === scaleId).autoConnect).toBe(false); expect((await snapshot()).scale.device.id).toBe(otherId);
    checks.push('a failed A pair-result cannot be retried while managing B; new intent clears its error and retry cannot relink or prefer A');

    await call('scan'); await expect.poll(async () => (await snapshot()).scale.status).toBe('scanning'); await call('stopScan'); await expect.poll(async () => (await snapshot()).scale.status).toBe('idle');
    const beforeLate = await snapshot(); await call('lateScan'); expect((await snapshot()).scale.status).toBe('idle'); expect((await snapshot()).scale.devices.length).toBe(beforeLate.scale.devices.length);
    expect((await snapshot()).calls.jcDisconnect).toBe(jcDisconnect);
    checks.push('late scanning and discovery events after cancellation cannot resurrect search or change JC');
    expect(errors).toEqual([]); expect(forbidden).toEqual([]); completed = true;
    await writeFile(output + '/result.json', JSON.stringify({ result: 'PASS', checkedAt: new Date().toISOString(), checks, evidence, errors, forbidden, scope: 'Targeted production provider/hook regressions with deferred synthetic disk/native replies. No vendor SDK, BLE, iPhone or external service executed.' }, null, 2));
    for (const name of ['failure.txt', 'failure-state.json', 'failure-errors.json']) await unlink(output + '/' + name).catch(() => {});
    console.log('PASS targeted Transtek service regressions: ' + checks.length + ' cases.');
  } catch (error) {
    await writeFile(output + '/failure.txt', String(error)); await writeFile(output + '/failure-errors.json', JSON.stringify({ errors, forbidden }, null, 2));
    if (page) await writeFile(output + '/failure-state.json', JSON.stringify(await page.evaluate(() => (window as any).__scaleQA?.snapshot()).catch(() => null) ?? null, null, 2));
    throw error;
  } finally { await browser?.close(); server.closeAllConnections(); if (server.listening) await new Promise<void>(resolve => server.close(() => resolve())); if (completed) await unlink(fixturePath).catch(() => {}); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
