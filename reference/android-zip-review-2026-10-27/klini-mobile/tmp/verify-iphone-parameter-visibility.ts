import { chromium, expect, type Browser, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { captureProfile } from '../src/domain/family';
import { STORAGE_KEY, validateAppState } from '../src/domain/reducer';

const metro = 'http://127.0.0.1:8105';
const origin = 'http://127.0.0.1:8106';
const output = 'test-results/iphone-parameter-visibility';
const fixturePath = 'tmp/iphone-parameter-visibility-fixture.tmp.tsx';
const heart = 'HKQuantityTypeIdentifierHeartRate', steps = 'HKQuantityTypeIdentifierStepCount', sleep = 'HKCategoryTypeIdentifierSleepAnalysis';
const rowIds = ['body-row-heart-rate', `apple-health-row-${steps}`, `apple-health-row-${sleep}`, 'body-row-weight', 'body-row-blood-pressure', 'body-row-glucose', 'body-row-oxygen', 'body-row-temperature'];
const fixture = `import React from 'react';
import { AppRegistry, AppState, Platform, ScrollView, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import BodyParametersScreen from '../src/screens/BodyParametersScreen';
import { AppProvider } from '../src/state/store';
import { AppleHealthReadingsList } from '../src/components/AppleHealthLiveReadings';
import BodyParameterListRow from '../src/components/BodyParameterListRow';
import { bodyParameterDefinition, listBodyParameters, formatBodyParameterValue } from '../src/domain/bodyParameters';
import { createDemoState } from '../src/domain/seed';
const params = new URLSearchParams(location.search);
const platform = params.get('platform') || 'web';
Object.defineProperty(Platform, 'OS', {value:platform,configurable:true});
Object.defineProperty(AppState, 'currentState', {value:'active',configurable:true});
Object.defineProperty(Constants, 'executionEnvironment', {value:params.has('go')?'storeClient':'standalone',configurable:true});
const categories=['${heart}','${steps}','${sleep}'];
function Fixture(){
 if(params.has('presenter')) return <SafeAreaProvider><ScrollView testID='synthetic-presenter' style={{flex:1}} contentContainerStyle={{padding:20}}><Text>Lecturas exclusivamente sintéticas QA; sin HealthKit.</Text><AppleHealthReadingsList selected={categories} loading={false} failed={false} onOpenHistory={()=>{}} readings={[
 {id:'${heart}',value:61,source:'Reloj sintético QA',end:'2026-11-30T17:00:00Z'},
 {id:'${steps}',value:4321,source:'Apple Salud · sintético QA',updated:'2026-11-30T18:00:00Z'},
 {id:'${sleep}',value:41.5,source:'Reloj sintético QA',end:'2026-11-30T15:00:00Z',stage:'Sueño profundo'},
 ]}/>{listBodyParameters('patient-sofia',createDemoState().records).filter(row=>row.kind!=='heart-rate').map(row=><BodyParameterListRow key={row.kind} testID={'synthetic-manual-'+row.kind} label={bodyParameterDefinition(row.kind).label} icon={bodyParameterDefinition(row.kind).icon} value={formatBodyParameterValue(row)} unit={row.unit} source='Registro sintético QA' sourceIcon='pencil-outline' onPress={()=>{}}/>)}</ScrollView></SafeAreaProvider>;
 return <SafeAreaProvider><AppProvider><BodyParametersScreen onClose={()=>{}}/></AppProvider></SafeAreaProvider>;
}
AppRegistry.registerComponent('ParameterVisibilityQA',()=>Fixture);
AppRegistry.runApplication('ParameterVisibilityQA',{rootTag:document.getElementById('root')});`;

function state(imported = false, child = false) {
  const value = createDemoState(new Date('2026-11-30T12:00:00-06:00'));
  value.records = [];
  value.medicationReminderDemoVersion = 1;
  value.settings.appleHealth = { ownerId: value.profile.id, enabled: imported, selected: imported ? [heart, steps, sleep] : [], requested: imported ? [heart, steps, sleep] : [] };
  const owner = captureProfile(value, 'Perfil principal');
  if (child) {
    const family = { ...owner, kind: 'Niño', profile: { ...value.profile, id: 'qa-parameter-child', name: 'Familiar sintético QA' }, records: [], medications: [], appointments: [], policies: [], claims: [], messages: [], favorites: [] };
    value.family = { ownerId: owner.profile.id, profiles: { [owner.profile.id]: owner, [family.profile.id]: family } };
    value.profile = family.profile; value.records = []; value.medications = []; value.appointments = []; value.policies = []; value.claims = []; value.messages = []; value.favorites = [];
  } else value.family = { ownerId: value.profile.id, profiles: { [value.profile.id]: owner } };
  expect(validateAppState(value)).toBe(true);
  return value;
}

async function setup(browser: Browser, viewport: {width:number;height:number}, path: string, initial = state()) {
  const context = await browser.newContext({viewport,timezoneId:'America/Mexico_City',reducedMotion:'reduce'});
  const errors: string[] = [], forbidden: string[] = [];
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (![metro,origin].includes(url.origin) || request.method() !== 'GET') { forbidden.push(`${request.method()} ${url.origin}${url.pathname}`); await route.abort(); }
    else await route.continue();
  });
  await context.addInitScript(({value,key}) => localStorage.setItem(key,JSON.stringify(value)),{value:initial,key:STORAGE_KEY});
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  console.log('Loading fixture',path,viewport);
  await page.goto(origin + path);
  await expect(page.getByTestId(path.includes('presenter') ? 'synthetic-presenter' : 'body-parameters-screen')).toBeVisible({timeout:90000});
  await page.evaluate(()=>document.fonts.ready);
  return {context,page,errors,forbidden};
}
async function snapshot(page: Page) { return page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),STORAGE_KEY); }
async function allRows(page: Page) {
  const found = await page.locator('[data-testid][role="button"]').evaluateAll(nodes => nodes.map(node=>node.getAttribute('data-testid')).filter(name=>name?.startsWith('body-row-')||name?.startsWith('apple-health-row-')));
  expect(found).toEqual(rowIds);
  await expect(page.getByTestId('body-row-heart-rate')).toContainText('72');
  for (const category of [steps,sleep]) {
    await expect(page.getByTestId(`apple-health-row-${category}-value`)).toHaveText('—');
    await expect(page.getByTestId(`apple-health-row-${category}-source`)).toHaveText('Sin medición');
    await expect(page.getByTestId(`apple-health-row-${category}-date`)).toHaveCount(0);
    await expect(page.getByTestId(`apple-health-row-${category}`)).toHaveAttribute('aria-label', /Disponible en iPhone/);
  }
  await expect(page.getByTestId(`apple-health-row-${heart}`)).toHaveCount(0);
  const preferences = (await snapshot(page)).settings.appleHealth;
  await page.getByTestId('linked-devices-open').click();
  const toggle = page.getByTestId('apple-health-toggle').locator('input');
  await expect(toggle).toBeEnabled();
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await expect(page.getByTestId('apple-health-options-popup')).toBeVisible();
  await page.getByTestId('apple-health-options-info').click();
  await expect(page.getByTestId('apple-health-availability')).toContainText('Expo Go');
  await page.getByTestId('apple-health-about-back').click();
  await expect(page.getByTestId('apple-health-connect')).toBeEnabled();
  await page.getByTestId('apple-health-options-close').click();
  await expect(toggle).not.toBeChecked();
  expect((await snapshot(page)).settings.appleHealth).toEqual(preferences);
  await page.getByTestId('linked-devices-close').click();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);
}

