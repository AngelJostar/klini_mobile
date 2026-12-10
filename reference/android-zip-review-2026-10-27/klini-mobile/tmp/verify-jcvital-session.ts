import { chromium, expect, type Browser, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdir, unlink, writeFile } from 'node:fs/promises';

const metro = 'http://127.0.0.1:8102', origin = 'http://127.0.0.1:8108';
const output = 'test-results/jcvital-auto-session-v16', fixturePath = 'tmp/jcvital-session-fixture.tmp.tsx';
const fixture = `import React,{useState} from 'react';
import {AppRegistry,AppState,Text,View} from 'react-native';
import {useJcVitalSession} from '../src/services/useJcVital';
const appStateListeners=new Set();
Object.defineProperty(AppState,'currentState',{value:'active',writable:true,configurable:true});
const originalAppStateListener=AppState.addEventListener.bind(AppState);
AppState.addEventListener=(type,callback)=>{if(type!=='change')return originalAppStateListener(type,callback);appStateListeners.add(callback);return{remove:()=>appStateListeners.delete(callback)};};
const listeners={onDevice:new Set(),onState:new Set(),onPacket:new Set()};
const calls={availability:0,permissions:0,startScan:0,stopScan:0,connect:0,disconnect:0,read:0};
const defer=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no});return {promise,resolve,reject};};
let permission,connection,read,oldRead,scanning=false,selected,controller,recoverWhenStarting=false,lastConnectResult='not-set';
const emit=(name,value)=>{for(const callback of [...listeners[name]])callback(value);};
const transport={
getAvailability:async()=>{calls.availability++;return {supported:true,bluetoothState:'on'};},
requestPermissions:()=>{calls.permissions++;permission=defer();return permission.promise;},
startScan:async()=>{calls.startScan++;scanning=true;emit('onState',{status:'scanning'});if(recoverWhenStarting){recoverWhenStarting=false;emit('onDevice',recovered);}},
stopScan:async()=>{calls.stopScan++;if(scanning){scanning=false;emit('onState',{status:'idle'});}},
connect:(id)=>{calls.connect++;selected=id;connection=defer();emit('onState',{status:'connecting',deviceId:id});return connection.promise;},
disconnect:async()=>{calls.disconnect++;scanning=false;selected=undefined;connection?.reject(new Error('cancelled'));connection=undefined;if(read){oldRead=read;read.reject(new Error('cancelled'));read=undefined;}emit('onState',{status:'disconnected'});},
readLatest:()=>{calls.read++;if(read)return Promise.reject(new Error('BUSY'));read=defer();return read.promise;},
addListener:(name,fn)=>{listeners[name].add(fn);return {remove:()=>listeners[name].delete(fn)};}
};
const device={id:'AA:BB:CC:DD:EE:FF',name:'JCVital V8 sintético',rssi:-50};
const recovered={id:'11223344-5566-7788-9900-AABBCCDDEEFF',name:'JCV8B equipo recuperado sintético',rssi:null};
function Probe({profile,permitted}){controller=useJcVitalSession(profile,permitted,transport);return <Text testID='state'>{JSON.stringify({status:controller.status,busy:controller.busy,devices:controller.devices,device:controller.device,readings:controller.readings,battery:controller.battery,error:controller.error,availability:controller.availability,scanFinished:controller.scanFinished})}</Text>;}
function Fixture(){const [profile,setProfile]=useState('owner'),[mounted,setMounted]=useState(true);window.__sessionQA={
snapshot:()=>({profile,mounted,lastConnectResult,appState:AppState.currentState,calls:{...calls},listeners:Object.fromEntries(Object.entries(listeners).map(([k,v])=>[k,v.size])),state:JSON.parse(document.querySelector('[data-testid="state"]')?.textContent||'null')}),
scan:()=>{void controller.scan();},cancel:()=>{void controller.stopScan();},connect:()=>{lastConnectResult='pending';void controller.connect(device.id).then(value=>{lastConnectResult=value;});},disconnect:()=>{void controller.disconnect();},refresh:()=>{void controller.refresh();},
appState:next=>{AppState.currentState=next;for(const callback of [...appStateListeners])callback(next);},
finishScan:()=>{scanning=false;emit('onState',{status:'idle'});},
recover:()=>emit('onDevice',recovered),connectRecovered:()=>{void controller.connect(recovered.id);},
recoverBeforeScanResolves:()=>{recoverWhenStarting=true;},
grant:()=>permission?.resolve({granted:true}),ackDisconnect:()=>emit('onState',{status:'disconnected'}),
discover:()=>{emit('onDevice',device);emit('onDevice',{...device,rssi:-42});},
ready:()=>{emit('onState',{status:'connected',deviceId:device.id,deviceName:device.name});connection?.resolve();connection=undefined;},
settleConnectOnly:()=>{connection?.resolve();connection=undefined;},
emitReadyOnly:()=>emit('onState',{status:'connected',deviceId:device.id,deviceName:device.name}),
finishRead:()=>{read?.resolve();read=undefined;},
readyRecovered:()=>{emit('onState',{status:'connected',deviceId:recovered.id,deviceName:recovered.name});connection?.resolve();connection=undefined;},
packet:(kind,payload,id=device.id)=>emit('onPacket',{kind,payload,deviceId:id,deviceName:device.name,receivedAt:'2026-11-30T18:30:00.000Z'}),
oldComplete:()=>oldRead?.resolve(),profile:()=>setProfile(value=>value==='owner'?'family':'owner'),unmount:()=>setMounted(false),mount:()=>setMounted(true)
};return <View style={{padding:20}}><Text>Real session hook, controlled synthetic transport. No BLE.</Text>{mounted&&<Probe key={profile} profile={profile} permitted={profile==='owner'}/>}</View>;}
AppRegistry.registerComponent('JcSessionQA',()=>Fixture);AppRegistry.runApplication('JcSessionQA',{rootTag:document.getElementById('root')});`;

