import { chromium, expect, type Browser, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { captureProfile } from '../src/domain/family';
import { bodyParameterRecord } from '../src/domain/bodyParameters';
import { STORAGE_KEY, validateAppState } from '../src/domain/reducer';

const metro = 'http://127.0.0.1:8102', origin = 'http://127.0.0.1:8110';
const output = 'test-results/heart-rate-sources-v17', fixturePath = 'tmp/heart-rate-qa-fixture.tmp.tsx';
const fixture = `// @ts-nocheck -- isolated synthetic QA, never included in application bundles.
import React,{useState} from 'react';
import {AppRegistry,AppState,Pressable,Text,View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import HeartRateHistoryPopup from '../src/components/HeartRateHistoryPopup';
import BodyParametersScreen from '../src/screens/BodyParametersScreen';
import {AppProvider,useAppStore} from '../src/state/store';
Object.defineProperty(AppState,'currentState',{value:'active',configurable:true});
const params=new URLSearchParams(location.search);
const watch={bundleIdentifier:'com.qa.watch',name:'Apple Watch QA'};
const other={bundleIdentifier:'com.qa.other',name:'Otra fuente QA'};
const devices=[{id:'QA-JC-1',name:'JC Vital V8 QA uno',provider:'jc-vital-v8',kind:'bracelet',linkedAt:'2026-12-01T12:00:00.000Z'},{id:'QA-JC-2',name:'JC Vital V8 QA dos',provider:'jc-vital-v8',kind:'bracelet',linkedAt:'2026-12-01T12:00:00.000Z'}];
const saved=[{id:'saved-one',recordId:'saved-one',kind:'heart-rate',value:64,unit:'lpm',date:'2026-11-28',time:'08:00',source:'Manual',origin:'manual',favorite:false},{id:'old-saved',recordId:'old-saved',kind:'heart-rate',value:62,unit:'lpm',date:'2026-10-15',time:'07:00',source:'Manual',origin:'manual',favorite:false}];
const sample=(uuid,value,source,start)=>({uuid,id:'HKQuantityTypeIdentifierHeartRate',value,source,start,end:start});
const health=[sample('watch-1',123,'Apple Watch QA original','2026-11-29T18:01:00-06:00'),sample('watch-2',121,'Apple Watch QA original','2026-11-29T17:45:00-06:00')];
const calls={read:[],sources:0,selected:[],add:0,saved:[],favorite:0};
let failSave=false,holdSource=false,resolveHeld;
async function readPage(id,from,to,excluded,snapshot,source){calls.read.push({id,from,to,excluded:[...excluded],source});if(holdSource&&source?.bundleIdentifier===other.bundleIdentifier)await new Promise(resolve=>{resolveHeld=resolve;});return {readings:source?.bundleIdentifier===other.bundleIdentifier?[]:excluded.length?[sample('watch-page2',88,'Apple Watch QA página anterior','2026-11-27T15:00:00-06:00')]:health,hasMore:!excluded.length};}
async function loadSources(){calls.sources++;return [watch,other];}
function Synthetic(){
 const [selection,setSelection]=useState({provider:'apple-health',source:watch}),[jc,setJc]=useState(undefined),[device,setDevice]=useState({id:'QA-JC-1',name:devices[0].name}),[open,setOpen]=useState(true),[favorite,setFavorite]=useState(false),[deviceList,setDeviceList]=useState(devices),[healthActive,setHealthActive]=useState(true);
 window.__heartRateQA={snapshot:()=>({selection,calls:{...calls},open}),failNextSave:()=>{failSave=true;},holdOther:()=>{holdSource=true;},releaseOther:()=>{resolveHeld?.();holdSource=false;},healthActive:value=>setHealthActive(value),deviceId:id=>setDevice(id?{id,name:'JC Vital V8 equipo QA'}:null),reading:(id='QA-JC-1')=>setJc({kind:'heart-rate',value:91,unit:'lpm',deviceId:id,deviceName:'JC Vital V8 equipo QA original',receivedAt:'2026-12-01T18:10:00.000Z',date:'2026-12-01',time:'12:00',measuredAt:'2026-12-01 12:00:00'}),clearReading:()=>setJc(undefined),manyDevices:()=>setDeviceList(Array.from({length:25},(_,i)=>({...devices[0],id:'QA-MANY-'+i,name:'JC Vital V8 QA '+i}))),choose:next=>setSelection(next)};
 const choose=async next=>{if(failSave){failSave=false;throw new Error('Fallo sintético de persistencia QA');}calls.selected.push(next);setSelection(next);};
 return <View style={{flex:1}}>{open?<HeartRateHistoryPopup selection={selection} onSelectSource={choose} savedReadings={saved} linkedDevices={deviceList} jcDevice={device} jcReading={jc} healthActive={healthActive} defaultHealthSource={watch} favorite={favorite} onToggleFavorite={()=>{setFavorite(v=>!v);calls.favorite++;}} onAddRecord={()=>calls.add++} onOpenSavedRecord={id=>calls.saved.push(id)} onClose={()=>setOpen(false)} onBack={()=>setOpen(false)} readPage={readPage} loadSources={loadSources}/>:<Pressable testID='fixture-reopen' onPress={()=>setOpen(true)}><Text>Reabrir</Text></Pressable>}</View>;
}
function Probe(){const{state,ready}=useAppStore();window.__heartRateRealQA={snapshot:()=>({ready,source:state.heartRateSource,records:state.records,profileId:state.profile.id})};return <BodyParametersScreen onClose={()=>{}}/>;}
function Fixture(){return <SafeAreaProvider>{params.has('real')?<AppProvider><Probe/></AppProvider>:<Synthetic/>}</SafeAreaProvider>;}
AppRegistry.registerComponent('HeartRateQA',()=>Fixture);AppRegistry.runApplication('HeartRateQA',{rootTag:document.getElementById('root')});`;

function initialState() {
  const now = new Date('2026-12-01T12:00:00-06:00'), state = createDemoState(now);
  state.profile = { ...state.profile, id: 'qa-heart-rate-owner', name: 'Titular sintético QA frecuencia' };
  state.appointments = []; state.policies = []; state.claims = []; state.medications = []; state.messages = []; state.favorites = [];
  state.records = [{ ...bodyParameterRecord({ kind: 'heart-rate', value: 64, unit: 'lpm', date: '2026-11-28', time: '08:00', source: 'Manual', origin: 'manual', favorite: false }, now), id: 'qa-manual-hr' }];
  state.medicationCare = { treatments: [], takes: [], alerts: [] }; state.medicationReminderDemoVersion = 1;
  state.aiSubscription = undefined; state.subscriptionPlan = undefined; state.pharmacy = undefined;
  state.settings.appleHealth = { ownerId: state.profile.id, enabled: false, selected: [], requested: [] };
  state.linkedHealthDevices = ['QA-JC-1', 'QA-JC-2'].map((id, index) => ({ id, name: 'JC Vital V8 QA ' + (index + 1), provider: 'jc-vital-v8' as const, kind: 'bracelet' as const, linkedAt: '2026-12-01T12:00:00.000Z' }));
  state.family = { ownerId: state.profile.id, profiles: { [state.profile.id]: captureProfile(state, 'Perfil principal') } };
  expect(validateAppState(state)).toBe(true);
  return state;
}
async function setup(browser: Browser, viewport: { width: number; height: number }, real = false) {
  const context = await browser.newContext({ viewport, timezoneId: 'America/Mexico_City', reducedMotion: 'reduce' });
  const errors: string[] = [], forbidden: string[] = [];
  await context.route('**/*', async route => { const request = route.request(), url = new URL(request.url()); if (![metro, origin].includes(url.origin) || request.method() !== 'GET') { forbidden.push(request.method() + ' ' + url.origin + url.pathname); await route.abort(); } else await route.continue(); });
  await context.addInitScript(({ state, key }) => {
    if (!sessionStorage.getItem('qa-heart-rate-seeded')) { localStorage.setItem(key, JSON.stringify(state)); sessionStorage.setItem('qa-heart-rate-seeded', '1'); }
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(storageKey, value) { if (this === localStorage && storageKey === key && (window as any).__failHeartSourceWrites) { (window as any).__failHeartSourceWrites--; throw new Error('Fallo sintético QA al guardar fuente'); } original.call(this, storageKey, value); };
  }, { state: initialState(), key: STORAGE_KEY });
  const page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin + (real ? '?real' : '?synthetic'));
  await expect(page.getByTestId(real ? 'body-parameters-screen' : 'heart-rate-history-screen')).toBeVisible({ timeout: 90000 });
  await page.evaluate(() => document.fonts.ready);
  return { context, page, errors, forbidden };
}
const invoke = (page: Page, action: string, arg?: unknown) => page.evaluate(({ action, arg }) => (window as any).__heartRateQA[action](arg), { action, arg });
async function popupGeometry(page: Page, label: string) {
  const info = await page.getByTestId('heart-rate-source-popup').evaluate(node => {
    const box = node.getBoundingClientRect();
    return { box: { x: box.x, y: box.y, right: box.right, bottom: box.bottom, width: box.width, height: box.height }, width: innerWidth, height: innerHeight, scrollWidth: (node as HTMLElement).scrollWidth, clientWidth: (node as HTMLElement).clientWidth, docWidth: document.documentElement.scrollWidth,
      targets: Array.from(node.querySelectorAll<HTMLElement>('[role="button"],[role="radio"]')).map(item => { const r = item.getBoundingClientRect(); return { id: item.dataset.testid, width: r.width, height: r.height }; }) };
  });
  await page.screenshot({ path: output + '/' + label + '-' + info.width + 'x' + info.height + '.png' });
  expect(info.box.x).toBeGreaterThanOrEqual(8); expect(info.box.right).toBeLessThanOrEqual(info.width - 8);
  expect(info.box.y).toBeGreaterThanOrEqual(8); expect(info.box.bottom).toBeLessThanOrEqual(info.height - 8);
  expect(info.scrollWidth).toBeLessThanOrEqual(info.clientWidth + 1); expect(info.docWidth).toBeLessThanOrEqual(info.width);
  for (const target of info.targets) { expect(target.height, target.id).toBeGreaterThanOrEqual(44); expect(target.width, target.id).toBeGreaterThanOrEqual(44); }
  return info;
}
async function main() {
  await mkdir(output, { recursive: true }); await writeFile(fixturePath, fixture, { flag: 'wx' });
  const server = createServer(async (request, response) => {
    try {
      if (request.url?.startsWith('/assets/')) { const asset = await fetch(metro + request.url); response.statusCode = asset.status; response.setHeader('Content-Type', asset.headers.get('content-type') || 'application/octet-stream'); response.end(Buffer.from(await asset.arrayBuffer())); return; }
      response.setHeader('Content-Type', 'text/html;charset=utf-8'); response.end('<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{margin:0;width:100%;height:100%;overflow:hidden}#root{display:flex;flex-direction:column}</style><div id="root"></div><script src="' + metro + '/tmp/heart-rate-qa-fixture.tmp.bundle?platform=web&dev=true&hot=false&lazy=false"></script></html>');
    } catch { response.statusCode = 502; response.end('Fixture QA no disponible'); }
  });
  let browser: Browser | undefined, currentPage: Page | undefined;
  const results: unknown[] = [];
  try {
    await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(8110, '127.0.0.1', resolve); });
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    for (const viewport of [{ width: 393, height: 852 }, { width: 320, height: 640 }, { width: 320, height: 400 }]) {
      const { context, page, errors, forbidden } = await setup(browser, viewport); currentPage = page;
      try {
        await expect(page.getByTestId('heart-rate-latest-value')).toContainText('123');
        await expect(page.getByTestId('heart-rate-history-month-2026-11')).toBeVisible();
        await expect(page.getByTestId('heart-rate-history-row-apple-watch-1')).toContainText('Apple Watch QA original');
        await page.getByTestId('heart-rate-add-record').click();
        expect(await page.evaluate(() => (window as any).__heartRateQA.snapshot().calls.add)).toBe(1);
        await page.getByTestId('heart-rate-source-button').click();
        await expect(page.getByTestId('heart-rate-source-choice-apple-com.qa.watch')).toBeAttached();
        await expect(page.getByTestId('heart-rate-source-choice-apple-com.qa.watch')).toContainText('29 nov');
        await expect(page.getByTestId('heart-rate-source-choice-apple-com.qa.watch')).toContainText('18:01');
        const geometry = await popupGeometry(page, 'source-picker');
        await page.getByTestId('heart-rate-source-choice-jc-QA-JC-1').click();
        await expect(page.getByTestId('heart-rate-source-popup')).toHaveCount(0);
        await expect(page.getByTestId('heart-rate-latest-value')).toHaveText('Sin lectura');
        await expect(page.getByTestId('heart-rate-source-button')).toContainText('JC Vital');
        await expect(page.getByTestId('heart-rate-history-row-apple-watch-1')).toContainText('Apple Watch QA original');
        await invoke(page, 'reading', 'QA-JC-2'); await expect(page.getByTestId('heart-rate-latest-value')).toHaveText('Sin lectura');
        await invoke(page, 'reading'); await expect(page.getByTestId('heart-rate-latest-value')).toContainText('91');
        await invoke(page, 'deviceId', null); await expect(page.getByTestId('heart-rate-latest-value')).toHaveText('Sin lectura');
        await invoke(page, 'deviceId', 'QA-JC-1'); await expect(page.getByTestId('heart-rate-latest-value')).toContainText('91');
        await page.screenshot({ path: output + '/jc-source-' + viewport.width + 'x' + viewport.height + '.png' });
        await page.getByTestId('heart-rate-source-button').click(); await invoke(page, 'failNextSave');
        await page.getByTestId('heart-rate-source-choice-saved').click();
        await expect(page.getByTestId('heart-rate-source-error')).toBeVisible();
        await expect(page.getByTestId('heart-rate-source-popup')).toBeVisible();
        expect((await page.evaluate(() => (window as any).__heartRateQA.snapshot())).selection.provider).toBe('jc-vital-v8');
        await page.getByTestId('heart-rate-source-choice-saved').click();
        await expect(page.getByTestId('heart-rate-source-popup')).toHaveCount(0);
        await expect(page.getByTestId('heart-rate-latest-value')).toContainText('64');
        await page.getByTestId('heart-rate-history-row-saved-saved-one').scrollIntoViewIfNeeded();
        await page.getByTestId('heart-rate-history-row-saved-saved-one').click();
        expect((await page.evaluate(() => (window as any).__heartRateQA.snapshot())).calls.saved).toEqual(['saved-one']);
        await page.getByTestId('heart-rate-source-button').click(); await page.keyboard.press('Escape');
        await expect(page.getByTestId('heart-rate-source-popup')).toHaveCount(0); await expect(page.getByTestId('heart-rate-history-screen')).toBeVisible();
        await invoke(page, 'manyDevices'); await page.getByTestId('heart-rate-source-button').click();
        const manyGeometry = await popupGeometry(page, 'many-sources');
        await page.getByTestId('heart-rate-source-choice-jc-QA-MANY-24').scrollIntoViewIfNeeded();
        await expect(page.getByTestId('heart-rate-source-choice-jc-QA-MANY-24')).toBeInViewport();
        await page.getByTestId('heart-rate-source-close').click();
        expect(errors).toEqual([]); expect(forbidden).toEqual([]);
        results.push({ mode: 'controlled-component', viewport, geometry, manyGeometry, checks: ['Weight-style hero/month/footer', 'exact source no-reading and no fallback', 'mismatched-device protection', 'original history origins retained', 'selection-save error/retry', 'saved-record action', 'Escape closes picker only', '25 choices scroll within popup'], errors, forbidden });
      } catch (error) { await page.screenshot({ path: output + '/failure-' + viewport.width + 'x' + viewport.height + '.png' }); throw error; }
      finally { await context.close(); }
    }
    const advanced = await setup(browser, { width: 393, height: 852 }); currentPage = advanced.page;
    try {
      const page = advanced.page;
      await expect(page.getByTestId('heart-rate-latest-value')).toContainText('123');
      await expect(page.getByTestId('heart-rate-history-row-saved-old-saved')).toBeAttached();
      await page.getByTestId('heart-rate-history-next').scrollIntoViewIfNeeded(); await page.getByTestId('heart-rate-history-next').click();
      await expect(page.getByTestId('heart-rate-history-row-apple-watch-page2')).toBeVisible();
      await expect(page.getByTestId('heart-rate-latest-value')).toContainText('123');
      await page.getByTestId('heart-rate-history-previous').click();
      await page.getByTestId('heart-rate-history-row-apple-watch-1').click();
      await expect(page.getByTestId('heart-rate-detail')).toContainText('Apple Watch QA original');
      await expect(page.getByTestId('heart-rate-add-record')).toHaveCount(0);
      await page.getByTestId('archive-detail-back').click();
      await expect(page.getByTestId('heart-rate-latest-value')).toContainText('123');
      await page.getByTestId('heart-rate-filters').click();
      await page.getByTestId('heart-rate-filter-from').fill('2026-10-01'); await page.getByTestId('heart-rate-filter-to').fill('2026-12-01');
      await page.getByTestId('heart-rate-filter-apply').click();
      await expect(page.getByTestId('heart-rate-filter-popup')).toBeVisible();
      await expect(page.getByTestId('heart-rate-filter-popup').getByRole('alert')).toBeVisible();
      await page.getByTestId('heart-rate-filter-from').fill('2026-11-28'); await page.getByTestId('heart-rate-filter-apply').click();
      await expect(page.getByTestId('heart-rate-filter-popup')).toHaveCount(0);
      await expect(page.getByTestId('heart-rate-history-row-saved-saved-one')).toBeVisible();
      await expect(page.getByTestId('heart-rate-history-row-saved-old-saved')).toHaveCount(0);
      const reads = await page.evaluate(() => (window as any).__heartRateQA.snapshot().calls.read);
      expect(reads.at(-1).from).toBe('2026-11-28'); expect(reads.at(-1).to).toBe('2026-12-01');
      await page.getByTestId('heart-rate-filters').click(); await page.getByTestId('heart-rate-filter-clear').click();
      await expect(page.getByTestId('heart-rate-history-row-saved-old-saved')).toBeAttached();
      await invoke(page, 'holdOther'); await page.getByTestId('heart-rate-source-button').click();
      await page.getByTestId('heart-rate-source-choice-apple-com.qa.other').click();
      await expect(page.getByTestId('heart-rate-source-popup')).toHaveCount(0);
      await expect(page.getByTestId('heart-rate-source-button')).toContainText('Otra fuente QA');
      await expect(page.getByTestId('heart-rate-latest-value')).toHaveText('Sin lectura');
      await invoke(page, 'releaseOther');
      await expect(page.getByTestId('heart-rate-latest-value')).toHaveText('Sin lectura');
      const sourceReads = await page.evaluate(() => (window as any).__heartRateQA.snapshot().calls.read);
      expect(sourceReads.at(-1).source.bundleIdentifier).toBe('com.qa.other');
      await invoke(page, 'healthActive', false);
      const inactiveReadCount = (await page.evaluate(() => (window as any).__heartRateQA.snapshot().calls.read)).length;
      await page.getByTestId('heart-rate-source-button').click();
      await expect(page.getByTestId('heart-rate-source-choice-apple-com.qa.other')).toBeVisible();
      await expect(page.getByTestId('heart-rate-source-choice-apple-com.qa.watch')).toHaveCount(0);
      await page.getByTestId('heart-rate-source-close').click();
      expect((await page.evaluate(() => (window as any).__heartRateQA.snapshot().calls.read)).length).toBe(inactiveReadCount);
      expect(advanced.errors).toEqual([]); expect(advanced.forbidden).toEqual([]);
      results.push({ mode: 'history-query-controls', checks: ['paging preserves first-page hero', 'read-only device detail keeps original source', 'bounded31day date validation', 'new source pending/empty never shows former source reading', 'query receives exact bundleIdentifier', 'inactive HealthKit keeps unavailable selected source without querying'], errors: advanced.errors, forbidden: advanced.forbidden });
    } catch (error) { await advanced.page.screenshot({ path: output + '/advanced-failure.png' }); throw error; }
    finally { await advanced.context.close(); }
    const real = await setup(browser, { width: 393, height: 852 }, true); currentPage = real.page;
    try {
      const page = real.page;
      const snapshot = () => page.evaluate(() => (window as any).__heartRateRealQA.snapshot());
      const stored = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);
      await expect.poll(async () => (await snapshot()).ready).toBe(true);
      await page.getByTestId('body-row-heart-rate').click();
      await expect(page.getByTestId('heart-rate-latest-value')).toContainText('64');
      await page.getByTestId('heart-rate-source-button').click();
      await page.getByTestId('heart-rate-source-choice-jc-QA-JC-1').click();
      await expect(page.getByTestId('heart-rate-source-popup')).toHaveCount(0);
      await expect(page.getByTestId('heart-rate-latest-value')).toHaveText('Sin lectura');
      await expect.poll(async () => (await stored()).heartRateSource).toEqual({ provider: 'jc-vital-v8', deviceId: 'QA-JC-1' });
      expect((await stored()).family.profiles['qa-heart-rate-owner'].heartRateSource).toEqual({ provider: 'jc-vital-v8', deviceId: 'QA-JC-1' });
      expect((await stored()).records).toHaveLength(1);
      await page.reload(); await expect(page.getByTestId('body-row-heart-rate')).toBeVisible({ timeout: 90000 });
      await expect(page.getByTestId('body-row-heart-rate')).not.toContainText('64');
      await page.getByTestId('body-tab-favorites').click();
      await expect(page.getByTestId('body-row-heart-rate')).toHaveCount(0);
      await page.getByTestId('body-tab-all').click();
      await expect(page.getByTestId('body-row-heart-rate')).toBeVisible();
      await page.getByTestId('body-row-heart-rate').click();
      await expect(page.getByTestId('heart-rate-latest-value')).toHaveText('Sin lectura');
      await expect(page.getByTestId('heart-rate-history-row-saved-qa-manual-hr')).toContainText('Manual');
      await page.getByTestId('heart-rate-favorite').click();
      await expect(page.getByTestId('heart-rate-favorite')).toHaveAttribute('aria-label', 'Quitar de favoritos');
      await page.getByTestId('archive-detail-back').click();
      await expect(page.getByTestId('body-tab-favorites')).toContainText('1');
      await page.getByTestId('body-tab-favorites').click();
      await expect(page.getByTestId('body-row-heart-rate')).toBeVisible();
      await expect(page.getByTestId('body-row-heart-rate')).not.toContainText('64');
      await page.reload(); await expect(page.getByTestId('body-row-heart-rate')).toBeVisible({ timeout: 90000 });
      await expect(page.getByTestId('body-tab-favorites')).toContainText('1');
      await page.getByTestId('body-tab-favorites').click();
      await expect(page.getByTestId('body-row-heart-rate')).toBeVisible();
      await expect(page.getByTestId('body-row-heart-rate')).not.toContainText('64');
      await page.getByTestId('body-tab-all').click();
      await page.getByTestId('body-row-heart-rate').click();
      await expect(page.getByTestId('heart-rate-favorite')).toHaveAttribute('aria-label', 'Quitar de favoritos');
      await page.getByTestId('heart-rate-favorite').click();
      await expect(page.getByTestId('heart-rate-favorite')).toHaveAttribute('aria-label', 'Agregar a favoritos');
      await page.getByTestId('archive-detail-back').click();
      await expect(page.getByTestId('body-tab-favorites')).toContainText('0');
      await page.getByTestId('body-tab-favorites').click(); await expect(page.getByTestId('body-row-heart-rate')).toHaveCount(0);
      await page.getByTestId('body-tab-all').click(); await page.getByTestId('body-row-heart-rate').click();
      await page.getByTestId('heart-rate-source-button').click();
      await page.evaluate(() => { (window as any).__failHeartSourceWrites = 1; });
      await page.getByTestId('heart-rate-source-choice-saved').click();
      await expect(page.getByTestId('heart-rate-source-error')).toBeVisible();
      await expect.poll(async () => (await snapshot()).source).toEqual({ provider: 'jc-vital-v8', deviceId: 'QA-JC-1' });
      expect((await stored()).heartRateSource).toEqual({ provider: 'jc-vital-v8', deviceId: 'QA-JC-1' });
      await page.screenshot({ path: output + '/real-source-rollback.png' });
      await page.getByTestId('heart-rate-source-choice-saved').click();
      await expect(page.getByTestId('heart-rate-source-popup')).toHaveCount(0);
      await expect(page.getByTestId('heart-rate-latest-value')).toContainText('64');
      await page.getByTestId('heart-rate-source-button').click(); await page.getByTestId('heart-rate-source-choice-jc-QA-JC-1').click();
      await page.getByTestId('heart-rate-add-record').click();
      await expect(page.getByTestId('body-entry-popup')).toBeVisible();
      await expect(page.getByTestId('body-entry-parameter')).toHaveText('Frecuencia cardiaca');
      await page.getByTestId('body-form-value').fill('67'); await page.getByTestId('body-form-time').fill('08:02');
      await page.getByTestId('body-form-save').click();
      await expect(page.getByTestId('body-entry-popup')).toHaveCount(0);
      await expect(page.getByTestId('heart-rate-latest-value')).toHaveText('Sin lectura');
      await expect.poll(async () => (await stored()).records.length).toBe(2);
      await page.getByTestId('heart-rate-source-button').click(); await page.getByTestId('heart-rate-source-choice-saved').click();
      await expect(page.getByTestId('heart-rate-latest-value')).toContainText('67');
      await expect(page.getByTestId('heart-rate-history-row-saved-qa-manual-hr')).toContainText('Manual');
      await page.screenshot({ path: output + '/real-manual-record.png' });
      expect(real.errors).toEqual([]); expect(real.forbidden).toEqual([]);
      results.push({ mode: 'real-body-store', checks: ['source metadata persisted in active/family profile', 'reload retains offline selected source without saved-value fallback', 'Favorites0 hides source row; Favorites1 shows selected JC source without saved fallback, also after reload; removing favorite hides row again', 'storage failure rolls back and retry succeeds', 'manual add-record popup saves manual reading without changing selected device', 'manual and original records retain source'], errors: real.errors, forbidden: real.forbidden });
    } catch (error) { await real.page.screenshot({ path: output + '/real-failure.png' }); throw error; }
    finally { await real.context.close(); }
    await writeFile(output + '/result.json', JSON.stringify({ result: 'PASS', checkedAt: new Date().toISOString(), results, scope: 'Actual production HeartRateHistoryPopup with synthetic injected HealthKit page/source services in isolated web fixture. No Bluetooth, SDK, native iOS execution or remote service contacted.' }, null, 2));
    console.log('PASS HR UI: ' + results.length + ' responsive scenarios.');
  } catch (error) { await writeFile(output + '/failure.txt', String(error)); await currentPage?.screenshot({ path: output + '/failure.png' }).catch(() => {}); throw error; }
  finally { await browser?.close(); server.closeAllConnections(); if (server.listening) await new Promise<void>(resolve => server.close(() => resolve())); await unlink(fixturePath).catch(() => {}); }
}
void main();
