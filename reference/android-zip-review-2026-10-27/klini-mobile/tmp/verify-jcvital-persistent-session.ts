import { chromium, expect, type Browser, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdir, unlink, writeFile } from 'node:fs/promises';

const metro = 'http://127.0.0.1:8102', origin = 'http://127.0.0.1:8110';
const output = 'test-results/jcvital-persistent-session-v19';
const fixturePath = 'tmp/jcvital-persistent-session-fixture.tmp.tsx';
const deviceId = '11223344-5566-7788-9900-AABBCCDDEEFF';
const fixture = `// @ts-nocheck -- isolated controlled transport, never shipped.
import React,{useState} from 'react';
import {AppRegistry,AppState,Text,View} from 'react-native';
import {useJcVitalSession} from '../src/services/useJcVital';
const appListeners=new Set();
Object.defineProperty(AppState,'currentState',{value:'active',writable:true,configurable:true});
const appListener=AppState.addEventListener.bind(AppState);
AppState.addEventListener=(event,callback)=>event==='change'?(appListeners.add(callback),{remove:()=>appListeners.delete(callback)}):appListener(event,callback);
const listeners={onDevice:new Set(),onState:new Set(),onPacket:new Set()};
const calls={availability:0,permissions:0,scan:0,stopScan:0,connect:0,disconnect:0,read:0,getConnectionState:0,resume:0};
const device={id:'${deviceId}',name:'JCV8B QA persistente sintético',rssi:null};
const other={id:'AA:BB:CC:DD:EE:FF',name:'JCV8B QA otro equipo',rssi:-50};
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no});return{promise,resolve,reject};};
let controller,permission,connection,read,selected,snapshotRequest,scanning=false,lastConnect='unset',nativeState={status:'idle'};
const emit=(event,value)=>{for(const callback of [...listeners[event]])callback(value);};
function nativeEvent(value){nativeState={...value};emit('onState',value);}
const transport={
getAvailability:async()=>{calls.availability++;return{supported:true,bluetoothState:'on'};},
requestPermissions:()=>{calls.permissions++;permission=deferred();return permission.promise;},
startScan:async()=>{calls.scan++;scanning=true;nativeEvent({status:'scanning'});},
stopScan:async()=>{calls.stopScan++;if(scanning){scanning=false;nativeEvent({status:'idle'});}},
connect:id=>{calls.connect++;selected=id;connection=deferred();nativeEvent({status:'connecting',deviceId:id,deviceName:device.name});return connection.promise;},
disconnect:async()=>{calls.disconnect++;scanning=false;selected=undefined;connection?.reject(new Error('cancelled'));connection=undefined;read?.reject(new Error('cancelled'));read=undefined;nativeEvent({status:'disconnected',reconnecting:false});},
readLatest:()=>{calls.read++;if(read)return Promise.reject(new Error('BUSY'));read=deferred();return read.promise;},
getConnectionState:async()=>{calls.getConnectionState++;return snapshotRequest?snapshotRequest.promise:{...nativeState};},
resumeConnection:async(id,name)=>{calls.resume++;selected=id;if(nativeState.status==='connected'&&nativeState.deviceId===id){nativeEvent({...nativeState});return;}nativeEvent({status:'connecting',deviceId:id,deviceName:name,reconnecting:true});},
addListener:(event,callback)=>{listeners[event].add(callback);return{remove:()=>listeners[event].delete(callback)};}
};
function Probe({profile,permitted,options,consumer}){controller=useJcVitalSession(profile,permitted,transport,options);return <><Text testID='state'>{JSON.stringify(controller)}</Text>{consumer&&<Text testID='consumer'>Body consumer {controller.status}</Text>}</>;}
function Fixture(){const[profile,setProfile]=useState('qa-owner'),[mounted,setMounted]=useState(true),[consumer,setConsumer]=useState(true),[options,setOptions]=useState({});window.__persistentQA={
snapshot:()=>({profile,mounted,consumer,lastConnect,calls:{...calls},nativeState:{...nativeState},listeners:Object.fromEntries(Object.entries(listeners).map(([name,value])=>[name,value.size])),state:JSON.parse(document.querySelector('[data-testid="state"]')?.textContent||'null')}),
scan:()=>void controller.scan(),grant:()=>permission?.resolve({granted:true}),cancel:()=>void controller.stopScan(),
discover:()=>{emit('onDevice',device);emit('onDevice',{...device,rssi:-40});emit('onDevice',other);},
connect:()=>{lastConnect='pending';void controller.connect(device.id).then(value=>lastConnect=value);},connectOther:()=>void controller.connect(other.id),
settleConnectOnly:()=>{connection?.resolve();connection=undefined;},
ready:()=>{nativeEvent({status:'connected',deviceId:device.id,deviceName:device.name,reconnecting:false});connection?.resolve();connection=undefined;},
finishRead:()=>{read?.resolve();read=undefined;},
packet:(kind,payload,id=device.id)=>emit('onPacket',{kind,payload,deviceId:id,deviceName:device.name,receivedAt:'2026-12-01T19:00:00.000Z'}),
drop:()=>{read?.reject(new Error('DISCONNECTED'));read=undefined;nativeEvent({status:'disconnected',deviceId:device.id,deviceName:device.name,reconnecting:true});},
reconnecting:()=>nativeEvent({status:'connecting',deviceId:device.id,deviceName:device.name,reconnecting:true}),
foreignReady:()=>nativeEvent({status:'connected',deviceId:other.id,deviceName:other.name,reconnecting:true}),
readyOther:()=>{nativeEvent({status:'connected',deviceId:other.id,deviceName:other.name,reconnecting:false});connection?.resolve();connection=undefined;},
deferSnapshot:()=>{snapshotRequest=deferred();nativeState={status:'connected',deviceId:device.id,deviceName:device.name};},settleSnapshot:()=>{const request=snapshotRequest;snapshotRequest=undefined;request?.resolve({status:'connected',deviceId:device.id,deviceName:device.name});},
disconnect:()=>void controller.disconnect(),
appState:state=>{AppState.currentState=state;if(state==='background'){read?.reject(new Error('BACKGROUND'));read=undefined;}for(const callback of [...appListeners])callback(state);},
hideConsumer:()=>setConsumer(false),showConsumer:()=>setConsumer(true),profile:()=>setProfile(value=>value==='qa-owner'?'qa-family':'qa-owner'),
unmount:()=>setMounted(false),mount:()=>setMounted(true),options:next=>setOptions(next)
};return <View style={{padding:20}}><Text>QA persistencia de sesión. Transporte sintético, sin Bluetooth.</Text>{mounted&&<Probe key={profile} profile={profile} permitted={profile==='qa-owner'} options={options} consumer={consumer}/>}</View>;}
AppRegistry.registerComponent('JcPersistentQA',()=>Fixture);AppRegistry.runApplication('JcPersistentQA',{rootTag:document.getElementById('root')});`;

