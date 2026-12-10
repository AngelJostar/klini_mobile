import { chromium, expect, type Browser, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { captureProfile } from '../src/domain/family';
import { STORAGE_KEY, validateAppState } from '../src/domain/reducer';

const metro = 'http://127.0.0.1:8102', origin = 'http://127.0.0.1:8110';
const output = 'test-results/transtek-ui-20261201', fixturePath = 'tmp/transtek-ui-fixture.tmp.tsx';
const scaleId = '11111111-2222-3333-4444-555555555555', otherId = '66666666-7777-8888-9999-AAAAAAAAAAAA';
const jcId = 'AABBCCDD-1122-3344-5566-778899AABBCC';
const fixture = `// @ts-nocheck -- synthetic transport; never included in application packages.
import React,{useContext,useState} from 'react';
import{AppRegistry,AppState,Pressable,Text,View}from'react-native';
import{SafeAreaProvider}from'react-native-safe-area-context';
import{AppProvider,useAppStore}from'../src/state/store';
import JcVitalProvider from'../src/state/JcVitalProvider';
import TranstekProvider from'../src/state/TranstekProvider';
import{JcVitalContext}from'../src/services/jcVitalContext';
import{TranstekContext}from'../src/services/transtekContext';
import BodyParametersScreen from'../src/screens/BodyParametersScreen';
const appListeners=new Set();Object.defineProperty(AppState,'currentState',{value:'active',writable:true,configurable:true});const original=AppState.addEventListener.bind(AppState);AppState.addEventListener=(event,callback)=>event==='change'?(appListeners.add(callback),{remove:()=>appListeners.delete(callback)}):original(event,callback);
const scale={id:'${scaleId}',name:'Transtek QA precisa',rssi:-44},other={id:'${otherId}',name:'Transtek QA alternativa',rssi:-70};
const ls={onDevice:new Set(),onState:new Set(),onWeight:new Set(),onPairingRequest:new Set()},jcLs={onDevice:new Set(),onState:new Set(),onPacket:new Set()};
const calls={scan:0,stop:0,pair:[],respond:[],resume:[],disconnect:0,forget:[],jcDisconnect:0,jcResume:[],jcReads:0};
const bindings=JSON.parse(sessionStorage.getItem('qa-transtek-bindings')||'{}');const persist=()=>sessionStorage.setItem('qa-transtek-bindings',JSON.stringify(bindings));
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no});return{promise,resolve,reject};};
let nativeState={status:'idle'},owner,paired,pairing,activeRequest,lastCancelled,slot=7,requestIndex=0;
const emit=(type,event)=>{for(const callback of [...ls[type]])callback(event);};
function event(value){nativeState={...value};emit('onState',value);}
function request(kind){activeRequest={ownerId:owner,deviceId:paired.id,requestId:'scale-request-'+(++requestIndex),kind,...(kind==='user'?{users:[{userNumber:3,name:'Perfil ocupado QA',bound:true},{userNumber:7,name:'Perfil disponible QA',bound:false}]}:{})};emit('onPairingRequest',activeRequest);}
const scaleNative={getAvailability:async()=>({supported:true,bluetoothState:'on'}),requestPermissions:async()=>({granted:true}),startScan:async id=>{calls.scan++;owner=id;event({ownerId:id,status:'scanning'});emit('onDevice',{...scale,ownerId:id});emit('onDevice',{...other,ownerId:id});emit('onDevice',{...other,id:'FOREIGN',ownerId:'another-owner'});},stopScan:async()=>{calls.stop++;},pair:(id,target)=>{calls.pair.push(target);owner=id;paired=target===scale.id?scale:other;pairing=deferred();event({ownerId:id,status:'pairing',deviceId:target,deviceName:paired.name});request('user');return pairing.promise;},respondToPairing:async(id,response)=>{if(id!==owner||response.requestId!==activeRequest?.requestId||response.kind!==activeRequest?.kind)throw new Error('STALE');calls.respond.push({kind:response.kind,requestId:response.requestId,userNumber:response.userNumber,confirmed:response.confirmed,hasCode:typeof response.code==='string'});if(response.kind==='user'){if(response.userNumber!==7)throw new Error('BOUND');slot=response.userNumber;request('confirm');}else if(response.kind==='confirm'){if(!response.confirmed){pairing?.reject(new Error('CANCELLED'));event({ownerId:id,status:'disconnected'});}else request('code');}else{if(!response.code)throw new Error('NO_CODE');bindings[id+':'+paired.id]=slot;persist();activeRequest=undefined;event({ownerId:id,status:'connected',deviceId:paired.id,deviceName:paired.name,userNumber:slot});pairing?.resolve({id:paired.id,name:paired.name,userNumber:slot});pairing=undefined;}},resume:async(id,target)=>{calls.resume.push(target);owner=id;paired=target===scale.id?scale:other;const saved=bindings[id+':'+target];if(saved===undefined)throw new Error('NO_PRIVATE_BINDING');slot=saved;event({ownerId:id,status:'waiting',deviceId:target,deviceName:paired.name,userNumber:slot});},disconnect:async()=>{calls.disconnect++;if(pairing){lastCancelled=pairing;pairing.reject(new Error('CANCELLED'));pairing=undefined;}activeRequest=undefined;event({ownerId:owner,status:'disconnected'});},forget:async(id,target)=>{calls.forget.push(target);delete bindings[id+':'+target];persist();},getConnectionState:async()=>({...nativeState}),addListener:(kind,callback)=>{ls[kind].add(callback);return{remove:()=>ls[kind].delete(callback)};}};
let jcState={status:'idle'};const jcEmit=value=>{jcState={...value};for(const callback of [...jcLs.onState])callback(value);};
const jcNative={getAvailability:async()=>({supported:true,bluetoothState:'on'}),requestPermissions:async()=>({granted:true}),startScan:async()=>{},stopScan:async()=>{},connect:async()=>{},disconnect:async()=>{calls.jcDisconnect++;jcEmit({status:'disconnected'});},getConnectionState:async()=>({...jcState}),resumeConnection:async(id,name)=>{calls.jcResume.push(id);jcEmit({status:'connected',deviceId:id,deviceName:name,reconnecting:false});},readLatest:async()=>{calls.jcReads++;for(const callback of [...jcLs.onPacket])callback({kind:'heart-rate',deviceId:'${jcId}',deviceName:'JC QA coexistente',receivedAt:new Date().toISOString(),payload:[{date:'2026.12.01 12:00:00',singleHR:72}]});},addListener:(type,callback)=>{jcLs[type].add(callback);return{remove:()=>jcLs[type].delete(callback)};}};
function Content(){const store=useAppStore(),scaleSession=useContext(TranstekContext),jcSession=useContext(JcVitalContext);const[show,setShow]=useState(true);window.__scaleQA={snapshot:()=>({ready:store.ready,profileId:store.state.profile.id,ownerId:store.ownerProfile.id,epoch:store.sessionEpoch,state:store.state,scale:scaleSession?.controller,jc:jcSession?.controller,calls:JSON.parse(JSON.stringify(calls)),nativeState:{...nativeState},bindingExists:!!bindings[store.ownerProfile.id+':${scaleId}']}),show:()=>setShow(true),hide:()=>setShow(false),family:()=>store.selectProfile({id:'qa-scale-child',name:'Familiar QA',kind:'Niño'}),owner:()=>store.selectProfile(),reset:()=>store.resetDemo(),weight:(weightKg,measurementUtc,stable=true,overrides={})=>emit('onWeight',{ownerId:store.ownerProfile.id,deviceId:scale.id,deviceName:scale.name,userNumber:7,weightKg,measurementUtc,stable,receivedAt:new Date().toISOString(),...overrides}),waiting:()=>event({ownerId:store.ownerProfile.id,status:'waiting',deviceId:scale.id,deviceName:scale.name,userNumber:7}),connected:()=>event({ownerId:store.ownerProfile.id,status:'connected',deviceId:scale.id,deviceName:scale.name,userNumber:7}),appState:next=>{AppState.currentState=next;for(const callback of [...appListeners])callback(next);},failWrites:count=>window.__scaleDiskFailures=count,challenge:()=>activeRequest?{requestId:activeRequest.requestId,kind:activeRequest.kind}:null,rejectResponse:async response=>{try{await scaleSession.controller.respondToPairing(response);return false;}catch{return true;}},linkOther:()=>store.linkHealthDevicePersisted({id:other.id,name:other.name,provider:'transtek',kind:'scale',linkedAt:'2026-12-01T12:00:00.000Z',autoConnect:false},store.ownerProfile.id),lateCancelled:()=>lastCancelled?.resolve({id:scale.id,name:scale.name,userNumber:7})};return <View style={{flex:1}}>{show?<BodyParametersScreen onClose={()=>setShow(false)}/>:<Pressable testID='qa-show' onPress={()=>setShow(true)}><Text>Abrir Parámetros QA</Text></Pressable>}</View>;}
let permissionRequest,nextPermissionDeferred=false;
const defaultPermission=scaleNative.requestPermissions;
scaleNative.requestPermissions=async()=>{calls.permissions=(calls.permissions||0)+1;if(nextPermissionDeferred){nextPermissionDeferred=false;permissionRequest=deferred();return permissionRequest.promise;}return defaultPermission();};
window.__scalePermissionQA={defer:()=>nextPermissionDeferred=true,grant:()=>{permissionRequest?.resolve({granted:true});permissionRequest=undefined;},wrongSlot:()=>event({ownerId:owner,status:'connected',deviceId:scale.id,deviceName:scale.name,userNumber:3}),lateReady:()=>event({ownerId:owner,status:'connected',deviceId:scale.id,deviceName:scale.name,userNumber:7})};
function Fixture(){return <SafeAreaProvider><AppProvider><JcVitalProvider nativeModule={jcNative}><TranstekProvider nativeModule={scaleNative}><Content/></TranstekProvider></JcVitalProvider></AppProvider></SafeAreaProvider>;}
AppRegistry.registerComponent('ScaleUIQA',()=>Fixture);AppRegistry.runApplication('ScaleUIQA',{rootTag:document.getElementById('root')});`;

function initialState() {
  const state = createDemoState(new Date('2026-12-01T12:00:00-06:00'));
  state.linkedHealthDevices = [{ id: jcId, name: 'JC QA coexistente', provider: 'jc-vital-v8', kind: 'bracelet', linkedAt: '2026-12-01T12:00:00.000Z', autoConnect: true }];
  state.family = { ownerId: state.profile.id, profiles: { [state.profile.id]: captureProfile(state, 'Perfil principal') } };
  expect(validateAppState(state)).toBe(true);
  return state;
}

async function main() {
  await mkdir(output, { recursive: true });
  try { await writeFile(fixturePath, fixture, { flag: 'wx' }); } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    const previous = await readFile(fixturePath, 'utf8');
    if (previous !== fixture) { if (!process.argv.includes('--prepare-only') || !previous.startsWith('// @ts-nocheck -- synthetic transport;')) throw error; await writeFile(fixturePath, fixture); }
  }
  if (process.argv.includes('--prepare-only')) { console.log('Prepared temporary Transtek UI fixture for Metro indexing.'); return; }
  const server = createServer(async (request, response) => {
    if (request.url?.startsWith('/assets/')) { try { const asset = await fetch(metro + request.url); response.setHeader('Content-Type', asset.headers.get('content-type') || 'application/octet-stream'); response.end(Buffer.from(await asset.arrayBuffer())); } catch { response.statusCode = 502; response.end(); } return; }
    response.setHeader('Content-Type', 'text/html;charset=utf-8'); response.end('<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{margin:0;width:100%;height:100%;overflow:hidden}#root{display:flex;flex-direction:column}</style><div id="root"></div><script src="' + metro + '/tmp/transtek-ui-fixture.tmp.bundle?platform=web&dev=true&hot=false&lazy=false"></script></html>');
  });
  let browser: Browser | undefined, page: Page | undefined;
  let preserveFixture = true, completed = false;
  const checks: string[] = [], errors: string[] = [], forbidden: string[] = [];
  try {
    const bundle = await fetch(metro + '/tmp/transtek-ui-fixture.tmp.bundle?platform=web&dev=true&hot=false&lazy=false');
    const bundleText = await bundle.text();
    if (!bundle.ok || !bundleText.includes('ScaleUIQA') || !bundleText.includes('__scalePermissionQA')) throw new Error('Fixture bundle unavailable: ' + bundle.status + ' ' + bundle.headers.get('content-type') + ' ' + bundleText.slice(0, 240));
    preserveFixture = false;
    await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(8110, '127.0.0.1', resolve); });
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const context = await browser.newContext({ viewport: { width: 393, height: 852 }, timezoneId: 'America/Mexico_City', reducedMotion: 'reduce' });
    await context.route('**/*', async route => { const request = route.request(), url = new URL(request.url()); if (![metro, origin].includes(url.origin) || request.method() !== 'GET') { forbidden.push(request.method() + ' ' + url.origin + url.pathname); await route.abort(); } else await route.continue(); });
    await context.addInitScript(({ key, state }) => {
      if (!sessionStorage.getItem('qa-scale-seeded')) { localStorage.setItem(key, JSON.stringify(state)); sessionStorage.setItem('qa-scale-seeded', '1'); }
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function(storageKey, value) { if (this === localStorage && storageKey === key && (window as any).__scaleDiskFailures > 0) { (window as any).__scaleDiskFailures--; throw new Error('Fallo sintético de almacenamiento Transtek'); } write.call(this, storageKey, value); };
    }, { key: STORAGE_KEY, state: initialState() });
    page = await context.newPage(); page.on('pageerror', error => errors.push(error.message)); page.on('dialog', dialog => void dialog.accept());
    await page.clock.install({ time: new Date('2026-12-01T20:00:00.000Z') });
    const snapshot = () => page!.evaluate(() => (window as any).__scaleQA?.snapshot());
    const call = (method: string, args: unknown[] = []) => page!.evaluate(({ method, args }) => (window as any).__scaleQA[method](...args), { method, args });
    const click = (id: string) => page!.getByTestId(id).click();
    const openScale = async () => { await click('linked-devices-open'); await click('linked-devices-add-transtek'); };
    const closeScale = async () => { await click('transtek-close'); await click('linked-devices-close'); };
    await page.goto(origin); await expect.poll(async () => (await snapshot())?.ready).toBe(true);
    await expect.poll(async () => (await snapshot()).jc.status).toBe('connected'); await page.clock.runFor(3100);
    const jcBefore = (await snapshot()).calls.jcDisconnect;
    await openScale(); await click('transtek-scan'); await expect(page.getByTestId('transtek-devices').getByRole('button')).toHaveCount(2);
    await click('transtek-pair-' + scaleId); await expect(page.getByTestId('transtek-pairing-user-3')).toBeDisabled(); await expect(page.getByTestId('transtek-pairing-user-7')).toBeEnabled();
    const userRequest = await call('challenge'); expect(await call('rejectResponse', [{ requestId: userRequest.requestId, kind: 'user', userNumber: 3 }])).toBe(true); expect((await snapshot()).calls.respond).toEqual([]);
    await click('transtek-pairing-user-7'); expect(await call('rejectResponse', [{ requestId: userRequest.requestId, kind: 'user', userNumber: 7 }])).toBe(true);
    await click('transtek-pairing-confirm'); await page.getByTestId('transtek-pairing-code').fill('QA7code'); await call('failWrites', [1]); await click('transtek-pairing-submit-code');
    await expect(page.getByTestId('transtek-link-retry')).toBeVisible(); expect((await snapshot()).bindingExists).toBe(true); expect((await snapshot()).state.linkedHealthDevices).toHaveLength(1);
    await click('transtek-link-retry'); await expect.poll(async () => (await snapshot()).state.linkedHealthDevices.length).toBe(2);
    const afterPair = await snapshot(); expect(afterPair.scale.userNumber).toBe(7); expect(afterPair.calls.respond.map((item: any) => item.kind)).toEqual(['user', 'confirm', 'code']); expect(afterPair.calls.respond[2].hasCode).toBe(true); expect(afterPair.calls.jcDisconnect).toBe(jcBefore); expect(afterPair.state.linkedHealthDevices.every((item: any) => item.autoConnect)).toBe(true);
    expect(afterPair.state.linkedHealthDevices.every((item: any) => Object.keys(item).every(key => ['id', 'name', 'provider', 'kind', 'linkedAt', 'autoConnect'].includes(key)))).toBe(true);
    checks.push('real provider and popup scan two owned devices, reject bound and stale pairing responses, use SDK slot7 through confirm/code, retry failed metadata save, and retain concurrent JC auto intent without exposing credential fields');
    await call('weight', [68.35, 0]); await expect(page.getByTestId('transtek-weight')).toContainText('68.35'); await expect(page.getByTestId('transtek-weight-time')).toContainText('no disponible'); expect((await snapshot()).scale.history).toHaveLength(0);
    await call('weight', [68.4, 0, false]); await expect(page.getByTestId('transtek-weight-preview')).toContainText('68.4'); expect((await snapshot()).scale.history).toHaveLength(0); expect((await snapshot()).scale.reading.weightKg).toBe(68.35);
    const firstTime = Date.parse('2026-12-01T18:00:00Z') / 1000, secondTime = firstTime + 300;
    await call('weight', [68.45, firstTime]); await expect(page.getByTestId('transtek-weight')).toContainText('68.45'); await expect(page.getByTestId('transtek-weight-preview')).toHaveCount(0);
    for (const overrides of [{ ownerId: 'another-owner' }, { deviceId: otherId }, { userNumber: 3 }]) await call('weight', [99.99, firstTime + 60, true, overrides]);
    expect((await snapshot()).scale.history).toHaveLength(1); expect((await snapshot()).scale.reading.weightKg).toBe(68.45);
    await page.evaluate(() => (window as any).__scalePermissionQA.wrongSlot()); expect((await snapshot()).scale.userNumber).toBe(7);
    await call('weight', [68.45, secondTime]); await call('weight', [68.45, secondTime]); expect((await snapshot()).scale.history).toHaveLength(2);
    checks.push('transient weight stays preview-only, unknown SDK UTC stays undated, stable .05kg precision is retained, and foreign owner/device/slot events plus duplicate samples cannot create records');
    await call('waiting'); await expect(page.getByTestId('transtek-status')).toContainText('En espera'); await closeScale();
    await expect(page.getByTestId('body-row-weight')).toContainText('68.45'); await click('body-row-weight'); await expect(page.getByTestId('weight-latest-value')).toContainText('68.45'); await expect(page.locator('[data-testid^="weight-history-row-transtek-"]')).toHaveCount(2);
    await page.screenshot({ path: output + '/weight-history-393.png' });
    await click('weight-source-button'); await click('weight-source-choice-saved-Manual'); expect((await snapshot()).state.parameterSources.weight.provider).toBe('saved'); await expect(page.getByTestId('weight-source-button')).toContainText('Manual');
    await call('weight', [68.55, secondTime + 300]); await expect(page.getByTestId('weight-source-button')).toContainText('Manual'); expect(await page.getByTestId('weight-latest-value').textContent()).not.toContain('68.55');
    await click('weight-source-button'); await click('weight-source-choice-transtek-' + scaleId); await expect(page.getByTestId('weight-latest-value')).toContainText('68.55'); await page.getByRole('button', { name: 'Volver', exact: true }).click();
    await call('linkOther'); await click('body-row-weight'); await click('weight-source-button'); await click('weight-source-choice-transtek-' + otherId); await expect(page.getByTestId('weight-latest-value')).toContainText('Sin lectura');
    await click('weight-source-button'); await click('weight-source-choice-transtek-' + scaleId); await expect(page.getByTestId('weight-latest-value')).toContainText('68.55'); await page.getByRole('button', { name: 'Volver', exact: true }).click();
    checks.push('waiting scale remains linked and readable; shared Peso layout shows distinct dated .05kg rows, preserves explicit Manual, and never substitutes another device for an unavailable selected scale');
    const beforeFamily = await snapshot(); await call('family'); await expect.poll(async () => (await snapshot()).profileId).toBe('qa-scale-child'); expect(await page.getByTestId('body-row-weight').textContent()).not.toContain('68.55');
    await click('linked-devices-open'); await click('linked-devices-add-transtek'); await expect(page.getByTestId('transtek-unavailable')).toContainText('titular'); await expect(page.getByTestId('transtek-scan')).toHaveCount(0); await closeScale();
    expect((await snapshot()).calls.disconnect).toBe(beforeFamily.calls.disconnect); expect((await snapshot()).calls.jcDisconnect).toBe(jcBefore); await call('owner'); await expect.poll(async () => (await snapshot()).profileId).toBe(beforeFamily.ownerId); await expect(page.getByTestId('body-row-weight')).toContainText('68.55');
    checks.push('family Parameters cannot access owner readings or pairing while both owner native sessions stay intact; returning restores the same source');
    for (const viewport of [{ width: 320, height: 640 }, { width: 320, height: 400 }]) { await page.setViewportSize(viewport); await openScale(); await expect(page.getByTestId('transtek-weight')).toContainText('68.55'); await page.getByTestId('transtek-disconnect').scrollIntoViewIfNeeded(); const box = await page.getByTestId('transtek-disconnect').boundingBox(); expect(box!.height).toBeGreaterThanOrEqual(44); await page.screenshot({ path: output + '/waiting-' + viewport.width + 'x' + viewport.height + '.png' }); await closeScale(); }
    await page.setViewportSize({ width: 393, height: 852 });
    await page.reload(); await expect.poll(async () => (await snapshot())?.ready).toBe(true); await expect.poll(async () => (await snapshot()).scale.status).toBe('waiting'); expect((await snapshot()).scale.userNumber).toBe(7); expect((await snapshot()).scale.history).toEqual([]); expect((await snapshot()).state.parameterSources.weight.deviceId).toBe(scaleId); expect((await snapshot()).calls.resume).toEqual([scaleId]); await page.clock.runFor(3100);
    checks.push('two compact viewport popups remain scrollable with complete44px controls; schema1 reload resumes exact stored scale/user slot from native-side fake binding without persisting weight samples');
    const beforeUnlink = await snapshot(); await click('linked-devices-open'); await call('failWrites', [1]); await click('linked-devices-unlink-' + scaleId); await expect(page.getByTestId('linked-devices-error')).toBeVisible(); expect((await snapshot()).calls.forget).toEqual([]); expect((await snapshot()).state.linkedHealthDevices.some((item: any) => item.id === scaleId)).toBe(true); expect((await snapshot()).bindingExists).toBe(true);
    await click('linked-devices-unlink-' + scaleId); await expect.poll(async () => (await snapshot()).calls.forget).toEqual([scaleId]); expect((await snapshot()).bindingExists).toBe(false); expect((await snapshot()).state.parameterSources.weight.deviceId).toBe(scaleId); expect((await snapshot()).calls.jcDisconnect).toBe(beforeUnlink.calls.jcDisconnect); await click('linked-devices-close'); await click('body-row-weight'); await expect(page.getByTestId('weight-latest-value')).toContainText('Sin lectura'); await page.getByRole('button', { name: 'Volver', exact: true }).click();
    checks.push('metadata failure rolls unlink back without deleting native binding; successful unlink removes private binding afterward, preserves exact unavailable source, and does not disconnect JC');
    await openScale(); await click('transtek-scan'); await click('transtek-pair-' + scaleId); await expect(page.getByTestId('transtek-pairing-challenge')).toBeVisible(); const cancelledJc = (await snapshot()).calls.jcDisconnect; await closeScale(); await call('lateCancelled'); await page.evaluate(() => (window as any).__scalePermissionQA.lateReady()); expect((await snapshot()).state.linkedHealthDevices.some((item: any) => item.id === scaleId)).toBe(false); expect((await snapshot()).calls.jcDisconnect).toBe(cancelledJc);
    await openScale(); await page.evaluate(() => (window as any).__scalePermissionQA.defer()); const beforePermission = await snapshot(); await click('transtek-scan'); await expect.poll(async () => (await snapshot()).calls.permissions).toBe((beforePermission.calls.permissions ?? 0) + 1); await closeScale(); await page.evaluate(() => (window as any).__scalePermissionQA.grant()); await page.clock.runFor(1); expect((await snapshot()).calls.scan).toBe(beforePermission.calls.scan); expect((await snapshot()).scale.status).not.toBe('scanning'); expect((await snapshot()).calls.jcDisconnect).toBe(cancelledJc);
    checks.push('scan permission preparation can be closed before grant; late permission and ready callbacks cannot start a ghost search, recreate an unlinked scale or alter JC');
    const resetBefore = await snapshot(); await call('reset'); await expect.poll(async () => (await snapshot()).epoch).toBe(resetBefore.epoch + 1); await call('weight', [80.05, firstTime + 1200]); expect((await snapshot()).scale.history).toEqual([]); expect((await snapshot()).state.linkedHealthDevices ?? []).toEqual([]);
    checks.push('closing an unfinished pairing cancels only scale connection and ignores late completion; same-owner reset clears session and rejects old scale packets');
    expect(errors).toEqual([]); expect(forbidden).toEqual([]);
    await writeFile(output + '/result.json', JSON.stringify({ result: 'PASS', checkedAt: new Date().toISOString(), checks, errors, forbidden, scope: 'Actual AppProvider/JcVitalProvider/TranstekProvider/useTranstek/Body/popups with controlled native transport. Synthetic data only; no SDK, BLE, phone or remote service executed.' }, null, 2));
    completed = true;
    console.log('PASS Transtek UI integration: ' + checks.length + ' groups.');
  } catch (error) {
    await writeFile(output + '/failure.txt', String(error));
    await writeFile(output + '/failure-errors.json', JSON.stringify({ errors, forbidden }, null, 2));
    if (page) { await writeFile(output + '/failure-state.json', JSON.stringify(await page.evaluate(() => (window as any).__scaleQA?.snapshot()).catch(() => null) ?? null, null, 2)); await page.screenshot({ path: output + '/failure.png' }).catch(() => {}); }
    throw error;
  } finally { await browser?.close(); server.closeAllConnections(); if (server.listening) await new Promise<void>(resolve => server.close(() => resolve())); if (!preserveFixture && completed) await unlink(fixturePath).catch(() => {}); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
