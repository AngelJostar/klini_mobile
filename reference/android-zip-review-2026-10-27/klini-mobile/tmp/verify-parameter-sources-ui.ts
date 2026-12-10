import { chromium, expect, type Browser, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { captureProfile } from '../src/domain/family';
import { bodyParameterRecord, type BodyParameterKind } from '../src/domain/bodyParameters';
import { STORAGE_KEY, validateAppState } from '../src/domain/reducer';

const metro = 'http://127.0.0.1:8102', origin = 'http://127.0.0.1:8110';
const output = 'test-results/parameter-sources-v18', fixturePath = 'tmp/parameter-sources-qa-fixture.tmp.tsx';
const cases = [
  { kind: 'heart-rate', label: 'Frecuencia cardiaca', unit: 'lpm', value: 64, next: 65, jc: true, apple: true },
  { kind: 'steps', label: 'Pasos', unit: 'pasos', value: 831, next: 10000000, jc: true, apple: true },
  { kind: 'sleep', label: 'Sueño', unit: 'min', value: 68.7, next: 69.7, jc: true, apple: true },
  { kind: 'weight', label: 'Peso', unit: 'kg', value: 68.4, next: 68.5, jc: false, apple: false },
  { kind: 'blood-pressure', label: 'Presión arterial', unit: 'mmHg', value: 118, secondary: 76, next: 119, jc: false, apple: false },
  { kind: 'glucose', label: 'Glucosa', unit: 'mg/dL', value: 92, next: 93, jc: false, apple: false },
  { kind: 'oxygen', label: 'Oxigenación', unit: '%', value: 98, next: 99, jc: true, apple: false },
  { kind: 'temperature', label: 'Temperatura', unit: '°C', value: 36.5, next: 36.6, jc: true, apple: false },
  { kind: 'resting-heart-rate', label: 'Frecuencia en reposo', unit: 'lpm', value: 62, next: 63, jc: false, apple: true },
  { kind: 'activity', label: 'Actividad', unit: 'kcal', value: 120, next: 121, jc: false, apple: true },
] as const;
const fixture = `// @ts-nocheck -- isolated synthetic QA, never included in application bundles.
import React,{useState} from 'react';
import {AppRegistry,AppState,Pressable,Text,View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import BodyParameterHistoryPopup from '../src/components/BodyParameterHistoryPopup';
import BodyParametersScreen from '../src/screens/BodyParametersScreen';
import {AppProvider,useAppStore} from '../src/state/store';
import {parameterHealthCategory,parameterJcKind} from '../src/domain/parameterSources';
Object.defineProperty(AppState,'currentState',{value:'active',configurable:true});
const cases=${JSON.stringify(cases)};
const watch={bundleIdentifier:'com.qa.watch',name:'Apple Watch QA'},other={bundleIdentifier:'com.qa.other',name:'Otra fuente QA'};
const devices=[{id:'QA-JC-1',name:'JC Vital V8 QA uno',provider:'jc-vital-v8',kind:'bracelet',linkedAt:'2026-12-01T12:00:00.000Z'},{id:'QA-JC-2',name:'JC Vital V8 QA dos',provider:'jc-vital-v8',kind:'bracelet',linkedAt:'2026-12-01T12:00:00.000Z'}];
const saved=cases.flatMap(c=>[{id:c.kind+'-manual',recordId:c.kind+'-manual',kind:c.kind,value:c.value,...(c.secondary&&{secondary:c.secondary}),unit:c.unit,date:'2026-12-01',time:'08:00',source:'Manual',origin:'manual',favorite:false},{id:c.kind+'-old',recordId:c.kind+'-old',kind:c.kind,value:c.value,...(c.secondary&&{secondary:c.secondary}),unit:c.unit,date:'2026-10-15',time:'07:00',source:'Manual',origin:'manual',favorite:false}]);
saved.push({id:'oxygen-example',kind:'oxygen',value:97,unit:'%',date:'2026-11-30',time:'09:00',source:'Oxímetro',origin:'demo',demoKey:'oxygen-current',favorite:false});
saved.push({id:'weight-example',kind:'weight',value:70,unit:'kg',date:'2026-11-30',time:'09:00',source:'Báscula inteligente',origin:'demo',demoKey:'weight-current',favorite:false});
const nativeValues={HKQuantityTypeIdentifierHeartRate:123,HKQuantityTypeIdentifierRestingHeartRate:61,HKQuantityTypeIdentifierStepCount:1001,HKCategoryTypeIdentifierSleepAnalysis:45.5,HKQuantityTypeIdentifierActiveEnergyBurned:87.3};
const calls={reads:[],sources:[],selected:[],add:[],saved:[],favorites:[]};
let failSave=false,holdOther=false,resolveHeld,stepsNoValue=false;
const sample=(id,uuid,value)=>({id,uuid,value,source:'Apple Watch QA original',start:'2026-11-29T18:01:00-06:00',end:'2026-11-29T18:46:30-06:00',...(id==='HKQuantityTypeIdentifierStepCount'&&{day:'2026-11-29'}),...(id==='HKCategoryTypeIdentifierSleepAnalysis'&&{stage:'Sueño ligero'})});
async function readPage(id,from,to,excluded,snapshot,source){calls.reads.push({id,from,to,excluded:[...excluded],source});if(holdOther&&source?.bundleIdentifier===other.bundleIdentifier)await new Promise(resolve=>{resolveHeld=resolve;});return{readings:source?.bundleIdentifier===other.bundleIdentifier?[]:[sample(id,excluded.length?'native-page2':'native-one',stepsNoValue&&id==='HKQuantityTypeIdentifierStepCount'?undefined:excluded.length?88:nativeValues[id])],hasMore:id!=='HKQuantityTypeIdentifierStepCount'&&!excluded.length};}
async function loadSources(id){calls.sources.push(id);return[watch,other];}
async function observe(){return()=>{};}
function Synthetic(){
 const[kind,setKind]=useState('heart-rate'),[selections,setSelections]=useState({}),[jc,setJc]=useState(undefined),[device,setDevice]=useState({id:'QA-JC-1',name:devices[0].name}),[open,setOpen]=useState(true),[favorites,setFavorites]=useState({}),[deviceList,setDeviceList]=useState(devices),[healthActive,setHealthActive]=useState(true),[revision,setRevision]=useState(0);
 const selection=selections[kind]??{provider:'saved',source:'Manual'};
 window.__parameterQA={snapshot:()=>({kind,selections,selection,calls:{...calls},open}),kind:value=>{setKind(value);setJc(undefined);},choose:next=>setSelections(s=>({...s,[kind]:next})),failNextSave:()=>{failSave=true;},holdOther:()=>{holdOther=true;},releaseOther:()=>{resolveHeld?.();holdOther=false;},nativeActive:value=>setHealthActive(value),deviceId:id=>setDevice(id?{id,name:'JC Vital V8 equipo QA'}:null),reading:(id='QA-JC-1')=>{const map={ 'heart-rate':91,steps:12345,sleep:1,oxygen:96,temperature:35.9};const k=parameterJcKind(kind);setJc({kind:k,value:map[k],unit:cases.find(c=>c.kind===kind).unit,deviceId:id,deviceName:'JC Vital V8 equipo QA original',receivedAt:'2026-12-01T18:10:00.000Z',date:'2026-12-01',time:'12:00',measuredAt:'2026-12-01 12:00:00',...(k==='sleep'&&{stage:'Sueño ligero'})});},clearReading:()=>setJc(undefined),largeSteps:()=>setJc({kind:'steps',value:10000000,unit:'pasos',deviceId:'QA-JC-1',deviceName:'JC Vital V8 QA máximo',receivedAt:'2026-12-01T18:10:00.000Z',date:'2026-12-01',time:'12:00'}),manyDevices:()=>setDeviceList(Array.from({length:25},(_,i)=>({...devices[0],id:'QA-MANY-'+i,name:'JC Vital V8 QA '+i}))),noSteps:()=>{stepsNoValue=true;setRevision(v=>v+1);}};
 const choose=async next=>{if(failSave){failSave=false;throw new Error('Fallo sintético de persistencia QA');}calls.selected.push({kind,selection:next});setSelections(s=>({...s,[kind]:next}));};
 return<View style={{flex:1}}>{open?<BodyParameterHistoryPopup key={kind+revision} kind={kind} selection={selection} onSelectSource={choose} savedReadings={saved.filter(r=>r.kind===kind)} linkedDevices={deviceList} jcDevice={device} jcReading={jc} healthActive={healthActive&&!!parameterHealthCategory(kind)} defaultHealthSource={watch} favorite={!!favorites[kind]} onToggleFavorite={()=>{setFavorites(s=>({...s,[kind]:!s[kind]}));calls.favorites.push(kind);}} onAddRecord={()=>calls.add.push(kind)} onOpenSavedRecord={id=>calls.saved.push(id)} onClose={()=>setOpen(false)} onBack={()=>setOpen(false)} readPage={readPage} loadSources={loadSources} observe={observe}/>:<Pressable testID='fixture-reopen' onPress={()=>setOpen(true)}><Text>Reabrir</Text></Pressable>}</View>;
}
function Probe(){const store=useAppStore(),{state,ready}=store;window.__parameterRealQA={snapshot:()=>({ready,sources:state.parameterSources,legacy:state.heartRateSource,records:state.records,profileId:state.profile.id}),choose:(kind,selection)=>store.setParameterSourcePersisted(kind,selection),profile:child=>store.selectProfile(child?{id:'qa-param-child',name:'Familiar sintético QA',kind:'Niño'}:undefined)};return<BodyParametersScreen onClose={()=>{}}/>;}
function Fixture(){return<SafeAreaProvider>{new URLSearchParams(location.search).has('real')?<AppProvider><Probe/></AppProvider>:<Synthetic/>}</SafeAreaProvider>;}
AppRegistry.registerComponent('ParameterSourcesQA',()=>Fixture);AppRegistry.runApplication('ParameterSourcesQA',{rootTag:document.getElementById('root')});`;

function initialState(examples = false, minimal = false) {
  const now = new Date('2026-12-01T12:00:00-06:00'), state = createDemoState(now);
  state.profile = { ...state.profile, id: examples ? 'patient-sofia' : 'qa-param-owner', name: 'Titular sintético QA parámetros' };
  state.appointments = []; state.policies = []; state.claims = []; state.medications = []; state.messages = []; state.favorites = [];
  state.records = cases.filter(c => !minimal || c.kind !== 'resting-heart-rate' && c.kind !== 'activity').map(c => ({ ...bodyParameterRecord({ kind: c.kind as BodyParameterKind, value: c.value, ...('secondary' in c && { secondary: c.secondary }), unit: c.unit, date: '2026-11-28', time: '08:00', source: 'Manual', origin: 'manual', favorite: false }, now), id: 'qa-manual-' + c.kind }));
  state.medicationCare = { treatments: [], takes: [], alerts: [] }; state.medicationReminderDemoVersion = 1;
  state.aiSubscription = undefined; state.subscriptionPlan = undefined; state.pharmacy = undefined;
  state.settings.appleHealth = { ownerId: state.profile.id, enabled: false, selected: [], requested: [] };
  state.heartRateSource = { provider: 'jc-vital-v8', deviceId: 'QA-JC-2' };
  state.linkedHealthDevices = ['QA-JC-1', 'QA-JC-2'].map((id, index) => ({ id, name: 'JC Vital V8 QA ' + (index + 1), provider: 'jc-vital-v8' as const, kind: 'bracelet' as const, linkedAt: '2026-12-01T12:00:00.000Z' }));
  const owner = captureProfile(state, 'Perfil principal');
  const child = captureProfile({ ...state, profile: { ...state.profile, id: 'qa-param-child', name: 'Familiar sintético QA' }, linkedHealthDevices: [], heartRateSource: undefined, records: state.records.map(record => ({ ...record, id: 'child-' + record.id })) }, 'Niño');
  state.family = { ownerId: state.profile.id, profiles: { [state.profile.id]: owner, [child.profile.id]: child } };
  expect(validateAppState(state)).toBe(true);
  return state;
}
async function setup(browser: Browser, viewport: { width: number; height: number }, real = false, examples = false, minimal = false) {
  const context = await browser.newContext({ viewport, timezoneId: 'America/Mexico_City', reducedMotion: 'reduce' });
  const errors: string[] = [], forbidden: string[] = [];
  await context.route('**/*', async route => { const request = route.request(), url = new URL(request.url()); if (![metro, origin].includes(url.origin) || request.method() !== 'GET') { forbidden.push(request.method() + ' ' + url.origin + url.pathname); await route.abort(); } else await route.continue(); });
  await context.addInitScript(({ state, key }) => {
    if (!sessionStorage.getItem('qa-parameter-seeded')) { localStorage.setItem(key, JSON.stringify(state)); sessionStorage.setItem('qa-parameter-seeded', '1'); }
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(storageKey, value) { if (this === localStorage && storageKey === key && (window as any).__failParameterSourceWrites) { (window as any).__failParameterSourceWrites--; throw new Error('Fallo sintético QA al guardar fuente'); } original.call(this, storageKey, value); };
  }, { state: initialState(examples, minimal), key: STORAGE_KEY });
  const page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin + (real ? '?real' : '?synthetic'));
  await expect(page.getByTestId(real ? 'body-parameters-screen' : 'heart-rate-history-screen')).toBeVisible({ timeout: 90000 });
  await page.evaluate(() => document.fonts.ready);
  return { context, page, errors, forbidden };
}
const invoke = (page: Page, action: string, arg?: unknown) => page.evaluate(({ action, arg }) => (window as any).__parameterQA[action](arg), { action, arg });
async function box(page: Page, id: string) { return page.getByTestId(id).evaluate(node => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom, scrollWidth: (node as HTMLElement).scrollWidth, clientWidth: (node as HTMLElement).clientWidth }; }); }
async function popupGeometry(page: Page, kind: string) {
  const r = await box(page, kind + '-source-popup');
  const viewport = page.viewportSize()!;
  expect(r.x).toBeGreaterThanOrEqual(8); expect(r.right).toBeLessThanOrEqual(viewport.width - 8); expect(r.y).toBeGreaterThanOrEqual(8); expect(r.bottom).toBeLessThanOrEqual(viewport.height - 8); expect(r.scrollWidth).toBeLessThanOrEqual(r.clientWidth + 1);
  const targets = await page.getByTestId(kind + '-source-popup').locator('[role="button"],[role="radio"]').evaluateAll(nodes => nodes.map(n => ({ id: (n as HTMLElement).dataset.testid, width: n.getBoundingClientRect().width, height: n.getBoundingClientRect().height })));
  for (const target of targets) { expect(target.width, target.id).toBeGreaterThanOrEqual(44); expect(target.height, target.id).toBeGreaterThanOrEqual(44); }
  return { ...r, targets };
}

