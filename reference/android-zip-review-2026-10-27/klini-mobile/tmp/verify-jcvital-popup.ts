import { chromium, expect, type Browser, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { captureProfile } from '../src/domain/family';
import { STORAGE_KEY } from '../src/domain/reducer';

const metro = 'http://127.0.0.1:8102', origin = 'http://127.0.0.1:8109';
const output = 'test-results/jcvital-simple-popup-v16';
const fixturePath = 'tmp/jcvital-simple-popup-fixture.tmp.tsx';
const viewports = [{ width: 393, height: 852 }, { width: 320, height: 640 }, { width: 320, height: 400 }];
const rowIds = ['body-row-heart-rate', 'apple-health-row-HKQuantityTypeIdentifierStepCount', 'apple-health-row-HKCategoryTypeIdentifierSleepAnalysis', 'body-row-weight', 'body-row-blood-pressure', 'body-row-glucose', 'body-row-oxygen', 'body-row-temperature'];
const fixture = `// @ts-nocheck -- controlled synthetic UI fixture; production source is checked separately.
import React,{useState} from 'react';
import {AppRegistry,Dimensions,Pressable,Text,View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import JcVitalPopup from '../src/components/JcVitalPopup';
import BodyParametersScreen from '../src/screens/BodyParametersScreen';
import {AppProvider} from '../src/state/store';
const params=new URLSearchParams(location.search);
if(params.has('large')){const getDimensions=Dimensions.get.bind(Dimensions);Dimensions.get=dimension=>({...getDimensions(dimension),fontScale:1.5});}
const names=['JC Vital V8 QA con nombre deliberadamente largo del dispositivo para comprobar truncamiento seguro','JC Vital V8 QA 2','JC Vital V8 QA 3','JC Vital V8 QA 4','JC Vital V8 QA 5','JC Vital V8 QA 6','JC Vital V8 QA 7','JC Vital V8 QA 8'];
const devices=names.map((name,i)=>({id:'QA'+(i+1),name,rssi:-40-i}));
const empty={availability:{supported:true,bluetoothState:'on'},status:'idle',devices:[],device:null,readings:{},busy:false,error:'',scanFinished:false};
function samples(device){return Object.fromEntries([['heart-rate',72,'lpm'],['steps',10423,'pasos'],['sleep',1,'min'],['oxygen',98,'%'],['temperature',36.5,'°C']].map(([kind,value,unit])=>[kind,{kind,value,unit,date:'2026-12-01',time:'13:23',stage:kind==='sleep'?'Sueño ligero':undefined,deviceId:device.id,deviceName:device.name,receivedAt:'2026-12-01T19:23:00Z'}]));}
function Fixture(){
 const [open,setOpen]=useState(false),[session,setSession]=useState(empty);
 if(params.has('real'))return <SafeAreaProvider><AppProvider><BodyParametersScreen onClose={()=>{}}/></AppProvider></SafeAreaProvider>;
 const controller={...session,
  scan:async()=>{setSession({...empty,status:'scanning'});setTimeout(()=>setSession(s=>({...s,devices})),100);},
  stopScan:async()=>setSession(s=>({...s,status:'idle',busy:false})),
  connect:async(id)=>{setSession(s=>({...s,status:'connecting',busy:true}));setTimeout(()=>{setSession(s=>({...s,status:'connected',device:devices.find(d=>d.id===id),battery:87,busy:true}));setTimeout(()=>setSession(s=>({...s,busy:false,readings:samples(s.device)})),1000);},350);},
  refresh:async()=>{throw new Error('The popup must never require or invoke a manual read button.');},
  disconnect:async()=>setSession({...empty,status:'disconnected'})};
 window.__jcVitalQA={empty:()=>setSession({...empty,scanFinished:true}),error:()=>setSession({...empty,status:'error',error:'No se pudo completar la conexión. Comprueba Bluetooth y vuelve a intentarlo.'}),mode:(mode)=>{const device=devices[0],all=samples(device);setSession({...empty,status:'connected',device,busy:mode==='loading',battery:mode==='partial'?0:mode==='empty'?undefined:86,readings:mode==='all'?all:mode==='partial'?{steps:{...all.steps,value:0},sleep:all.sleep}:mode==='large-value'?{...all,steps:{...all.steps,value:12000000}}:{},error:mode==='read-error'?'No se pudo consultar un registro.':undefined,linkError:mode==='save-error'?'No se pudo guardar el dispositivo.':undefined,savingLink:mode==='saving'});}};
 return <SafeAreaProvider><View style={{flex:1,backgroundColor:'#EDF4F6',padding:20}}><Text>QA sintética de interfaz. Sin Bluetooth.</Text><Pressable testID='fixture-open' accessibilityRole='button' onPress={()=>setOpen(true)} style={{minHeight:44,justifyContent:'center'}}><Text>Vincular brazalete QA</Text></Pressable><Text testID='fixture-status'>{session.status}</Text></View>{open&&<JcVitalPopup controller={controller} savingLink={session.savingLink} linkError={session.linkError} onClose={()=>setOpen(false)}/>}</SafeAreaProvider>;
}
AppRegistry.registerComponent('JcVitalPopupQA',()=>Fixture);
AppRegistry.runApplication('JcVitalPopupQA',{rootTag:document.getElementById('root')});`;

function fixtureState() {
  const state = createDemoState(new Date('2026-11-30T12:00:00-06:00'));
  state.records = [];
  state.medicationReminderDemoVersion = 1;
  state.settings.appleHealth = { ownerId: state.profile.id, enabled: false, selected: [], requested: [] };
  state.family = { ownerId: state.profile.id, profiles: { [state.profile.id]: captureProfile(state, 'Perfil principal') } };
  return state;
}
async function context(browser: Browser, viewport: { width: number; height: number }, real = false, large = false) {
  const ctx = await browser.newContext({ viewport, timezoneId: 'America/Mexico_City', reducedMotion: 'reduce' });
  const errors: string[] = [], forbidden: string[] = [];
  await ctx.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (![metro, origin].includes(url.origin) || request.method() !== 'GET') { forbidden.push(request.method() + ' ' + url.origin + url.pathname); await route.abort(); }
    else await route.continue();
  });
  await ctx.addInitScript(({ state, key }) => localStorage.setItem(key, JSON.stringify(state)), { state: fixtureState(), key: STORAGE_KEY });
  const page = await ctx.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin + (real ? '?real' : '?synthetic') + (large ? '&large' : ''));
  await expect(page.getByTestId(real ? 'body-parameters-screen' : 'fixture-open')).toBeVisible({ timeout: 90000 });
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page, errors, forbidden };
}
async function geometry(page: Page, name: string) {
  const info = await page.evaluate(() => {
    const node = document.querySelector<HTMLElement>('[data-testid="jc-vital-popup"]')!;
    const box = node.getBoundingClientRect();
    return { card: { x: box.x, y: box.y, width: box.width, height: box.height, right: box.right, bottom: box.bottom }, viewport: { width: innerWidth, height: innerHeight }, scrollWidth: node.scrollWidth, clientWidth: node.clientWidth, documentWidth: document.documentElement.scrollWidth,
      targets: Array.from(node.querySelectorAll<HTMLElement>('[role="button"]')).map(item => { const box = item.getBoundingClientRect(); return { id: item.dataset.testid, width: box.width, height: box.height }; }),
      scrollAreas: Array.from(node.querySelectorAll<HTMLElement>('*')).filter(item => getComputedStyle(item).overflowY === 'auto').map(item => ({ clientHeight: item.clientHeight, scrollHeight: item.scrollHeight })) };
  });
  expect(info.card.x).toBeGreaterThanOrEqual(15);
  expect(info.card.right).toBeLessThanOrEqual(info.viewport.width - 15);
  expect(info.card.y).toBeGreaterThanOrEqual(15);
  expect(info.card.bottom).toBeLessThanOrEqual(info.viewport.height - 15);
  expect(info.scrollWidth).toBeLessThanOrEqual(info.clientWidth + 1);
  expect(info.documentWidth).toBeLessThanOrEqual(info.viewport.width);
  for (const target of info.targets) { expect(target.height, target.id).toBeGreaterThanOrEqual(44); expect(target.width, target.id).toBeGreaterThanOrEqual(44); }
  await page.screenshot({ path: output + '/' + name + '-' + info.viewport.width + 'x' + info.viewport.height + '.png' });
  return info;
}
async function parameterGeometry(page: Page) {
  const rows = await page.evaluate(() => ['steps', 'sleep', 'oxygen', 'temperature'].map(kind => {
    const row = document.querySelector<HTMLElement>(`[data-testid="jc-vital-parameter-${kind}"]`)!;
    const value = document.querySelector<HTMLElement>(`[data-testid="jc-vital-parameter-value-${kind}"]`)!;
    const box = row.getBoundingClientRect(), reading = value.getBoundingClientRect();
    return { kind, height: box.height, rowRight: box.right, valueRight: reading.right, valueTextAlign: getComputedStyle(value).textAlign, accessibilityLabel: row.getAttribute('aria-label') };
  }));
  expect(rows).toHaveLength(4);
  for (const row of rows) {
    expect(row.height).toBeGreaterThanOrEqual(68);
    expect(Math.abs(row.height - rows[0].height)).toBeLessThanOrEqual(.5);
    expect(Math.abs(row.valueRight - row.rowRight)).toBeLessThanOrEqual(.5);
    expect(row.valueTextAlign).toBe('right');
    expect(row.accessibilityLabel).toBeTruthy();
  }
  return rows;
}
async function focusTrap(page: Page) {
  await page.getByTestId('jc-vital-close').focus();
  await page.keyboard.press('Shift+Tab');
  expect(await page.evaluate(() => document.querySelector('[data-testid="jc-vital-popup"]')!.contains(document.activeElement))).toBe(true);
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.querySelector('[data-testid="jc-vital-popup"]')!.contains(document.activeElement))).toBe(true);
  }
}
async function main() {
  await mkdir(output, { recursive: true });
  await writeFile(fixturePath, fixture, { flag: 'wx' });
  const server = createServer(async (request, response) => {
    try {
      if (request.url?.startsWith('/assets/')) { const asset = await fetch(metro + request.url); response.statusCode = asset.status; response.setHeader('Content-Type', asset.headers.get('content-type') || 'application/octet-stream'); response.end(Buffer.from(await asset.arrayBuffer())); return; }
      response.setHeader('Content-Type', 'text/html;charset=utf-8');
      response.end('<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{margin:0;width:100%;height:100%;overflow:hidden}#root{display:flex;flex-direction:column}</style><div id="root"></div><script src="' + metro + '/tmp/jcvital-simple-popup-fixture.tmp.bundle?platform=web&dev=true&hot=false&lazy=false"></script></html>');
    } catch { response.statusCode = 502; response.end('Fixture no disponible'); }
  });
  let browser: Browser | undefined, currentPage: Page | undefined;
  const results: unknown[] = [];
  try {
    await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(8109, '127.0.0.1', resolve); });
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    for (const viewport of viewports) {
      const { ctx, page, errors, forbidden } = await context(browser, viewport); currentPage = page;
      try {
        const before = await page.evaluate(() => JSON.stringify(localStorage));
        await page.getByTestId('fixture-open').click();
        await expect(page.getByTestId('jc-vital-popup')).toHaveAttribute('aria-modal', 'true');
        await expect(page.getByTestId('jc-vital-close')).toBeFocused();
        const states: Record<string, unknown> = { idle: await geometry(page, 'idle') };
        await focusTrap(page);
        await page.evaluate(() => (window as unknown as { __jcVitalQA: { empty(): void } }).__jcVitalQA.empty());
        await expect(page.getByTestId('jc-vital-status')).toHaveText('No encontramos tu brazalete.');
        await expect(page.getByTestId('jc-vital-empty-scan')).toContainText('vuelve a buscar');
        await expect(page.getByTestId('jc-vital-scan')).toBeEnabled();
        states.empty = await geometry(page, 'empty');
        await page.getByTestId('jc-vital-scan').click();
        await expect(page.getByTestId('jc-vital-status')).toContainText('Buscando');
        await expect(page.getByTestId('jc-vital-empty-scan')).toHaveCount(0);
        await expect(page.getByTestId('jc-vital-device-QA8')).toBeAttached();
        states.discovered = await geometry(page, 'discovered');
        await page.getByTestId('jc-vital-device-QA8').scrollIntoViewIfNeeded();
        await expect(page.getByTestId('jc-vital-device-QA8')).toBeInViewport();
        await page.getByTestId('jc-vital-stop-scan').click();
        await expect(page.getByTestId('jc-vital-scan')).toBeVisible();
        await page.getByTestId('jc-vital-device-QA1').click();
        await expect(page.getByTestId('jc-vital-status')).toContainText('Vinculando');
        await expect(page.getByTestId('jc-vital-scan')).toHaveCount(0);
        states.connecting = await geometry(page, 'connecting');
        await expect(page.getByTestId('jc-vital-status')).toHaveText('Conectado');
        await expect(page.getByTestId('jc-vital-parameters')).toBeVisible();
        await expect(page.getByTestId('jc-vital-read')).toHaveCount(0);
        await expect(page.getByTestId('jc-vital-save-link')).toHaveCount(0);
        await parameterGeometry(page);
        states.connected = await geometry(page, 'connected');
        await expect(page.getByTestId('jc-vital-parameter-value-temperature')).toHaveText('36.5 °C');
        await expect(page.getByTestId('jc-vital-parameters').getByText('Frecuencia cardiaca', { exact: true })).toHaveCount(0);
        await expect(page.getByTestId('jc-vital-parameter-sleep')).toContainText('Último intervalo');
        states.received = await geometry(page, 'received');
        const invokeMode = (mode: string) => page.evaluate(mode => (window as unknown as { __jcVitalQA: { mode(mode: string): void } }).__jcVitalQA.mode(mode), mode);
        for (const mode of ['loading', 'empty', 'partial', 'all', 'large-value', 'saving', 'save-error', 'read-error']) {
          await invokeMode(mode);
          await expect(page.getByTestId('jc-vital-parameters')).toBeVisible();
          const rows = await parameterGeometry(page);
          await expect(page.getByTestId('jc-vital-read')).toHaveCount(0);
          await expect(page.getByTestId('jc-vital-save-link')).toHaveCount(0);
          if (['loading', 'empty', 'saving', 'save-error', 'read-error'].includes(mode)) await expect(page.getByTestId('jc-vital-parameters').getByText('Sin lectura', { exact: true })).toHaveCount(4);
          if (mode === 'partial') {
            await expect(page.getByTestId('jc-vital-parameters').getByText('Sin lectura', { exact: true })).toHaveCount(2);
            await expect(page.getByTestId('jc-vital-parameter-value-steps')).toHaveText('0 pasos');
            await expect(page.getByTestId('jc-vital-battery')).toContainText('0 %');
          }
          if (mode === 'empty') await expect(page.getByTestId('jc-vital-battery')).toHaveAttribute('aria-label', 'Batería sin lectura');
          if (mode === 'large-value') await expect(page.getByTestId('jc-vital-parameter-value-steps')).toHaveText('12,000,000 pasos');
          if (mode === 'save-error') await expect(page.getByTestId('jc-vital-link-error')).toContainText('No se pudo guardar');
          if (mode === 'read-error') await expect(page.getByTestId('jc-vital-error')).toContainText('No se pudo consultar');
          if (mode === 'saving') await expect(page.getByTestId('jc-vital-disconnect')).toBeDisabled();
          states[mode] = { rows, ...await geometry(page, mode) };
        }
        await invokeMode('all');
        await focusTrap(page);
        await page.getByTestId('jc-vital-disconnect').scrollIntoViewIfNeeded();
        await expect(page.getByTestId('jc-vital-disconnect')).toBeInViewport();
        await page.getByTestId('jc-vital-disconnect').click();
        await expect(page.getByTestId('fixture-status')).toHaveText('disconnected');
        await expect(page.getByTestId('jc-vital-parameters')).toHaveCount(0);
        states.disconnected = await geometry(page, 'disconnected');
        await page.evaluate(() => (window as unknown as { __jcVitalQA: { error(): void } }).__jcVitalQA.error());
        await expect(page.getByTestId('jc-vital-error')).toContainText('No se pudo');
        states.error = await geometry(page, 'error');
        await page.keyboard.press('Escape');
        await expect(page.getByTestId('jc-vital-popup')).toHaveCount(0);
        await expect(page.getByTestId('fixture-open')).toBeFocused();
        await page.getByTestId('fixture-open').click();
        await page.getByTestId('jc-vital-backdrop').click({ position: { x: 3, y: 3 } });
        await expect(page.getByTestId('jc-vital-popup')).toHaveCount(0);
        await expect(page.getByTestId('fixture-open')).toBeFocused();
        expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(before);
        expect(errors).toEqual([]); expect(forbidden).toEqual([]);
        results.push({ viewport, mode: 'synthetic-controller', states, errors, forbidden });
      } finally { await ctx.close(); }
      const real = await context(browser, viewport, true); currentPage = real.page;
      try {
        const before = await real.page.evaluate(() => JSON.stringify(localStorage));
        const opening = real.page.getByTestId('linked-devices-open');
        await opening.click();
        await real.page.getByTestId('linked-devices-add-jcvital').click();
        await expect(real.page.getByTestId('jc-vital-unavailable')).toBeVisible();
        await expect(real.page.getByTestId('jc-vital-unavailable')).toContainText('Expo Go');
        await expect(real.page.getByTestId('jc-vital-scan')).toHaveCount(0);
        const popup = await geometry(real.page, 'web-unsupported');
        await focusTrap(real.page);
        await real.page.keyboard.press('Escape');
        await expect(real.page.getByTestId('jc-vital-popup')).toHaveCount(0);
        await expect(real.page.getByTestId('linked-devices-popup')).toBeVisible();
        await real.page.getByTestId('linked-devices-close').click();
        await expect(opening).toBeFocused();
        for (const id of rowIds) await expect(real.page.getByTestId(id)).toBeAttached();
        await real.page.getByTestId(rowIds[7]).scrollIntoViewIfNeeded();
        await expect(real.page.getByTestId(rowIds[7])).toBeInViewport();
        const rows = await real.page.evaluate(ids => ids.map(id => { const node = document.querySelector<HTMLElement>('[data-testid="' + id + '"]')!; return { id, height: node.getBoundingClientRect().height }; }), rowIds);
        expect(rows.every(row => row.height >= 44 && Math.abs(row.height - rows[0].height) <= .5)).toBe(true);
        expect(await real.page.evaluate(() => JSON.stringify(localStorage))).toBe(before);
        expect(real.errors).toEqual([]); expect(real.forbidden).toEqual([]);
        await real.page.screenshot({ path: output + '/body-return-' + viewport.width + 'x' + viewport.height + '.png' });
        results.push({ viewport, mode: 'real-hook-web-unsupported', popup, rows, errors: real.errors, forbidden: real.forbidden });
      } finally { await real.ctx.close(); }
    }
    const large = await context(browser, viewports[0], false, true); currentPage = large.page;
    try {
      await large.page.getByTestId('fixture-open').click();
      await large.page.evaluate(() => (window as unknown as { __jcVitalQA: { mode(mode: string): void } }).__jcVitalQA.mode('all'));
      const rows = await parameterGeometry(large.page);
      expect(rows[0].height).toBe(81);
      const popup = await geometry(large.page, 'font-scale-injected-1.5');
      expect(large.errors).toEqual([]); expect(large.forbidden).toEqual([]);
      results.push({ viewport: viewports[0], mode: 'font-scale-1.5-injected-web-height-only', rows, popup, errors: large.errors, forbidden: large.forbidden });
    } finally { await large.ctx.close(); }
    await unlink(output + '/failure.txt').catch(() => {}); await unlink(output + '/failure.png').catch(() => {});
    await writeFile(output + '/result.json', JSON.stringify({ result: 'PASS', testedAt: new Date().toISOString(), results, scope: 'Synthetic controller exercises real popup UI, including automatic fixture delivery after connection and fixed four-row presentation. Twelve-million-step value is layout stress only, not a valid clinical-domain packet. Injected fontScale verifies uniform height computation, not native font resizing. Real hook exercised only on unsupported web. No BLE/native hardware/SDK connectivity validated. Network restricted to local fixture/Metro GET requests and browser storage isolated.' }, null, 2));
    console.log('PASS JC Vital popup in ' + results.length + ' viewport/mode combinations.');
  } catch (error) {
    if (currentPage && !currentPage.isClosed()) await currentPage.screenshot({ path: output + '/failure.png' });
    await writeFile(output + '/failure.txt', String(error));
    throw error;
  } finally {
    await browser?.close(); server.closeAllConnections();
    if (server.listening) await new Promise<void>(resolve => server.close(() => resolve()));
    await unlink(fixturePath);
  }
}
void main();
