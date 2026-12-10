import { chromium, expect } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';

// Actual components with explicitly synthetic, injected source data. Web cannot
// read HealthKit. This verifies presentation and callbacks, not iPhone access.
const metro = 'http://127.0.0.1:8123';
const origin = 'http://127.0.0.1:8122';
const fixturePath = 'scripts/apple-health-sources-fixture.tmp.tsx';
const fixture = `import React, { useState } from 'react';
import { AppRegistry, Pressable, ScrollView, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AppleHealthSourcePicker from '../src/components/AppleHealthSourcePicker';
import AppleHealthOptionsPopup from '../src/components/AppleHealthOptionsPopup';
import { AppleHealthReadingsList } from '../src/components/AppleHealthLiveReadings';
const HEART='HKQuantityTypeIdentifierHeartRate', STEPS='HKQuantityTypeIdentifierStepCount';
const params=new URLSearchParams(location.search);
Object.defineProperty(Constants,'executionEnvironment',{value:'storeClient',configurable:true});
const fixtures=[{name:'Apple Watch de prueba',bundleIdentifier:'test.watch'},{name:'App de prueba',bundleIdentifier:'test.app'}];
let attempts=0;
const loadSources=async()=>{
 attempts++;
 if(params.has('slow')&&attempts===1) await new Promise(resolve=>{globalThis.__releaseSources=resolve;});
 if(params.has('retry')&&attempts===1) throw new Error('Error sintético');
 return params.has('empty')?[]:fixtures;
};
const original={[HEART]:fixtures[0],[STEPS]:fixtures[1]};
function Fixture(){
 const [open,setOpen]=useState(true),[category,setCategory]=useState(HEART);
 const [draft,setDraft]=useState(original),[saved,setSaved]=useState(original);
 const [options,setOptions]=useState(true),[selected,setSelected]=useState([HEART,STEPS]);
 if(params.has('options')) return <SafeAreaProvider><View style={{flex:1}}><Text>Fixture sintética: entorno Expo Go, sin acceso a Salud.</Text>{options?<AppleHealthOptionsPopup selected={selected} onSelectedChange={setSelected} requested={[HEART,STEPS]} sources={saved} onClose={()=>setOptions(false)}/>:<Text testID='fixture-options-closed'>Opciones cerradas</Text>}</View></SafeAreaProvider>;
 return <SafeAreaProvider><View style={{flex:1,backgroundColor:'#EDF3F8',padding:16}}>
 <Text style={{color:'#082441',fontSize:12,marginBottom:8}}>Fixture sintética; no consulta Salud ni equipos.</Text>
 {open?<View testID='fixture-source-card' style={{maxWidth:350,width:'100%',alignSelf:'center',flexShrink:1,backgroundColor:'white',borderRadius:16,padding:16}}><ScrollView>
 <AppleHealthSourcePicker categoryId={category} label={category===HEART?'Frecuencia cardiaca':'Pasos'} selected={draft[category]} requested={true} loadSources={loadSources} onBack={()=>setOpen(false)} onSelect={source=>{setDraft(current=>{const next={...current};if(source)next[category]=source;else delete next[category];return next;});setOpen(false);}}/>
 </ScrollView></View>:<ScrollView testID='fixture-parameter-summary'>
 <AppleHealthReadingsList selected={[HEART,STEPS]} sources={draft} loading={false} failed={false} readings={[{id:HEART,value:63,source:'Apple Watch de prueba'},{id:STEPS,sourceUnavailable:true}]}/>
 <Pressable testID='fixture-open-heart' onPress={()=>{setCategory(HEART);setOpen(true);}}><Text>Abrir fuente cardiaca</Text></Pressable>
 <Pressable testID='fixture-open-steps' onPress={()=>{setCategory(STEPS);setOpen(true);}}><Text>Abrir fuente de pasos</Text></Pressable>
 <Pressable testID='fixture-confirm' onPress={()=>setSaved(draft)}><Text>Confirmar fixture</Text></Pressable>
 <Pressable testID='fixture-cancel' onPress={()=>setDraft(saved)}><Text>Cancelar fixture</Text></Pressable>
 <Text testID='fixture-saved'>{JSON.stringify(saved)}</Text>
 </ScrollView>}
 </View></SafeAreaProvider>;
}
AppRegistry.registerComponent('AppleHealthSourcesFixture',()=>Fixture);
AppRegistry.runApplication('AppleHealthSourcesFixture',{rootTag:document.getElementById('root')});
`;