async function main() {
  await mkdir(output,{recursive:true});
  await writeFile(fixturePath,fixture,{flag:'wx'});
  const server = createServer(async (request,response) => {
    try {
      if (request.url?.startsWith('/assets/')) {
        const asset = await fetch(metro+request.url); response.statusCode=asset.status; response.setHeader('Content-Type',asset.headers.get('content-type')||'application/octet-stream'); response.end(Buffer.from(await asset.arrayBuffer())); return;
      }
      response.setHeader('Content-Type','text/html;charset=utf-8');
      response.end(`<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{margin:0;width:100%;height:100%;overflow:hidden}#root{display:flex;flex-direction:column}</style><div id="root"></div><script src="${metro}/tmp/iphone-parameter-visibility-fixture.tmp.bundle?platform=web&dev=true&hot=false&lazy=false"></script></html>`);
    } catch { response.statusCode=502; response.end('Fixture local indisponible'); }
  });
  let browser: Browser | undefined;
  const results: unknown[] = [];
  try {
    await new Promise<void>(resolve=>server.listen(8106,'127.0.0.1',resolve));
    console.log('Launching isolated browser');
    browser = await chromium.launch({channel:'chrome',headless:true});
    console.log('Browser ready');
    for (const viewport of [{width:393,height:852},{width:320,height:640},{width:320,height:400}]) {
      const {context,page,errors,forbidden} = await setup(browser,viewport,'?platform=web');
      try {
        await allRows(page);
        const before = await snapshot(page);
        await page.screenshot({path:`${output}/overview-${viewport.width}x${viewport.height}.png`});
        await page.getByTestId(`apple-health-row-${steps}`).click();
        await expect(page.getByTestId('apple-health-info-popup')).toBeVisible();
        await expect(page.getByTestId('apple-health-info-popup')).toContainText('No funciona en Android, web ni Expo Go');
        await page.getByTestId('apple-health-info-close').click();
        await page.getByTestId('body-tab-favorites').click();
        await expect(page.getByTestId('apple-health-pinned-readings')).toHaveCount(0);
        await expect(page.locator('[data-testid^="body-row-"][role="button"]')).toHaveCount(0);
        await page.getByTestId('body-tab-all').click();
        await page.getByTestId('body-list-filters').click();
        await page.getByTestId('body-filter-source').click();
        await page.getByTestId('body-filter-source-manual').click();
        await page.getByTestId('body-filters-apply').click();
        await expect(page.getByTestId('apple-health-pinned-readings')).toHaveCount(0);
        await expect(page.locator('[data-testid^="body-row-"][role="button"]')).toHaveCount(3);
        await page.getByTestId('body-list-clear-filters').click();
        await allRows(page);
        await page.getByTestId('body-row-temperature').scrollIntoViewIfNeeded();
        await expect(page.getByTestId('body-row-temperature')).toBeInViewport();
        await page.screenshot({path:`${output}/bottom-${viewport.width}x${viewport.height}.png`});
        expect(await snapshot(page)).toEqual(before);
        expect(errors).toEqual([]); expect(forbidden).toEqual([]);
        results.push({viewport,checks:['Eight rows in reference order with honest unavailable placeholders','Apple Salud disabled; row opens availability information without permissions','Favorites and active source filter omit fixed Health-only rows','Every row remains reachable without horizontal overflow; no persistence or external traffic'],errors,forbidden});
      } catch (error) { await page.screenshot({path:`${output}/failure-${viewport.width}x${viewport.height}.png`}); throw error; }
      finally { await context.close(); }
    }
    for (const runtime of ['platform=android','platform=ios&go','platform=web']) {
      const {context,page,errors,forbidden} = await setup(browser,{width:393,height:852},'?'+runtime,state(true));
      try { await allRows(page); const before=await snapshot(page); await page.getByTestId(`apple-health-row-${sleep}`).click(); await expect(page.getByTestId('apple-health-info-popup')).toBeVisible(); await page.getByTestId('apple-health-info-close').click(); expect((await snapshot(page)).settings.appleHealth).toEqual(before.settings.appleHealth); expect(errors).toEqual([]); expect(forbidden).toEqual([]); results.push({runtime,importedEnabledDoesNotActivateUnsupportedRuntime:true,errors,forbidden}); }
      finally { await context.close(); }
    }
    {
      const {context,page,errors,forbidden}=await setup(browser,{width:393,height:852},'?platform=web',state(true,true));
      try { await expect(page.getByTestId('apple-health-pinned-readings')).toHaveCount(0); await expect(page.locator('[data-testid^="body-row-"][role="button"]')).toHaveCount(0); expect(errors).toEqual([]); expect(forbidden).toEqual([]); results.push({familyScopeDoesNotExposeOwnerHealthRows:true,errors,forbidden}); }
      finally { await context.close(); }
    }
    {
      const {context,page,errors,forbidden}=await setup(browser,{width:393,height:852},'?presenter&platform=web');
      try { await expect(page.getByTestId(`apple-health-row-${heart}-value`)).toHaveText('61 lpm'); await expect(page.getByTestId(`apple-health-row-${steps}-value`)).toContainText('4,321'); await expect(page.getByTestId(`apple-health-row-${steps}-date`)).toContainText('Hoy · total diario'); await expect(page.getByTestId(`apple-health-row-${sleep}-date`)).toContainText('Último intervalo'); await expect(page.getByTestId(`apple-health-row-${sleep}-date`)).toContainText('Sueño profundo'); await expect(page.locator('[data-testid^="synthetic-manual-"][role="button"]')).toHaveCount(5); await page.screenshot({path:`${output}/synthetic-live-presenter.png`}); expect(errors).toEqual([]); expect(forbidden).toEqual([]); results.push({syntheticLivePresenter:'Three supplied Health readings and five local rows retain daily steps and last sleep interval semantics; no HealthKit query',errors,forbidden}); }
      finally { await context.close(); }
    }
    await writeFile(`${output}/result.json`,JSON.stringify({result:'PASS',testedAt:new Date().toISOString(),results,scope:'Synthetic web rendering, including Android/Expo Go runtime guards emulated via public Platform/Constants metadata; not native HealthKit access. No user state, permissions, external API or writes from interactions.'},null,2));
    console.log(`PASS ${results.length} parameter visibility scenarios`);
  } catch(error) { console.error(error); throw error; }
  finally { await browser?.close(); server.closeAllConnections(); await new Promise<void>(resolve=>server.close(()=>resolve())); await unlink(fixturePath); }
}
void main();
