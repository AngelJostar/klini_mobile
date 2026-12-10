import { chromium, expect, type Browser, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { captureProfile } from '../src/domain/family';
import { STORAGE_KEY, validateAppState } from '../src/domain/reducer';
import type { AppState } from '../src/domain/types';

const metro = 'http://127.0.0.1:8102', origin = 'http://127.0.0.1:8108';
const output = 'test-results/jcvital-auto-link-v16', fixturePath = 'tmp/jcvital-auto-link-fixture.tmp.tsx';
const deviceId = '22334455-6677-8899-AABB-CCDDEEFF0011';
const fixture = `import React from 'react';
import {AppRegistry,AppState,Platform,View} from 'react-native';
import Constants from 'expo-constants';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {AppProvider,useAppStore} from '../src/state/store';
import BodyParametersScreen from '../src/screens/BodyParametersScreen';
Object.defineProperty(Platform,'OS',{value:'ios',configurable:true});
Object.defineProperty(Constants,'executionEnvironment',{value:'bare',configurable:true});
Object.defineProperty(AppState,'currentState',{value:'active',configurable:true});
const listeners={onDevice:new Set(),onState:new Set(),onPacket:new Set()};
const calls={availability:0,permissions:0,scan:0,stopScan:0,connect:0,disconnect:0,read:0};
const device={id:'${deviceId}',name:'JCV8B auto QA sintético',rssi:null};
let connection,read,selected,scanning=false;
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no});return{promise,resolve,reject};};
const emit=(name,value)=>{for(const callback of [...listeners[name]])callback(value);};
const transport={
getAvailability:async()=>{calls.availability++;return{supported:true,bluetoothState:'on'};},
requestPermissions:async()=>{calls.permissions++;return{granted:true};},
startScan:async()=>{calls.scan++;scanning=true;emit('onState',{status:'scanning'});emit('onDevice',device);},
stopScan:async()=>{calls.stopScan++;if(scanning){scanning=false;emit('onState',{status:'idle'});}},
connect:id=>{calls.connect++;selected=id;connection=deferred();emit('onState',{status:'connecting',deviceId:id});return connection.promise;},
disconnect:async()=>{calls.disconnect++;selected=undefined;scanning=false;connection?.reject(new Error('cancelled'));connection=undefined;read?.reject(new Error('cancelled'));read=undefined;emit('onState',{status:'disconnected'});},
readLatest:()=>{calls.read++;if(read)return Promise.reject(new Error('BUSY'));read=deferred();return read.promise;},
addListener:(name,callback)=>{listeners[name].add(callback);return{remove:()=>listeners[name].delete(callback)};}
};
globalThis.ExpoDomWebView={};globalThis.expo??={};globalThis.expo.modules??={};globalThis.expo.modules.KliniJCVital=transport;
function Probe(){const{state,ready}=useAppStore();window.__autoLinkQA={
snapshot:()=>({ready,profile:state.profile.id,devices:state.linkedHealthDevices??[],records:state.records,calls:{...calls}}),
settleConnectOnly:()=>{connection?.resolve();connection=undefined;},
readyOnly:()=>emit('onState',{status:'connected',deviceId:device.id,deviceName:device.name}),
finishRead:()=>{for(const[kind,payload]of[
['battery',{batteryLevel:86}],
['steps',[{date:'2026.12.01',step:1361}]],
['sleep',[{startTime_SleepData:'2026.12.01 13:23:00',sleepUnitLength:1,arraySleepQuality:[2]}]],
['oxygen',[{date:'2026.12.01 16:01:00',Blood_oxygen:98}]],
['temperature',[{date:'2026.12.01 16:09:00',temperature:27}]]
])emit('onPacket',{kind,payload,deviceId:device.id,deviceName:device.name,receivedAt:'2026-12-01T22:10:00.000Z'});read?.resolve();read=undefined;}
};return <View style={{flex:1}}><BodyParametersScreen onClose={()=>{}}/></View>;}
function Fixture(){return <SafeAreaProvider><AppProvider><Probe/></AppProvider></SafeAreaProvider>;}
AppRegistry.registerComponent('JcAutoLinkQA',()=>Fixture);AppRegistry.runApplication('JcAutoLinkQA',{rootTag:document.getElementById('root')});`;

function initialState(): AppState {
  const state = createDemoState(new Date('2026-12-01T12:00:00-06:00'));
  state.profile = { ...state.profile, id: 'qa-auto-link-owner', name: 'Titular ficticio QA automático' };
  state.appointments = []; state.policies = []; state.claims = []; state.medications = []; state.messages = []; state.favorites = []; state.records = [];
  state.medicationCare = { treatments: [], takes: [], alerts: [] }; state.medicationReminderDemoVersion = 1;
  state.aiSubscription = undefined; state.subscriptionPlan = undefined; state.pharmacy = undefined;
  state.settings.appleHealth = { ownerId: state.profile.id, enabled: false, selected: [], requested: [] };
  state.linkedHealthDevices = [];
  state.family = { ownerId: state.profile.id, profiles: { [state.profile.id]: captureProfile(state, 'Perfil principal') } };
  expect(validateAppState(state)).toBe(true);
  return state;
}
async function main() {
  await mkdir(output, { recursive: true }); await writeFile(fixturePath, fixture, { flag: 'wx' });
  const server = createServer(async (request, response) => {
    try {
      if (request.url?.startsWith('/assets/')) { const asset = await fetch(metro + request.url); response.setHeader('Content-Type', asset.headers.get('content-type') || 'application/octet-stream'); response.end(Buffer.from(await asset.arrayBuffer())); return; }
      response.setHeader('Content-Type', 'text/html;charset=utf-8');
      response.end('<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{margin:0;width:100%;height:100%;overflow:hidden}#root{display:flex;flex-direction:column}</style><div id="root"></div><script src="' + metro + '/tmp/jcvital-auto-link-fixture.tmp.bundle?platform=web&dev=true&hot=false&lazy=false"></script></html>');
    } catch { response.statusCode = 502; response.end(); }
  });
  let browser: Browser | undefined, page: Page | undefined;
  const errors: string[] = [], forbidden: string[] = [], checks: string[] = [];
  try {
    await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(8108, '127.0.0.1', resolve); });
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const context = await browser.newContext({ viewport: { width: 393, height: 852 }, timezoneId: 'America/Mexico_City', reducedMotion: 'reduce' });
    await context.route('**/*', async route => { const request = route.request(), url = new URL(request.url()); if (![metro, origin].includes(url.origin) || request.method() !== 'GET') { forbidden.push(request.method() + ' ' + url.origin + url.pathname); await route.abort(); } else await route.continue(); });
    await context.addInitScript(({ state, key }) => {
      if (!sessionStorage.getItem('qa-auto-link-seeded')) { localStorage.setItem(key, JSON.stringify(state)); sessionStorage.setItem('qa-auto-link-seeded', '1'); }
      (window as any).__qaAutoStorage = { attempts: 0, failed: 0 };
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function(storageKey, value) {
        if (this === localStorage && storageKey === key) {
          (window as any).__qaAutoStorage.attempts++;
          if ((window as any).__qaFailAutoLinkWrites) { (window as any).__qaFailAutoLinkWrites--; (window as any).__qaAutoStorage.failed++; throw new Error('Fallo sintético de vínculo automático QA'); }
        }
        original.call(this, storageKey, value);
      };
    }, { state: initialState(), key: STORAGE_KEY });
    page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
    const snapshot = () => page!.evaluate(() => (window as any).__autoLinkQA.snapshot());
    const invoke = (method: string) => page!.evaluate(method => (window as any).__autoLinkQA[method](), method);
    const stored = () => page!.evaluate(key => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);
    await page.goto(origin); await expect(page.getByTestId('linked-devices-count')).toHaveText('0', { timeout: 90000 });
    await expect.poll(async () => (await snapshot()).ready).toBe(true);
    await page.getByTestId('linked-devices-open').click(); await page.getByTestId('linked-devices-add-jcvital').click();
    await expect(page.getByTestId('jc-vital-scan')).toBeVisible(); await expect(page.getByTestId('jc-vital-unavailable')).toHaveCount(0);
    await page.getByTestId('jc-vital-scan').click(); await expect(page.getByTestId('jc-vital-device-' + deviceId)).toBeVisible();
    await page.getByTestId('jc-vital-device-' + deviceId).click(); await expect.poll(async () => (await snapshot()).calls.connect).toBe(1);
    await invoke('settleConnectOnly'); expect((await snapshot()).calls.read).toBe(0); expect((await stored()).linkedHealthDevices ?? []).toEqual([]);
    await expect(page.getByTestId('jc-vital-status')).toHaveText('Vinculando brazalete…');
    checks.push('promise-before-ready does not query or persist before native confirmation');

    await page.evaluate(() => { (window as any).__qaFailAutoLinkWrites = 1; });
    await invoke('readyOnly'); await expect(page.getByTestId('jc-vital-status')).toHaveText('Conectado');
    await expect.poll(async () => (await snapshot()).calls.read).toBe(1);
    await expect(page.getByTestId('jc-vital-link-error')).toBeVisible();
    expect((await stored()).linkedHealthDevices ?? []).toEqual([]);
    expect((await snapshot()).devices).toEqual([]);
    for (const kind of ['steps', 'sleep', 'oxygen', 'temperature']) await expect(page.getByTestId('jc-vital-parameter-value-' + kind)).toHaveText('Sin lectura');
    await expect(page.getByTestId('jc-vital-save-link')).toHaveCount(0); await expect(page.getByTestId('jc-vital-read')).toHaveCount(0);
    checks.push('confirmed late-ready auto-queries once; failed auto-link rolls back without action buttons');

    await invoke('finishRead'); await expect(page.getByTestId('jc-vital-parameter-value-steps')).toHaveText('1,361 pasos');
    await expect(page.getByTestId('jc-vital-parameter-value-sleep')).toHaveText('1 min');
    await expect(page.getByTestId('jc-vital-parameter-value-oxygen')).toHaveText('98 %');
    await expect(page.getByTestId('jc-vital-parameter-value-temperature')).toHaveText('27 °C');
    await expect(page.getByTestId('jc-vital-updating')).toHaveCount(0, { timeout: 10000 });
    const afterFirstRead = (await snapshot()).calls.read;
    const storageAttempts = await page.evaluate(() => (window as any).__qaAutoStorage.attempts);
    expect(afterFirstRead).toBe(1);
    await page.screenshot({ path: output + '/automatic-read-with-link-error.png' });
    checks.push('all four automatic readings appear while persistence error stays visible; cooldown does not loop');

    await page.getByTestId('jc-vital-close').click(); await expect(page.getByTestId('linked-devices-popup')).toBeVisible();
    await page.getByTestId('linked-devices-add-jcvital').click(); await expect(page.getByTestId('jc-vital-status')).toHaveText('Conectado');
    await expect.poll(async () => (await snapshot()).calls.read).toBe(2);
    await expect.poll(async () => (await stored()).linkedHealthDevices?.length).toBe(1);
    await expect(page.getByTestId('jc-vital-link-error')).toHaveCount(0);
    await expect(page.getByTestId('jc-vital-parameter-value-steps')).toHaveText('1,361 pasos');
    expect((await snapshot()).calls.connect).toBe(1);
    const linked = (await stored()).linkedHealthDevices[0];
    expect(linked.id).toBe(deviceId); expect(linked.name).toBe('JCV8B auto QA sintético'); expect(linked.provider).toBe('jc-vital-v8');
    expect(Object.keys(linked).sort()).toEqual(['id', 'kind', 'linkedAt', 'name', 'provider']);
    expect((await stored()).records).toEqual([]);
    checks.push('reopening retries failed auto-link and refreshes without reconnecting or clearing readings');
    await invoke('finishRead'); await expect(page.getByTestId('jc-vital-updating')).toHaveCount(0, { timeout: 10000 });
    expect((await snapshot()).calls.read).toBe(2);
    expect(await page.evaluate(() => (window as any).__qaAutoStorage.attempts)).toBe(storageAttempts + 1);
    await page.screenshot({ path: output + '/automatic-read-and-link-saved.png' });
    checks.push('successful retry stores only association metadata with no repeated reads or writes');

    await page.reload(); await expect(page.getByTestId('linked-devices-count')).toHaveText('1', { timeout: 90000 });
    await page.getByTestId('linked-devices-open').click(); await expect(page.getByTestId('linked-devices-status-' + deviceId)).toHaveText('Sin conexión · Vinculado');
    expect((await snapshot()).calls.connect).toBe(0); expect((await snapshot()).calls.read).toBe(0);
    expect((await stored()).records).toEqual([]);
    checks.push('reload retains the association offline without reconnecting or persisting readings');
    expect(errors).toEqual([]); expect(forbidden).toEqual([]);
    await writeFile(output + '/result.json', JSON.stringify({ result: 'PASS', checkedAt: new Date().toISOString(), checks, errors, forbidden, scope: 'Real BodyParametersScreen/AppProvider/store and production useJcVital with a synthetic Expo module registered in the isolated web fixture; no real SDK, BLE, HealthKit or phone contacted.' }, null, 2));
    console.log('PASS real Body/store automatic JC Vital: ' + checks.length + ' scenarios.');
  } catch (error) { await writeFile(output + '/failure.txt', String(error)); await page?.screenshot({ path: output + '/failure.png' }).catch(() => {}); throw error; }
  finally { await browser?.close(); server.closeAllConnections(); if (server.listening) await new Promise<void>(resolve => server.close(() => resolve())); await unlink(fixturePath).catch(() => {}); }
}
void main();