async function main() {
  await mkdir(output, { recursive: true });
  await writeFile(fixturePath, fixture, { flag: 'wx' });
  const server = createServer(async (request, response) => {
    if (request.url?.startsWith('/assets/')) {
      try { const asset = await fetch(metro + request.url); response.statusCode = asset.status; response.setHeader('Content-Type', asset.headers.get('content-type') || 'application/octet-stream'); response.end(Buffer.from(await asset.arrayBuffer())); }
      catch { response.statusCode = 502; response.end(); }
      return;
    }
    response.setHeader('Content-Type', 'text/html;charset=utf-8');
    response.end('<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script src="' + metro + '/tmp/jcvital-session-fixture.tmp.bundle?platform=web&dev=true&hot=false&lazy=false"></script></html>');
  });
  let browser: Browser | undefined, page: Page | undefined;
  const checks: { name: string; state: unknown }[] = [], errors: string[] = [], forbidden: string[] = [];
  try {
    await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(8108, '127.0.0.1', resolve); });
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const context = await browser.newContext({ viewport: { width: 393, height: 852 } });
    await context.route('**/*', async route => { const req = route.request(), url = new URL(req.url()); if (![metro, origin].includes(url.origin) || req.method() !== 'GET') { forbidden.push(req.method() + ' ' + url.origin + url.pathname); await route.abort(); } else await route.continue(); });
    page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin);
    await expect(page.getByTestId('state')).toBeVisible({ timeout: 90000 });
    const snapshot = () => page!.evaluate(() => (window as any).__sessionQA.snapshot());
    const invoke = (method: string, args: unknown[] = []) => page!.evaluate(({ method, args }) => (window as any).__sessionQA[method](...args), { method, args });
    const state = async () => (await snapshot()).state;
    const record = async (name: string) => { checks.push({ name, state: await snapshot() }); };
    await expect.poll(async () => (await state()).availability?.supported).toBe(true);
    expect((await snapshot()).appState).toBe('active');
    const storageBefore = await page.evaluate(() => JSON.stringify(localStorage));

    await page.evaluate(() => { (window as any).__sessionQA.scan(); (window as any).__sessionQA.scan(); });
    await expect.poll(async () => (await snapshot()).calls.permissions).toBe(1);
    await invoke('ackDisconnect');
    expect((await state()).busy).toBe(true);
    await invoke('scan'); expect((await snapshot()).calls.permissions).toBe(1);
    expect((await snapshot()).calls.startScan).toBe(0);
    await record('scan-preparation-keeps-lock-across-no-id-disconnect-and-double-click');

    await invoke('cancel'); await invoke('grant');
    await expect.poll(async () => (await state()).busy).toBe(false);
    expect((await snapshot()).calls.startScan).toBe(0);
    await record('cancelled-permission-wait-does-not-start-scan');

    await invoke('scan'); await expect.poll(async () => (await snapshot()).calls.permissions).toBe(2);
    await invoke('grant'); await expect.poll(async () => (await state()).status).toBe('scanning');
    await invoke('discover'); await expect.poll(async () => (await state()).devices.length).toBe(1);
    expect((await state()).devices[0].rssi).toBe(-42);
    await page.evaluate(() => { (window as any).__sessionQA.connect(); (window as any).__sessionQA.connect(); });
    await expect.poll(async () => (await snapshot()).calls.connect).toBe(1);
    expect((await state()).status).toBe('connecting'); expect((await state()).device).toBeNull();
    await invoke('packet', ['heart-rate', [{ date: '2026.11.30 12:30:00', onceHeartValue: '72' }]]);
    expect((await state()).readings).toEqual({});
    await record('connect-double-click-guard-and-no-packet-before-ready');

    await invoke('ready'); await expect.poll(async () => (await snapshot()).calls.read).toBe(1);
    await expect.poll(async () => (await state()).status).toBe('connected');
    await page.evaluate(() => { (window as any).__sessionQA.refresh(); (window as any).__sessionQA.refresh(); });
    expect((await snapshot()).calls.read).toBe(1);
    await invoke('packet', ['heart-rate', [{ date: '2026.11.30 12:30:00', onceHeartValue: '72' }]]);
    await invoke('packet', ['steps', [{ date: '2026.11.30', step: '1234' }]]);
    await invoke('packet', ['battery', { batteryLevel: '80' }]);
    await invoke('packet', ['oxygen', [{ date: '2026.11.30 12:30:00', Blood_oxygen: '98' }], '11:22:33:44:55:66']);
    await expect.poll(async () => Object.keys((await state()).readings).length).toBe(2);
    expect((await state()).readings['heart-rate'].value).toBe(72); expect((await state()).battery).toBe(80);
    expect((await state()).readings.oxygen).toBeUndefined();
    await record('ready-starts-one-read-and-only-selected-device-packets-are-published');

    await invoke('disconnect'); await expect.poll(async () => (await state()).status).toBe('disconnected');
    expect((await state()).devices).toEqual([]); expect((await state()).readings).toEqual({}); expect((await state()).device).toBeNull();
    expect((await state()).battery).toBeUndefined(); expect((await state()).busy).toBe(false); expect((await state()).error).toBe('');
    await invoke('connect'); expect((await snapshot()).calls.connect).toBe(1);
    await record('disconnect-clears-options-readings-and-pending-read-without-stale-error');

    await invoke('scan'); await expect.poll(async () => (await snapshot()).calls.permissions).toBe(3);
    await invoke('grant'); await expect.poll(async () => (await state()).status).toBe('scanning');
    await invoke('discover'); await invoke('connect'); await expect.poll(async () => (await snapshot()).calls.connect).toBe(2);
    expect((await state()).status).toBe('connecting');
    await invoke('disconnect'); await invoke('ready');
    await invoke('packet', ['heart-rate', [{ date: '2026.11.30 12:30:00', onceHeartValue: '90' }]]);
    expect((await state()).status).toBe('disconnected'); expect((await state()).device).toBeNull();
    expect((await state()).readings).toEqual({}); expect((await snapshot()).calls.read).toBe(1);
    await record('cancelled-connection-ignores-late-ready-and-packets');

    await invoke('scan'); await expect.poll(async () => (await snapshot()).calls.permissions).toBe(4);
    await invoke('grant'); await expect.poll(async () => (await state()).status).toBe('scanning');
    await invoke('discover'); await invoke('connect'); await expect.poll(async () => (await snapshot()).calls.connect).toBe(3);
    await invoke('ready'); await expect.poll(async () => (await snapshot()).calls.read).toBe(2);
    await invoke('packet', ['heart-rate', [{ date: '2026.11.30 12:30:00', onceHeartValue: '72' }]]);
    await expect.poll(async () => Object.keys((await state()).readings).length).toBe(1);
    await invoke('profile'); await expect.poll(async () => (await snapshot()).profile).toBe('family');
    await expect.poll(async () => (await state()).availability?.supported).toBe(false);
    await invoke('oldComplete'); await invoke('packet', ['heart-rate', [{ date: '2026.11.30 12:30:00', onceHeartValue: '90' }]]);
    expect((await state()).readings).toEqual({}); expect((await state()).devices).toEqual([]); expect((await state()).device).toBeNull();
    expect((await snapshot()).listeners).toEqual({ onDevice: 0, onState: 0, onPacket: 0 });
    await record('keyed-profile-change-releases-old-session-and-late-results-cannot-leak');

    await invoke('profile'); await expect.poll(async () => (await state()).availability?.supported).toBe(true);
    await invoke('scan'); await expect.poll(async () => (await snapshot()).calls.permissions).toBe(5);
    await invoke('grant'); await expect.poll(async () => (await state()).status).toBe('scanning');
    await invoke('discover'); await invoke('connect'); await expect.poll(async () => (await snapshot()).calls.connect).toBe(4);
    await invoke('ready'); await expect.poll(async () => (await snapshot()).calls.read).toBe(3);
    const beforeUnmount = (await snapshot()).calls.disconnect;
    await invoke('unmount'); await expect(page.getByTestId('state')).toHaveCount(0);
    await expect.poll(async () => (await snapshot()).calls.disconnect).toBe(beforeUnmount + 1);
    await invoke('oldComplete'); await invoke('packet', ['steps', [{ date: '2026.11.30', step: '999' }]]);
    expect((await snapshot()).listeners).toEqual({ onDevice: 0, onState: 0, onPacket: 0 });
    expect((await snapshot()).state).toBeNull();
    await record('unmount-cancels-pending-read-removes-listeners-and-drops-late-packets');

    await invoke('mount'); await expect.poll(async () => (await state()).availability?.supported).toBe(true);
    const beforePermissionSheet = (await snapshot()).calls;
    await invoke('scan'); await expect.poll(async () => (await snapshot()).calls.permissions).toBe(beforePermissionSheet.permissions + 1);
    const preparingDisconnects = (await snapshot()).calls.disconnect;
    await invoke('appState', ['inactive']);
    expect((await state()).busy).toBe(true);
    expect((await snapshot()).calls.disconnect).toBe(preparingDisconnects);
    await invoke('scan'); expect((await snapshot()).calls.permissions).toBe(beforePermissionSheet.permissions + 1);
    await invoke('appState', ['active']); await invoke('grant');
    await expect.poll(async () => (await state()).status).toBe('scanning');
    expect((await snapshot()).calls.startScan).toBe(beforePermissionSheet.startScan + 1);
    expect((await state()).scanFinished).toBe(false);
    await record('inactive-permission-sheet-keeps-pending-search-and-resumes-on-active');

    await invoke('finishScan'); await expect.poll(async () => (await state()).scanFinished).toBe(true);
    expect((await state()).status).toBe('idle'); expect((await state()).devices).toEqual([]);
    await record('native-empty-scan-completion-is-distinct-from-never-searched');

    await invoke('scan'); await expect.poll(async () => (await snapshot()).calls.permissions).toBe(beforePermissionSheet.permissions + 2);
    expect((await state()).scanFinished).toBe(false); await invoke('grant');
    await expect.poll(async () => (await state()).status).toBe('scanning');
    await invoke('recover'); await invoke('discover');
    await expect.poll(async () => (await state()).devices.length).toBe(2);
    expect((await state()).devices.map((device: { rssi: number | null }) => device.rssi)).toEqual([-42, null]);
    const beforeRecoveredConnect = (await snapshot()).calls.connect;
    await invoke('connectRecovered'); await expect.poll(async () => (await snapshot()).calls.connect).toBe(beforeRecoveredConnect + 1);
    expect((await state()).status).toBe('connecting'); expect((await state()).device).toBeNull();
    await invoke('readyRecovered'); await expect.poll(async () => (await state()).device?.rssi).toBeNull();
    expect((await state()).status).toBe('connected');
    expect((await state()).device.name).toBe('JCV8B equipo recuperado sintético');
    await record('recovered-device-with-unknown-rssi-sorts-last-and-connects-only-after-ready');

    const disconnectsBeforeInactive = (await snapshot()).calls.disconnect;
    await invoke('appState', ['inactive']);
    await expect.poll(async () => (await state()).status).toBe('disconnected');
    expect((await state()).device).toBeNull(); expect((await state()).readings).toEqual({});
    await expect.poll(async () => (await snapshot()).calls.disconnect).toBe(disconnectsBeforeInactive + 1);
    await record('inactive-outside-permission-preparation-still-clears-established-session');
    await invoke('appState', ['active']);

    const beforeBackgroundWait = (await snapshot()).calls;
    await invoke('scan'); await expect.poll(async () => (await snapshot()).calls.permissions).toBe(beforeBackgroundWait.permissions + 1);
    await invoke('appState', ['inactive']); expect((await state()).busy).toBe(true);
    await invoke('appState', ['background']); await expect.poll(async () => (await state()).busy).toBe(false);
    expect((await state()).status).toBe('disconnected'); expect((await state()).scanFinished).toBe(false);
    await invoke('grant'); await invoke('appState', ['active']);
    expect((await snapshot()).calls.startScan).toBe(beforeBackgroundWait.startScan);
    expect((await state()).devices).toEqual([]); expect((await state()).device).toBeNull();
    await record('real-background-during-permission-wait-cancels-and-late-grant-never-starts-search');

    const beforeInactiveCandidate = (await snapshot()).calls;
    await invoke('scan'); await expect.poll(async () => (await snapshot()).calls.permissions).toBe(beforeInactiveCandidate.permissions + 1);
    await invoke('appState', ['inactive']); await invoke('recoverBeforeScanResolves'); await invoke('grant');
    await expect.poll(async () => (await state()).status).toBe('scanning');
    expect((await snapshot()).appState).toBe('inactive');
    await expect.poll(async () => (await state()).devices.length).toBe(1);
    expect((await state()).devices[0].rssi).toBeNull();
    expect((await state()).device).toBeNull(); expect((await state()).readings).toEqual({});
    await invoke('appState', ['active']); expect((await state()).devices[0].name).toBe('JCV8B equipo recuperado sintético');
    await record('connected-candidate-emitted-before-permission-resolves-survives-inactive-without-readings');
    await invoke('appState', ['background']);
    await expect.poll(async () => (await state()).devices.length).toBe(0);
    await invoke('recover'); expect((await state()).devices).toEqual([]);
    await invoke('appState', ['active']);

    const beforeLateReady = (await snapshot()).calls;
    await invoke('scan'); await expect.poll(async () => (await snapshot()).calls.permissions).toBe(beforeLateReady.permissions + 1);
    await invoke('grant'); await expect.poll(async () => (await state()).status).toBe('scanning');
    await invoke('discover'); await invoke('connect'); await expect.poll(async () => (await snapshot()).calls.connect).toBe(beforeLateReady.connect + 1);
    await invoke('settleConnectOnly'); await expect.poll(async () => (await snapshot()).lastConnectResult).toBeNull();
    expect((await state()).status).toBe('connecting'); expect((await state()).device).toBeNull();
    expect((await snapshot()).calls.read).toBe(beforeLateReady.read);
    await record('native-connect-promise-before-ready-never-claims-connected-or-starts-a-read');

    await invoke('emitReadyOnly'); await expect.poll(async () => (await state()).status).toBe('connected');
    await expect.poll(async () => (await snapshot()).calls.read).toBe(beforeLateReady.read + 1);
    await invoke('packet', ['steps', [{ date: '2026.12.01', step: '1361' }]]);
    await expect.poll(async () => (await state()).readings.steps?.value).toBe(1361);
    expect((await snapshot()).calls.read).toBe(beforeLateReady.read + 1);
    await invoke('finishRead'); await expect.poll(async () => (await state()).busy, { timeout: 10000 }).toBe(false);
    await invoke('packet', ['steps', [{ date: '2026.12.01', step: '1362' }]]);
    await expect.poll(async () => (await state()).readings.steps?.value).toBe(1362);
    expect((await snapshot()).calls.read).toBe(beforeLateReady.read + 1);
    await record('late-ready-triggers-one-automatic-read-without-packet-busy-or-cooldown-loops');

    await invoke('disconnect'); await expect.poll(async () => (await state()).status).toBe('disconnected');
    const beforeReconnect = (await snapshot()).calls;
    await invoke('scan'); await expect.poll(async () => (await snapshot()).calls.permissions).toBe(beforeReconnect.permissions + 1);
    await invoke('grant'); await expect.poll(async () => (await state()).status).toBe('scanning');
    await invoke('discover'); await invoke('connect'); await expect.poll(async () => (await snapshot()).calls.connect).toBe(beforeReconnect.connect + 1);
    await invoke('settleConnectOnly'); expect((await snapshot()).calls.read).toBe(beforeReconnect.read);
    await invoke('emitReadyOnly'); await expect.poll(async () => (await snapshot()).calls.read).toBe(beforeReconnect.read + 1);
    expect((await state()).device.id).toBe('AA:BB:CC:DD:EE:FF');
    await invoke('finishRead'); await expect.poll(async () => (await state()).busy, { timeout: 10000 }).toBe(false);
    expect((await snapshot()).calls.read).toBe(beforeReconnect.read + 1);
    await record('reconnecting-the-same-id-starts-exactly-one-fresh-automatic-read');
    expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(storageBefore);
    expect(errors).toEqual([]); expect(forbidden).toEqual([]);
    await unlink(output + '/failure.txt').catch(() => {});
    await unlink(output + '/failure.png').catch(() => {});
    await writeFile(output + '/result.json', JSON.stringify({ result: 'PASS', checkedAt: new Date().toISOString(), checks, errors, forbidden, scope: 'Real production useJcVitalSession hook with injected controlled transport; React web runtime; no SDK, BLE, HealthKit or device hardware was contacted.' }, null, 2));
    console.log('PASS: real JC Vital session hook, ' + checks.length + ' controlled concurrency/cancellation scenarios.');
  } catch (error) {
    await writeFile(output + '/failure.txt', String(error));
    if (page && !page.isClosed()) await page.screenshot({ path: output + '/failure.png' }).catch(() => {});
    throw error;
  } finally {
    await browser?.close(); server.closeAllConnections();
    if (server.listening) await new Promise<void>(resolve => server.close(() => resolve()));
    await unlink(fixturePath);
  }
}
void main();