async function main() {
  await mkdir(output, { recursive: true }); await writeFile(fixturePath, fixture, { flag: 'wx' });
  const server = createServer(async (request, response) => {
    if (request.url?.startsWith('/assets/')) {
      try { const result = await fetch(metro + request.url); response.statusCode = result.status; response.setHeader('Content-Type', result.headers.get('content-type') || 'application/octet-stream'); response.end(Buffer.from(await result.arrayBuffer())); }
      catch { response.statusCode = 502; response.end(); }
      return;
    }
    response.setHeader('Content-Type', 'text/html;charset=utf-8');
    response.end('<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div><script src="' + metro + '/tmp/jcvital-persistent-session-fixture.tmp.bundle?platform=web&dev=true&hot=false&lazy=false"></script></html>');
  });
  let browser: Browser | undefined, page: Page | undefined;
  const checks: { name: string; state: unknown }[] = [], errors: string[] = [], forbidden: string[] = [];
  try {
    await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(8110, '127.0.0.1', resolve); });
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const context = await browser.newContext({ viewport: { width: 393, height: 852 }, timezoneId: 'America/Mexico_City', reducedMotion: 'reduce' });
    await context.route('**/*', async route => { const request = route.request(), url = new URL(request.url()); if (![metro, origin].includes(url.origin) || request.method() !== 'GET') { forbidden.push(request.method() + ' ' + url.origin + url.pathname); await route.abort(); } else await route.continue(); });
    page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
    await page.clock.install({ time: new Date('2026-12-01T19:00:00.000Z') });
    await page.goto(origin); await expect(page.getByTestId('state')).toBeVisible({ timeout: 90000 });
    const snapshot = () => page!.evaluate(() => (window as any).__persistentQA.snapshot());
    const state = async () => (await snapshot()).state;
    const invoke = (method: string, args: unknown[] = []) => page!.evaluate(({ method, args }) => (window as any).__persistentQA[method](...args), { method, args });
    const record = async (name: string) => { checks.push({ name, state: await snapshot() }); };
    await expect.poll(async () => (await state()).availability?.supported).toBe(true);
    const storageBefore = await page.evaluate(() => JSON.stringify(localStorage));

    await invoke('scan'); await expect.poll(async () => (await snapshot()).calls.permissions).toBe(1);
    await invoke('scan'); expect((await snapshot()).calls.permissions).toBe(1);
    await invoke('appState', ['inactive']); await invoke('grant');
    await expect.poll(async () => (await state()).status).toBe('scanning');
    await invoke('appState', ['active']);
    await invoke('discover'); await expect.poll(async () => (await state()).devices.length).toBe(2);
    expect((await state()).devices.find((value: { id: string }) => value.id === deviceId).rssi).toBe(-40);
    await record('permission inactive keeps explicit pending search and deduplicates discovered devices');

    await invoke('connect'); await expect.poll(async () => (await snapshot()).calls.connect).toBe(1);
    await invoke('connect'); expect((await snapshot()).calls.connect).toBe(1);
    await invoke('settleConnectOnly'); await expect.poll(async () => (await snapshot()).lastConnect).toBeNull();
    expect((await state()).status).toBe('connecting'); expect((await snapshot()).calls.read).toBe(0);
    await invoke('ready'); await expect.poll(async () => (await state()).status).toBe('connected');
    await expect.poll(async () => (await snapshot()).calls.read).toBe(1);
    await invoke('packet', ['steps', [{ date: '2026.12.01', step: 1300 }]]);
    await invoke('packet', ['oxygen', [{ date: '2026.12.01 12:00:00', Blood_oxygen: 98 }], 'AA:BB:CC:DD:EE:FF']);
    await expect.poll(async () => (await state()).readings.steps?.value).toBe(1300); expect((await state()).readings.oxygen).toBeUndefined();
    await invoke('finishRead'); await page.clock.runFor(3100); await expect.poll(async () => (await state()).busy).toBe(false);
    await record('native acceptance before ACK never invents connection; ready reads once and only selected-device packets publish');

    const connectedCalls = (await snapshot()).calls;
    await invoke('hideConsumer'); await expect(page.getByTestId('consumer')).toHaveCount(0);
    expect((await state()).status).toBe('connected'); expect((await snapshot()).calls.disconnect).toBe(connectedCalls.disconnect);
    await invoke('showConsumer'); await expect(page.getByTestId('consumer')).toContainText('connected');
    expect((await snapshot()).calls.connect).toBe(connectedCalls.connect);
    await record('navigation consumer disappearance does not own or disconnect the persistent session');

    await invoke('appState', ['inactive']); expect((await state()).status).toBe('connected');
    expect((await snapshot()).calls.disconnect).toBe(connectedCalls.disconnect);
    await invoke('appState', ['background']); expect((await snapshot()).nativeState.status).toBe('connected');
    expect((await snapshot()).calls.disconnect).toBe(connectedCalls.disconnect);
    await invoke('packet', ['steps', [{ date: '2026.12.01', step: 9999 }]]);
    expect((await state()).readings.steps?.value).not.toBe(9999);
    await invoke('appState', ['active']);
    await record('inactive and background preserve physical connection while background packets do not expose foreground readings');

    await invoke('finishRead'); await page.clock.runFor(3100);
    const beforeLoss = (await snapshot()).calls;
    await invoke('drop'); await invoke('foreignReady');
    expect((await state()).device?.id).not.toBe('AA:BB:CC:DD:EE:FF');
    await invoke('reconnecting'); await invoke('ready');
    await expect.poll(async () => (await state()).status).toBe('connected');
    expect((await state()).device.id).toBe(deviceId);
    expect((await snapshot()).calls.scan).toBe(beforeLoss.scan);
    await expect.poll(async () => (await snapshot()).calls.read).toBeGreaterThan(beforeLoss.read);
    await record('unexpected loss retains approved identity and accepts same-device ready without another manual search');

    await invoke('finishRead'); await page.clock.runFor(3100);
    await invoke('disconnect'); await expect.poll(async () => (await state()).status).toBe('disconnected');
    const manualCalls = (await snapshot()).calls;
    await invoke('reconnecting'); await invoke('ready'); await invoke('packet', ['steps', [{ date: '2026.12.01', step: 9999 }]]);
    expect((await state()).status).toBe('disconnected'); expect((await state()).readings).toEqual({});
    await page.clock.runFor(180_000); expect((await snapshot()).calls.resume).toBe(manualCalls.resume); expect((await snapshot()).calls.connect).toBe(manualCalls.connect);
    await record('explicit disconnect wins against late reconnect events and does not automatically restart');

    await invoke('profile'); await expect.poll(async () => (await state()).availability?.supported).toBe(false);
    await invoke('ready'); await invoke('packet', ['steps', [{ date: '2026.12.01', step: 9999 }]]);
    expect((await state()).device).toBeNull(); expect((await state()).readings).toEqual({});
    await record('unpermitted patient cannot adopt another patient session or packets');
    await invoke('unmount'); await expect(page.getByTestId('state')).toHaveCount(0);
    expect((await snapshot()).listeners).toEqual({ onDevice: 0, onState: 0, onPacket: 0 });
    await invoke('profile');await invoke('options',[{approvedDevices:[{id:deviceId,name:'JCV8B QA persistente sintético',provider:'jc-vital-v8',kind:'bracelet',linkedAt:'2026-12-01T00:00:00.000Z',autoConnect:true}]}]);await invoke('deferSnapshot');const beforeDeferred=(await snapshot()).calls;await invoke('mount');await expect.poll(async()=>(await snapshot()).calls.getConnectionState).toBe(beforeDeferred.getConnectionState+1);await invoke('options',[{approvedDevices:[]}]);await invoke('settleSnapshot');await expect.poll(async()=>(await snapshot()).calls.disconnect).toBe(beforeDeferred.disconnect+1);expect((await state()).device).toBeNull();expect((await state()).readings).toEqual({});await record('deferred native snapshot is cancelled when its approved association is removed while awaiting hydration');
    await invoke('unmount');await invoke('options',[{approvedDevices:[{id:deviceId,name:'JCV8B QA persistente sintético',provider:'jc-vital-v8',kind:'bracelet',linkedAt:'2026-12-01T00:00:00.000Z',autoConnect:true},{id:'AA:BB:CC:DD:EE:FF',name:'JCV8B QA otro equipo',provider:'jc-vital-v8',kind:'bracelet',linkedAt:'2026-12-01T00:00:00.000Z',autoConnect:false}]}]);await invoke('deferSnapshot');const beforeNewIntent=(await snapshot()).calls;await invoke('mount');await expect.poll(async()=>(await snapshot()).calls.getConnectionState).toBe(beforeNewIntent.getConnectionState+1);await invoke('scan');await invoke('grant');await expect.poll(async()=>(await state()).status).toBe('scanning');await invoke('discover');await invoke('connectOther');await expect.poll(async()=>(await state()).status).toBe('connecting');const disconnectsBeforeOldSnapshot=(await snapshot()).calls.disconnect;await invoke('settleSnapshot');expect((await snapshot()).calls.disconnect).toBe(disconnectsBeforeOldSnapshot);await invoke('readyOther');await expect.poll(async()=>(await state()).device?.id).toBe('AA:BB:CC:DD:EE:FF');await invoke('finishRead');await record('old deferred snapshot cannot cancel a new explicit search and connection to B');await invoke('unmount');
    expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(storageBefore);
    expect(errors).toEqual([]); expect(forbidden).toEqual([]);
    await writeFile(output + '/result.json', JSON.stringify({ result: 'PASS', checkedAt: new Date().toISOString(), checks, errors, forbidden, scope: 'Actual production session hook with controlled native contract and clock. No real SDK, BLE, phone or remote service contacted. Actual global provider/navigation and interval UI require separate integration coverage.' }, null, 2));
    for(const file of ['failure.txt','failure.png'])await unlink(output+'/'+file).catch(()=>{});
    console.log('PASS persistent JC Vital session: ' + checks.length + ' lifecycle scenarios.');
  } catch (error) { await writeFile(output + '/failure.txt', String(error)); await page?.screenshot({ path: output + '/failure.png' }).catch(() => {}); throw error; }
  finally { await browser?.close(); server.closeAllConnections(); if (server.listening) await new Promise<void>(resolve => server.close(() => resolve())); await unlink(fixturePath).catch(() => {}); }
}
void main();
