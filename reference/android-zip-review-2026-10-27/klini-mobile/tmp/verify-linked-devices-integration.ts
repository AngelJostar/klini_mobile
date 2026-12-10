import { chromium, expect, type Browser, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { captureProfile } from '../src/domain/family';
import { STORAGE_KEY, validateAppState } from '../src/domain/reducer';
import type { AppState } from '../src/domain/types';

const metro = 'http://127.0.0.1:8096', origin = 'http://127.0.0.1:8108';
const output = 'test-results/linked-devices-integration', fixturePath = 'tmp/linked-devices-integration-fixture.tmp.tsx';
const owner = 'qa-linked-owner', child = 'qa-linked-child';
const fixture = `import React from 'react';
import {AppRegistry,Text,View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {AppProvider,useAppStore} from '../src/state/store';
import BodyParametersScreen from '../src/screens/BodyParametersScreen';
function Probe(){const{state,ready,selectProfile}=useAppStore();window.__linkedIntegration={child:()=>selectProfile({id:'${child}',name:'Familiar ficticio QA',kind:'Niño'}),owner:()=>selectProfile(),snapshot:()=>({ready,profileId:state.profile.id,records:state.records,devices:state.linkedHealthDevices??[]})};return <View style={{flex:1}}><Text testID='qa-profile'>{state.profile.id}</Text><BodyParametersScreen onClose={()=>{}}/></View>;}
function Fixture(){return <SafeAreaProvider><AppProvider><Probe/></AppProvider></SafeAreaProvider>;}
AppRegistry.registerComponent('LinkedDevicesIntegrationQA',()=>Fixture);AppRegistry.runApplication('LinkedDevicesIntegrationQA',{rootTag:document.getElementById('root')});`;

function makeState(): AppState {
  const state = createDemoState(new Date('2026-11-30T12:00:00-06:00'));
  state.profile = { ...state.profile, id: owner, name: 'Titular ficticio QA dispositivos' };
  state.appointments = []; state.policies = []; state.claims = []; state.medications = []; state.messages = []; state.favorites = [];
  state.records = [{ id: 'qa-preserved-record', type: 'Nota', title: 'Registro ficticio que se conserva', date: '2026-11-20', doctorName: '', description: 'Texto original ficticio de QA.' }];
  state.medicationCare = { treatments: [], takes: [], alerts: [] }; state.medicationReminderDemoVersion = 1;
  state.aiSubscription = undefined; state.subscriptionPlan = undefined; state.pharmacy = undefined;
  state.settings.appleHealth = { ownerId: owner, enabled: false, selected: [], requested: [] };
  state.linkedHealthDevices = [
    { id: 'qa-ring', name: 'Anillo ficticio QA', provider: 'other', kind: 'ring', linkedAt: '2026-11-30T12:00:00.000Z' },
    { id: 'qa-scale', name: 'Báscula ficticia QA', provider: 'other', kind: 'scale', linkedAt: '2026-11-30T12:00:00.000Z' },
  ];
  const family = { ...state, profile: { ...state.profile, id: child, name: 'Familiar ficticio QA' }, records: [], linkedHealthDevices: undefined };
  state.family = { ownerId: owner, profiles: { [owner]: captureProfile(state, 'Perfil principal'), [child]: captureProfile(family, 'Niño') } };
  expect(validateAppState(state)).toBe(true);
  return state;
}
const state = makeState();
const readState = (page: Page): Promise<AppState> => page.evaluate(key => JSON.parse(localStorage.getItem(key)!), STORAGE_KEY);
async function main() {
  await mkdir(output, { recursive: true }); await writeFile(fixturePath, fixture, { flag: 'wx' });
  const server = createServer(async (request, response) => {
    try {
      if (request.url?.startsWith('/assets/')) { const asset = await fetch(metro + request.url); response.setHeader('Content-Type', asset.headers.get('content-type') || 'application/octet-stream'); response.end(Buffer.from(await asset.arrayBuffer())); return; }
      response.setHeader('Content-Type', 'text/html;charset=utf-8');
      response.end('<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{margin:0;width:100%;height:100%;overflow:hidden}#root{display:flex;flex-direction:column}</style><div id="root"></div><script src="' + metro + '/tmp/linked-devices-integration-fixture.tmp.bundle?platform=web&dev=true&hot=false&lazy=false"></script></html>');
    } catch { response.statusCode = 502; response.end(); }
  });
  let browser: Browser | undefined, page: Page | undefined;
  const results: unknown[] = [];
  try {
    await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(8108, '127.0.0.1', resolve); });
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    for (const viewport of [{ width: 393, height: 852 }, { width: 320, height: 640 }]) {
      const context = await browser.newContext({ viewport, timezoneId: 'America/Mexico_City', reducedMotion: 'reduce' });
      const errors: string[] = [], forbidden: string[] = [];
      await context.route('**/*', async route => { const req = route.request(), url = new URL(req.url()); if (![metro, origin].includes(url.origin) || req.method() !== 'GET') { forbidden.push(req.method() + ' ' + url.origin + url.pathname); await route.abort(); } else await route.continue(); });
      await context.addInitScript(({ state, key }) => {
        if (!sessionStorage.getItem('qa-linked-fixture')) { localStorage.setItem(key, JSON.stringify(state)); sessionStorage.setItem('qa-linked-fixture', '1'); }
        const original = Storage.prototype.setItem;
        Storage.prototype.setItem = function(storageKey, value) {
          if (this === localStorage && storageKey === key && (window as any).__qaFailLinkedWrite) { (window as any).__qaFailLinkedWrite = false; throw new Error('Fallo sintético de escritura QA'); }
          original.call(this, storageKey, value);
        };
      }, { state, key: STORAGE_KEY });
      page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
      await page.goto(origin); await expect(page.getByTestId('linked-devices-count')).toHaveText('2', { timeout: 90000 });
      await page.evaluate(() => document.fonts.ready);
      const originalRecords = (await readState(page)).records;
      const before = await page.evaluate(key => localStorage.getItem(key), STORAGE_KEY);
      await expect(page.getByTestId('apple-health-panel')).toHaveCount(0); await expect(page.getByTestId('jc-vital-open')).toHaveCount(0);
      await page.getByTestId('linked-devices-open').click(); await expect(page.getByTestId('linked-devices-total')).toHaveText('2 vinculados');
      await expect(page.getByTestId('linked-devices-status-qa-ring')).toHaveText('Sin conexión · Vinculado'); await expect(page.getByTestId('linked-devices-status-qa-scale')).toHaveText('Sin conexión · Vinculado');
      await expect(page.getByTestId('linked-devices-available')).toBeVisible();
      await expect(page.getByTestId('linked-devices-available-health')).toHaveCount(1);
      await expect(page.getByTestId('linked-devices-add-jcvital')).toHaveCount(1);
      await expect(page.getByTestId('apple-health-panel')).toBeVisible();
      const healthPreferences = (await readState(page)).settings.appleHealth;
      const toggle = page.getByTestId('apple-health-toggle').locator('input');
      await expect(toggle).toBeEnabled(); await expect(toggle).not.toBeChecked();
      await page.screenshot({ path: output + '/menu-' + viewport.width + 'x' + viewport.height + '.png' });
      await page.getByTestId('apple-health-info').click(); await expect(page.getByTestId('apple-health-info-popup')).toBeVisible(); await expect(page.getByTestId('linked-devices-popup')).toHaveCount(0);
      await page.getByTestId('apple-health-info-close').click(); await expect(page.getByTestId('linked-devices-popup')).toBeVisible();
      await toggle.click(); await expect(page.getByTestId('apple-health-options-popup')).toBeVisible();
      await expect(page.getByTestId('apple-health-availability')).toHaveCount(0);
      await page.getByTestId('apple-health-options-info').click();
      await expect(page.getByTestId('apple-health-availability')).toContainText('Expo Go');
      await page.getByTestId('apple-health-about-back').click();
      await expect(page.getByTestId('apple-health-connect')).toBeEnabled();
      await page.screenshot({ path: output + '/health-options-' + viewport.width + 'x' + viewport.height + '.png' });
      await page.getByTestId('apple-health-options-close').click(); await expect(page.getByTestId('linked-devices-popup')).toBeVisible();
      await expect(toggle).not.toBeChecked(); expect((await readState(page)).settings.appleHealth).toEqual(healthPreferences);
      await page.getByTestId('apple-health-open').click(); await expect(page.getByTestId('apple-health-options-popup')).toBeVisible();
      await expect(page.getByTestId('apple-health-connect')).toBeEnabled(); await page.getByTestId('apple-health-options-close').click();
      await page.getByTestId('linked-devices-add-jcvital').click(); await expect(page.getByTestId('jc-vital-popup')).toBeVisible(); await expect(page.getByTestId('jc-vital-unavailable')).toBeVisible(); await expect(page.getByTestId('jc-vital-scan')).toHaveCount(0);
      await page.getByTestId('jc-vital-close').click(); await expect(page.getByTestId('linked-devices-total')).toHaveText('2 vinculados');
      await page.keyboard.press('Escape'); await expect(page.getByTestId('linked-devices-popup')).toHaveCount(0);
      expect(await page.evaluate(key => localStorage.getItem(key), STORAGE_KEY)).toBe(before);
      await page.reload(); await expect(page.getByTestId('linked-devices-count')).toHaveText('2');
      await page.getByTestId('linked-devices-open').click();
      page.once('dialog', dialog => dialog.dismiss()); await page.getByTestId('linked-devices-unlink-qa-scale').click(); await expect(page.getByTestId('linked-devices-total')).toHaveText('2 vinculados');
      expect((await readState(page)).records).toEqual(originalRecords);
      await page.evaluate(() => { (window as any).__qaFailLinkedWrite = true; });
      page.once('dialog', dialog => dialog.accept()); await page.getByTestId('linked-devices-unlink-qa-scale').click(); await expect(page.getByTestId('linked-devices-error')).toContainText('No se pudo quitar');
      await expect(page.getByTestId('linked-devices-total')).toHaveText('2 vinculados'); await expect.poll(async () => (await readState(page!)).linkedHealthDevices?.length).toBe(2);
      expect((await readState(page)).records).toEqual(originalRecords);
      await page.screenshot({ path: output + '/rollback-' + viewport.width + 'x' + viewport.height + '.png' });
      page.once('dialog', dialog => dialog.accept()); await page.getByTestId('linked-devices-unlink-qa-scale').click(); await expect(page.getByTestId('linked-devices-total')).toHaveText('1 vinculado');
      await expect.poll(async () => (await readState(page!)).linkedHealthDevices?.length).toBe(1);
      expect((await readState(page)).records).toEqual(originalRecords);
      await page.reload(); await expect(page.getByTestId('linked-devices-count')).toHaveText('1');
      await page.evaluate(() => (window as any).__linkedIntegration.child()); await expect(page.getByTestId('qa-profile')).toHaveText(child); await expect(page.getByTestId('linked-devices-count')).toHaveText('0');
      await page.getByTestId('linked-devices-open').click(); await expect(page.getByTestId('linked-devices-empty')).toBeVisible(); await expect(page.getByTestId('linked-devices-device-qa-ring')).toHaveCount(0); await page.getByTestId('linked-devices-close').click();
      await page.evaluate(() => (window as any).__linkedIntegration.owner()); await expect(page.getByTestId('qa-profile')).toHaveText(owner); await expect(page.getByTestId('linked-devices-count')).toHaveText('1');
      expect((await readState(page)).records).toEqual(originalRecords);
      expect(errors).toEqual([]); expect(forbidden).toEqual([]);
      results.push({ viewport, pass: true, checks: ['single summary row', 'count includes offline', 'no fabricated other connection', 'two supported available choices', 'enabled Health switch opens options without activating', 'Health info/options child return', 'unsupported activation blocked and cancel preserves preferences', 'JC unsupported child return', 'closing no writes', 'reload association', 'unlink cancel', 'write failure rollback/retry', 'records unchanged', 'family isolation and owner return'], errors, forbidden });
      await context.close();
    }
    await writeFile(output + '/result.json', JSON.stringify({ pass: true, results }, null, 2)); console.log('PASS real BodyParametersScreen linked devices integration2viewports');
  } catch (error) { await page?.screenshot({ path: output + '/failure.png' }); throw error; }
  finally { await browser?.close(); await new Promise<void>(resolve => server.close(() => resolve())); await unlink(fixturePath).catch(() => {}); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