async function main() {
  await mkdir(output, { recursive: true }); await writeFile(fixturePath, fixture, { flag: 'wx' });
  const server = createServer(async (request, response) => {
    try {
      if (request.url?.startsWith('/assets/')) { const asset = await fetch(metro + request.url); response.statusCode = asset.status; response.setHeader('Content-Type', asset.headers.get('content-type') || 'application/octet-stream'); response.end(Buffer.from(await asset.arrayBuffer())); return; }
      response.setHeader('Content-Type', 'text/html;charset=utf-8'); response.end('<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{margin:0;width:100%;height:100%;overflow:hidden}#root{display:flex;flex-direction:column}</style><div id="root"></div><script src="' + metro + '/tmp/parameter-sources-qa-fixture.tmp.bundle?platform=web&dev=true&hot=false&lazy=false"></script></html>');
    } catch { response.statusCode = 502; response.end('Fixture QA no disponible'); }
  });
  let browser: Browser | undefined, currentPage: Page | undefined;
  const results: unknown[] = [];
  try {
    await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(8110, '127.0.0.1', resolve); });
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    for (const viewport of process.env.PARAMETER_QA_MODE === 'behavior' ? [] : [{ width: 393, height: 852 }, { width: 320, height: 640 }, { width: 320, height: 400 }]) {
      const ctx = await setup(browser, viewport); currentPage = ctx.page;
      try {
        const geometries = [];
        for (const c of cases) {
          const page = ctx.page, prefix = c.kind;
          await invoke(page, 'kind', prefix); await expect(page.getByTestId(prefix + '-history-screen')).toBeVisible();
          await expect(page.getByTestId(prefix + '-latest-value')).toContainText(String(c.value));
          if ('secondary' in c) await expect(page.getByTestId(prefix + '-latest-value')).toContainText('/' + c.secondary);
          await expect(page.getByTestId(prefix + '-source-button')).toContainText('Manual');
          await expect(page.getByTestId(prefix + '-history-month-2026-10')).toBeAttached();
          const hero = await box(page, prefix + '-latest-value'), source = await box(page, prefix + '-source-button'), add = await box(page, prefix + '-add-record');
          await page.screenshot({ path: output + '/' + prefix + '-history-' + viewport.width + 'x' + viewport.height + '.png' });
          expect(hero.right).toBeLessThanOrEqual(viewport.width - 8); expect(hero.scrollWidth).toBeLessThanOrEqual(hero.clientWidth + 1); expect(hero.height).toBeLessThanOrEqual(75);
          await page.getByTestId(prefix + '-add-record').click();
          expect(await page.evaluate(() => (window as any).__parameterQA.snapshot().calls.add.at(-1))).toBe(prefix);
          await page.getByTestId(prefix + '-source-button').click();
          await expect(page.getByTestId(prefix + '-source-choice-saved-Manual')).toBeAttached();
          await expect(page.getByTestId(prefix + '-source-choice-jc-QA-JC-1')).toHaveCount(c.jc ? 1 : 0);
          await expect(page.getByTestId(prefix + '-source-choice-apple-auto')).toHaveCount(c.apple ? 1 : 0);
          const popup = await popupGeometry(page, prefix);
          await page.screenshot({ path: output + '/' + prefix + '-source-' + viewport.width + 'x' + viewport.height + '.png' });
          await page.keyboard.press('Escape'); await expect(page.getByTestId(prefix + '-source-popup')).toHaveCount(0);
          if (prefix === 'steps') {
            await invoke(page, 'choose', { provider: 'saved', source: 'Manual' });
            await page.getByTestId(prefix + '-source-button').click(); await page.getByTestId(prefix + '-source-choice-jc-QA-JC-1').click();
            await invoke(page, 'reading');
            await page.evaluate(() => { const qa = (window as any).__parameterQA; qa.largeSteps(); });
            await expect(page.getByTestId(prefix + '-latest-value')).toContainText('10,000,000');
            const large = await box(page, prefix + '-latest-value'); expect(large.scrollWidth).toBeLessThanOrEqual(large.clientWidth + 1);
            await page.screenshot({ path: output + '/steps-large-' + viewport.width + 'x' + viewport.height + '.png' });
          }
          geometries.push({ kind: prefix, hero, source, add, popup });
        }
        await writeFile(output + '/geometry-' + viewport.width + 'x' + viewport.height + '.json', JSON.stringify(geometries, null, 2));
        const reference = geometries.find(g => g.kind === 'weight')!;
        for (const g of geometries) { expect(Math.abs(g.hero.y - reference.hero.y), g.kind + ' hero position').toBeLessThanOrEqual(1); expect(Math.abs(g.source.y - reference.source.y), g.kind + ' source position').toBeLessThanOrEqual(1); expect(Math.abs(g.add.y - reference.add.y), g.kind + ' footer position').toBeLessThanOrEqual(1); }
        expect(ctx.errors).toEqual([]); expect(ctx.forbidden).toEqual([]);
        results.push({ mode: 'all-parameter-responsive-layout', viewport, geometries, checks: ['all10 source buttons and monthly history', 'same hero/source/footer positions', 'BPsecondary and all units', 'source capability matrix', '44px picker targets', 'Escape closes picker only'], errors: ctx.errors, forbidden: ctx.forbidden });
      } catch (error) { await ctx.page.screenshot({ path: output + '/failure-' + viewport.width + 'x' + viewport.height + '.png' }); throw error; }
      finally { await ctx.context.close(); }
    }
    const advanced = await setup(browser, { width: 393, height: 852 }); currentPage = advanced.page;
    try {
      const page = advanced.page;
      const snap = () => page.evaluate(() => (window as any).__parameterQA.snapshot());
      for (const c of cases.filter(c => c.jc)) {
        const prefix = c.kind;
        await invoke(page, 'kind', prefix);
        await page.getByTestId(prefix + '-source-button').click(); await page.getByTestId(prefix + '-source-choice-jc-QA-JC-1').click();
        await expect(page.getByTestId(prefix + '-source-popup')).toHaveCount(0); await expect(page.getByTestId(prefix + '-latest-value')).toHaveText('Sin lectura');
        const missingSourceY = (await box(page, prefix + '-source-button')).y;
        await expect(page.getByTestId(prefix + '-history-row-saved-' + prefix + '-manual')).toContainText('Manual');
        await invoke(page, 'reading', 'QA-JC-2'); await expect(page.getByTestId(prefix + '-latest-value')).toHaveText('Sin lectura');
        await invoke(page, 'reading'); await expect(page.getByTestId(prefix + '-latest-value')).not.toHaveText('Sin lectura');
        expect(Math.abs((await box(page, prefix + '-source-button')).y - missingSourceY), prefix + ' missing/measured source position').toBeLessThanOrEqual(1);
        await invoke(page, 'deviceId', null); await expect(page.getByTestId(prefix + '-latest-value')).toHaveText('Sin lectura');
        await invoke(page, 'deviceId', 'QA-JC-1'); await expect(page.getByTestId(prefix + '-latest-value')).not.toHaveText('Sin lectura');
        if (prefix === 'sleep') await expect(page.getByTestId(prefix + '-history-screen')).toContainText(/intervalo/i);
        await page.screenshot({ path: output + '/' + prefix + '-jc-current.png' });
      }
      await invoke(page, 'kind', 'weight'); await page.getByTestId('weight-source-button').click();
      await expect(page.getByTestId('weight-source-choice-saved-Báscula inteligente')).toContainText(/ejemplo|ilustrativ|guardad/i);
      await page.getByTestId('weight-source-choice-saved-Báscula inteligente').click(); await expect(page.getByTestId('weight-latest-value')).toContainText('70');
      await expect(page.getByTestId('weight-history-row-saved-weight-example')).toContainText('Báscula inteligente');
      await expect(page.getByTestId('weight-history-row-saved-weight-manual')).toContainText('Manual');
      await invoke(page, 'kind', 'oxygen'); await expect(page.getByTestId('oxygen-source-button')).toContainText('JC Vital');
      await page.getByTestId('oxygen-source-button').click(); await invoke(page, 'failNextSave'); await page.getByTestId('oxygen-source-choice-saved-Manual').click();
      await expect(page.getByTestId('oxygen-source-error')).toBeVisible(); expect((await snap()).selection.provider).toBe('jc-vital-v8');
      await page.getByTestId('oxygen-source-choice-saved-Manual').click(); await expect(page.getByTestId('oxygen-source-popup')).toHaveCount(0); await expect(page.getByTestId('oxygen-latest-value')).toContainText('98');
      await page.getByTestId('oxygen-filters').click(); await page.getByTestId('oxygen-filter-from').fill('2026-11-28'); await page.getByTestId('oxygen-filter-to').fill('2026-12-01'); await page.getByTestId('oxygen-filter-apply').click();
      await expect(page.getByTestId('oxygen-history-row-saved-oxygen-old')).toHaveCount(0); await page.getByTestId('oxygen-filters').click(); await page.getByTestId('oxygen-filter-clear').click(); await expect(page.getByTestId('oxygen-history-row-saved-oxygen-old')).toBeAttached();
      await invoke(page, 'manyDevices'); await page.getByTestId('oxygen-source-button').click(); await popupGeometry(page, 'oxygen'); await page.getByTestId('oxygen-source-choice-jc-QA-MANY-24').scrollIntoViewIfNeeded(); await expect(page.getByTestId('oxygen-source-choice-jc-QA-MANY-24')).toBeInViewport(); await page.getByTestId('oxygen-source-close').click();
      const nativeExpected: Record<string, number> = { 'heart-rate': 123, steps: 1001, sleep: 45.5, 'resting-heart-rate': 61, activity: 87.3 };
      for (const c of cases.filter(c => c.apple)) {
        const prefix = c.kind;
        await invoke(page, 'kind', prefix); await page.getByTestId(prefix + '-source-button').click(); await page.getByTestId(prefix + '-source-choice-apple-com.qa.watch').click();
        await expect(page.getByTestId(prefix + '-latest-value')).toContainText(nativeExpected[prefix].toLocaleString('es-MX'));
        await expect(page.getByTestId(prefix + '-history-row-apple-native-one')).toContainText('Apple Watch QA original');
        await page.getByTestId(prefix + '-source-button').click(); await expect(page.getByTestId(prefix + '-source-choice-apple-com.qa.watch')).toContainText('29 nov'); await page.getByTestId(prefix + '-source-close').click();
        if (prefix === 'steps') {
          await expect(page.getByTestId(prefix + '-history-screen')).toContainText(/diari|del día/i);
          await expect(page.getByTestId(prefix + '-history-next')).toHaveCount(0);
          await invoke(page, 'noSteps'); await expect(page.getByTestId(prefix + '-latest-value')).toHaveText('Sin lectura');
          await expect(page.getByTestId(prefix + '-history-row-apple-native-one')).toContainText('Sin lectura');
        } else {
          if (prefix === 'sleep' || prefix === 'activity') await expect(page.getByTestId(prefix + '-history-screen')).toContainText(/intervalo/i);
          await page.getByTestId(prefix + '-history-next').scrollIntoViewIfNeeded(); await page.getByTestId(prefix + '-history-next').click(); await expect(page.getByTestId(prefix + '-history-row-apple-native-page2')).toBeVisible(); await expect(page.getByTestId(prefix + '-latest-value')).toContainText(nativeExpected[prefix].toLocaleString('es-MX'));
          await page.getByTestId(prefix + '-history-previous').click();
        }
      }
      await invoke(page, 'kind', 'heart-rate'); await invoke(page, 'holdOther'); await page.getByTestId('heart-rate-source-button').click(); await page.getByTestId('heart-rate-source-choice-apple-com.qa.other').click(); await expect(page.getByTestId('heart-rate-latest-value')).toHaveText('Sin lectura'); await invoke(page, 'releaseOther'); await expect(page.getByTestId('heart-rate-latest-value')).toHaveText('Sin lectura');
      const lastNativeRead = (await snap()).calls.reads.at(-1); expect(lastNativeRead.source.bundleIdentifier).toBe('com.qa.other');
      await invoke(page, 'nativeActive', false); const countBeforeInactive = (await snap()).calls.reads.length; await page.getByTestId('heart-rate-source-button').click(); await expect(page.getByTestId('heart-rate-source-choice-apple-com.qa.other')).toBeAttached(); await page.getByTestId('heart-rate-source-close').click(); expect((await snap()).calls.reads.length).toBe(countBeforeInactive);
      expect(advanced.errors).toEqual([]); expect(advanced.forbidden).toEqual([]);
      results.push({ mode: 'shared-source-and-native-query-behavior', checks: ['all5 JCcompatible kinds require exact active device identity', 'device selection never replaces original source names', 'illustrative saved origins labeled', 'per-kind choices independent', 'async source-save error/retry', 'old saved history and clear', '25 linked sources scroll', 'all5 Applecategories queried with exact source', 'steps daily total and absent value never zero', 'sleep/activity last interval', 'first-page hero retained when paging', 'pending/empty source never stale', 'inactive native source retained without query'], errors: advanced.errors, forbidden: advanced.forbidden });
    } finally { await advanced.context.close(); }
    const real = await setup(browser, { width: 393, height: 852 }, true); currentPage = real.page;
    try {
      const page = real.page;
      const snapshot = () => page.evaluate(() => (window as any).__parameterRealQA.snapshot());
      const stored = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);
      const healthIds: Record<string, string> = { steps: 'HKQuantityTypeIdentifierStepCount', sleep: 'HKCategoryTypeIdentifierSleepAnalysis', 'resting-heart-rate': 'HKQuantityTypeIdentifierRestingHeartRate', activity: 'HKQuantityTypeIdentifierActiveEnergyBurned' };
      const rowId = (kind: string) => healthIds[kind] ? 'apple-health-row-' + healthIds[kind] : 'body-row-' + kind;
      const back = async () => { await page.getByTestId('archive-detail-back').click(); await expect(page.getByTestId('body-parameters-screen')).toBeVisible(); };
      const open = async (kind: string) => { await page.getByTestId(rowId(kind)).scrollIntoViewIfNeeded(); await page.getByTestId(rowId(kind)).click(); await expect(page.getByTestId(kind + '-history-screen')).toBeVisible(); };
      const choose = async (kind: string, choice: string) => { await page.getByTestId(kind + '-source-button').click(); await page.getByTestId(kind + '-source-choice-' + choice).click(); await expect(page.getByTestId(kind + '-source-popup')).toHaveCount(0); };
      await expect.poll(async () => (await snapshot()).ready).toBe(true);
      await page.getByTestId('body-tab-favorites').click(); for (const c of cases) await expect(page.getByTestId(rowId(c.kind))).toHaveCount(0); await page.getByTestId('body-tab-all').click();
      for (const c of cases) { await open(c.kind); await expect(page.getByTestId(c.kind + '-add-record')).toBeVisible(); await expect(page.getByTestId('apple-health-history-screen')).toHaveCount(0); await expect(page.getByTestId('jc-vital-popup')).toHaveCount(0); await back(); }
      await open('heart-rate'); await expect(page.getByTestId('heart-rate-latest-value')).toHaveText('Sin lectura'); await expect(page.getByTestId('heart-rate-source-button')).toContainText('JC Vital'); await choose('heart-rate', 'saved-Manual'); await expect(page.getByTestId('heart-rate-latest-value')).toContainText('64'); await back();
      await open('oxygen'); await choose('oxygen', 'jc-QA-JC-1'); await expect(page.getByTestId('oxygen-latest-value')).toHaveText('Sin lectura'); await page.getByTestId('oxygen-favorite').click(); await back(); await page.getByTestId('body-tab-favorites').click(); await expect(page.getByTestId('body-row-oxygen')).toBeVisible(); await expect(page.getByTestId('body-row-oxygen')).not.toContainText('98'); await expect(page.getByTestId('body-row-weight')).toHaveCount(0); await page.getByTestId('body-tab-all').click();
      await open('weight'); await choose('weight', 'saved-Manual'); await back(); await open('temperature'); await choose('temperature', 'saved-Manual'); await back();
      const expectedSources = { 'heart-rate': { provider: 'saved', source: 'Manual' }, oxygen: { provider: 'jc-vital-v8', deviceId: 'QA-JC-1' }, weight: { provider: 'saved', source: 'Manual' }, temperature: { provider: 'saved', source: 'Manual' } };
      await expect.poll(async () => (await stored()).parameterSources).toEqual(expectedSources); expect((await stored()).family.profiles['qa-param-owner'].parameterSources).toEqual(expectedSources); expect((await stored()).records).toHaveLength(10);
      await page.reload(); await expect(page.getByTestId('body-parameters-screen')).toBeVisible({ timeout: 90000 }); await expect(page.getByTestId('body-row-oxygen')).not.toContainText('98'); await page.getByTestId('body-tab-favorites').click(); await expect(page.getByTestId('body-row-oxygen')).toBeVisible(); await page.getByTestId('body-tab-all').click();
      await open('oxygen'); await page.getByTestId('oxygen-source-button').click(); await page.evaluate(() => { (window as any).__failParameterSourceWrites = 1; }); await page.getByTestId('oxygen-source-choice-saved-Manual').click(); await expect(page.getByTestId('oxygen-source-error')).toBeVisible(); await expect.poll(async () => (await snapshot()).sources).toEqual(expectedSources); expect((await stored()).parameterSources).toEqual(expectedSources); await page.screenshot({ path: output + '/real-slot-rollback.png' }); await page.getByTestId('oxygen-source-choice-saved-Manual').click(); await expect(page.getByTestId('oxygen-source-popup')).toHaveCount(0); await expect(page.getByTestId('oxygen-latest-value')).toContainText('98'); await choose('oxygen', 'jc-QA-JC-1'); await back();
      let count = 10;
      for (const c of cases) {
        await open(c.kind); await page.getByTestId(c.kind + '-add-record').click(); await expect(page.getByTestId('body-entry-popup')).toBeVisible(); await expect(page.getByTestId('body-entry-parameter')).toContainText(c.label); await page.getByTestId('body-form-value').fill(String(c.next)); if ('secondary' in c) await page.getByTestId('body-form-secondary').fill(String(c.secondary)); await page.getByTestId('body-form-time').fill('08:02'); await page.getByTestId('body-form-save').click(); await expect(page.getByTestId('body-entry-popup')).toHaveCount(0); await expect.poll(async () => (await stored()).records.length).toBe(++count); if (c.kind === 'oxygen') await expect(page.getByTestId(c.kind + '-latest-value')).toHaveText('Sin lectura'); else await expect(page.getByTestId(c.kind + '-latest-value')).toContainText(c.next.toLocaleString('es-MX')); await back();
      }
      await page.screenshot({ path: output + '/real-all-parameters.png' });
      await page.evaluate(() => (window as any).__parameterRealQA.profile(true)); await expect.poll(async () => (await snapshot()).profileId).toBe('qa-param-child'); expect((await snapshot()).sources).toBeUndefined(); await open('oxygen'); await expect(page.getByTestId('oxygen-source-button')).toContainText('Manual'); await page.getByTestId('oxygen-source-button').click(); await expect(page.getByTestId('oxygen-source-choice-jc-QA-JC-1')).toHaveCount(0); await page.getByTestId('oxygen-source-choice-saved-Manual').click(); await back(); await page.evaluate(() => (window as any).__parameterRealQA.profile(false)); await expect.poll(async () => (await snapshot()).profileId).toBe('qa-param-owner'); expect((await snapshot()).sources).toEqual(expectedSources); expect((await snapshot()).records).toHaveLength(20); await open('oxygen'); await expect(page.getByTestId('oxygen-latest-value')).toHaveText('Sin lectura'); await back();
      expect(real.errors).toEqual([]); expect(real.forbidden).toEqual([]);
      results.push({ mode: 'real-body-profile-store', checks: ['all10 rows open same history instead of legacy Health/JC popup', 'legacyHR source honored then overridden independently', 'source maps persist to active/family profiles and reload', 'Favorites1 retains selected native source without saved fallback', 'source failure restores one slot and siblings remain', 'all10 manual capture flows save as Manual while preserving selected device', 'family profile source/device isolation and return'], errors: real.errors, forbidden: real.forbidden });
    } finally { await real.context.close(); }
    const filtered = await setup(browser, { width: 393, height: 852 }, true, true, true); currentPage = filtered.page;
    try {
      const page = filtered.page;
      await expect(page.getByTestId('apple-health-row-HKQuantityTypeIdentifierRestingHeartRate')).toHaveCount(0); await expect(page.getByTestId('apple-health-row-HKQuantityTypeIdentifierActiveEnergyBurned')).toHaveCount(0);
      await expect(page.getByTestId('body-row-weight')).toContainText('68.4'); await expect(page.getByTestId('body-row-weight')).toContainText('Manual');
      await page.getByTestId('body-list-filters').click(); await page.getByTestId('body-filter-source').click(); await page.getByTestId('body-filter-source-smart-scale').click(); await page.getByTestId('body-filters-apply').click();
      await expect(page.getByTestId('body-row-weight')).toContainText('68.6'); await expect(page.getByTestId('body-row-weight')).toContainText('Báscula inteligente');
      for (const c of cases.filter(c => c.kind !== 'weight')) {
        const category = { steps: 'HKQuantityTypeIdentifierStepCount', sleep: 'HKCategoryTypeIdentifierSleepAnalysis', 'resting-heart-rate': 'HKQuantityTypeIdentifierRestingHeartRate', activity: 'HKQuantityTypeIdentifierActiveEnergyBurned' }[c.kind as 'steps'];
        await expect(page.getByTestId(category ? 'apple-health-row-' + category : 'body-row-' + c.kind)).toHaveCount(0);
      }
      const pref = await page.evaluate(() => (window as any).__parameterRealQA.snapshot()); expect(pref.sources).toBeUndefined(); expect(pref.legacy).toEqual({ provider: 'jc-vital-v8', deviceId: 'QA-JC-2' });
      await page.screenshot({ path: output + '/real-overview-filter.png' }); await page.getByTestId('body-list-clear-filters').click(); await expect(page.getByTestId('body-row-weight')).toContainText('68.4'); await expect(page.getByTestId('body-row-weight')).toContainText('Manual');
      await page.getByTestId('body-tab-favorites').click(); await expect(page.locator('[data-testid^="body-row-"]')).toHaveCount(0); await expect(page.locator('[data-testid^="apple-health-row-"]')).toHaveCount(0);
      expect(filtered.errors).toEqual([]); expect(filtered.forbidden).toEqual([]);
      results.push({ mode: 'overview-filter-and-hidden-categories', checks: ['dormant optional categories stay hidden', 'saved-source filters find older matching origin independent of live source', 'excluded native categories do not leak fallback rows', 'clear restores manual source without mutating preferences', 'Favorites0 has zero saved or Apple category rows'], errors: filtered.errors, forbidden: filtered.forbidden });
    } finally { await filtered.context.close(); }
    await writeFile(output + '/result.json', JSON.stringify({ result: 'PASS', checkedAt: new Date().toISOString(), results, scope: 'Actual shared parameter component with synthetic injected services. No Bluetooth, SDK, native iOS execution or remote service contacted.' }, null, 2));
    console.log('PASS generalized parameter UI: ' + results.length + ' scenarios.');
  } catch (error) { await writeFile(output + '/failure.txt', String(error)); await currentPage?.screenshot({ path: output + '/failure.png' }).catch(() => {}); throw error; }
  finally { await browser?.close(); server.closeAllConnections(); if (server.listening) await new Promise<void>(resolve => server.close(() => resolve())); await unlink(fixturePath).catch(() => {}); }
}
void main();