async function main() {
  const status = await fetch(`${metro}/status`, { signal: AbortSignal.timeout(5000) });
  if (!status.ok || !(await status.text()).includes('packager-status:running')) throw new Error('Metro 8123 no está disponible en este entorno.');
  await mkdir('test-results', { recursive: true });
  await writeFile(fixturePath, fixture, { flag: 'wx' });
  const server = createServer(async (request, response) => {
    try {
      if (request.url?.startsWith('/assets/')) {
        const asset = await fetch(`${metro}${request.url}`);
        response.statusCode = asset.status;
        response.setHeader('Content-Type', asset.headers.get('content-type') || 'application/octet-stream');
        response.end(Buffer.from(await asset.arrayBuffer()));
        return;
      }
      response.setHeader('Content-Type', 'text/html; charset=utf-8');
      response.end(`<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{margin:0;width:100%;height:100%;overflow:hidden}#root{display:flex;flex-direction:column}</style><div id="root"></div><script src="${metro}/scripts/apple-health-sources-fixture.tmp.bundle?platform=web&dev=true&hot=false&lazy=false"></script></html>`);
    } catch {
      response.statusCode = 502;
      response.end('No se pudo cargar el recurso local de prueba.');
    }
  });
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  let currentPage: Awaited<ReturnType<NonNullable<typeof browser>['newPage']>> | undefined;
  const errors: string[] = [];
  let assertions = 0;
  try {
    await new Promise<void>(resolve => server.listen(8122, '127.0.0.1', resolve));
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    for (const viewport of [{ width: 320, height: 640 }, { width: 390, height: 844 }]) {
      const page = await browser.newPage({ viewport });
      currentPage = page;
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/*', route => ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
      await page.goto(`${origin}?slow`);
      await expect(page.getByText(/Consultando fuentes/)).toBeVisible({ timeout: 15000 });
      await page.evaluate(() => (globalThis as typeof globalThis & { __releaseSources: () => void }).__releaseSources());
      const watch = page.getByTestId('apple-health-source-test.watch');
      const app = page.getByTestId('apple-health-source-test.app');
      await expect(watch).toHaveAttribute('aria-checked', 'true');
      await expect(app).toHaveAttribute('aria-checked', 'false');
      const bounds = (await page.getByTestId('fixture-source-card').boundingBox())!;
      expect(bounds.x).toBeGreaterThanOrEqual(15);
      expect(bounds.y).toBeGreaterThanOrEqual(15);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width - 15);
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height - 15);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
      await page.screenshot({ path: `test-results/apple-health-sources-${viewport.width}.png` });
      await app.click();
      await expect(page.getByTestId('apple-health-source-picker')).toHaveCount(0);
      const heartRow = page.getByTestId('apple-health-row-HKQuantityTypeIdentifierHeartRate');
      const stepsRow = page.getByTestId('apple-health-row-HKQuantityTypeIdentifierStepCount');
      await expect(heartRow).toContainText('App de prueba');
      await expect(heartRow).toContainText('63');
      await expect(stepsRow).toContainText('Fuente no disponible');
      await expect(page.getByTestId('apple-health-row-HKQuantityTypeIdentifierStepCount-source')).toHaveText('Sin medición');
      await expect(stepsRow).toHaveAttribute('aria-label', /fuente seleccionada: App de prueba/);
      await page.getByTestId('fixture-cancel').click();
      await expect(heartRow).toContainText('Apple Watch de prueba');
      await page.getByTestId('fixture-open-steps').click();
      await expect(app).toHaveAttribute('aria-checked', 'true');
      await watch.click();
      await expect(page.getByTestId('apple-health-row-HKQuantityTypeIdentifierStepCount-source')).toHaveText('Sin medición');
      await expect(stepsRow).toHaveAttribute('aria-label', /fuente seleccionada: Apple Watch de prueba/);
      await expect(heartRow).toContainText('Apple Watch de prueba');
      await page.getByTestId('fixture-confirm').click();
      await page.getByTestId('fixture-open-heart').click();
      await page.getByTestId('apple-health-source-automatic').click();
      await expect(heartRow).toContainText('Apple Watch de prueba'); // Reading provenance remains visible in automatic mode.
      await page.getByTestId('fixture-cancel').click();
      await page.getByTestId('fixture-open-heart').click();
      await expect(watch).toHaveAttribute('aria-checked', 'true');
      await page.getByTestId('apple-health-source-back').click();
      await expect(page.getByTestId('fixture-parameter-summary')).toBeVisible();
      await page.screenshot({ path: `test-results/apple-health-source-rows-${viewport.width}.png` });
      assertions += 21;

      await page.goto(`${origin}?empty`);
      await expect(page.getByTestId('apple-health-source-empty')).toBeVisible();
      await expect(page.getByText('Se conservará hasta que elijas otra', { exact: false })).toBeVisible();
      await expect(page.getByTestId('apple-health-source-automatic')).toBeVisible();
      await page.goto(`${origin}?retry`);
      await expect(page.getByTestId('apple-health-source-retry')).toBeVisible();
      await page.getByTestId('apple-health-source-retry').click();
      await expect(page.getByTestId('apple-health-source-test.watch')).toBeVisible();
      await expect(page.getByTestId('apple-health-source-retry')).toHaveCount(0);
      assertions += 6;

      await page.goto(`${origin}?options`);
      const options = page.getByTestId('apple-health-options-popup');
      await expect(options).toBeVisible();
      const save = page.getByTestId('apple-health-connect');
      await expect(save).toHaveAttribute('aria-disabled', 'true');
      await page.getByTestId('apple-health-source-open-HKQuantityTypeIdentifierHeartRate').click();
      await expect(page.getByTestId('apple-health-source-picker')).toBeVisible();
      await expect(page.getByRole('alert')).toContainText('Expo Go no permite leerlas');
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('apple-health-source-picker')).toHaveCount(0);
      await expect(options).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('fixture-options-closed')).toBeVisible();
      assertions += 7;
      await page.close();
    }
    expect(errors).toEqual([]);
    const result = { passed: true, assertions, viewports: ['320x640', '390x844'], nativeHealthKitTested: false, sourceData: 'synthetic', network: 'loopback only', errors };
    await writeFile('test-results/apple-health-sources-result.json', JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
  } catch (error) {
    if (currentPage && !currentPage.isClosed()) {
      await currentPage.screenshot({ path: 'test-results/apple-health-sources-failure.png' });
      console.log(JSON.stringify({ fixtureErrors: errors, text: (await currentPage.locator('body').innerText()).slice(0, 1800) }));
    }
    throw error;
  } finally {
    await browser?.close();
    await new Promise<void>(resolve => server.close(() => resolve()));
    // Only remove this script's own fixture after confirming ownership.
    if (await readFile(fixturePath, 'utf8').then(value => value === fixture).catch(() => false)) await unlink(fixturePath);
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
