import { chromium, expect, type Browser, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdir, unlink, writeFile } from 'node:fs/promises';

const metro = 'http://127.0.0.1:8096', origin = 'http://127.0.0.1:8109';
const output = 'test-results/available-devices-table', fixturePath = 'tmp/available-devices-table-fixture.tmp.tsx';
const fixture = `import React,{useState} from 'react';
import {AppRegistry,Pressable,Text,View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import AppleHealthPanel from '../src/components/AppleHealthPanel';
import LinkedDevicesPopup,{LinkedDevicesRow} from '../src/components/LinkedDevicesPopup';
const base=[{id:'qa-ring',name:'Anillo de prueba',kind:'ring',provider:'other',connected:true},{id:'qa-scale',name:'Báscula de prueba',kind:'scale',provider:'other',connected:false}];
function Fixture(){const[open,setOpen]=useState(false),[devices,setDevices]=useState(base),[busy,setBusy]=useState(false),[error,setError]=useState(''),[action,setAction]=useState('');
window.__linkedDevicesQA={empty:()=>setDevices([]),many:()=>setDevices(Array.from({length:15},(_,i)=>({id:'qa-'+i,name:'Equipo de prueba con nombre deliberadamente largo '+i,kind:'bracelet',provider:'jc-vital-v8',connected:false}))),busy:()=>setBusy(true),error:()=>{setBusy(false);setError('No se pudo guardar el vínculo. Intenta de nuevo.');},idle:()=>{setBusy(false);setError('');}};
return <SafeAreaProvider><View testID='fixture-background' aria-hidden={open} style={{flex:1,padding:20,backgroundColor:'#EDF4F6'}}><Text>Interfaz sintética. Ningún equipo real conectado.</Text><LinkedDevicesRow count={devices.length} onPress={()=>setOpen(true)}/><Text testID='fixture-action'>{action}</Text></View>{open&&<LinkedDevicesPopup devices={devices} busy={busy} error={error} onClose={()=>setOpen(false)} onManageDevice={id=>setAction('manage:'+id)} onUnlink={id=>{setAction('unlink:'+id);setDevices(values=>values.filter(value=>value.id!==id));}} onAddJcVital={()=>setAction('add-jcvital')} healthContent={<AppleHealthPanel enabled={false} optionsOpen={false} onDisable={()=>setAction('health-disable')} onOptionsChange={()=>setAction('health')} onShowInfo={()=>setAction('health-info')}/>}/>}</SafeAreaProvider>;}
AppRegistry.registerComponent('LinkedDevicesPopupQA',()=>Fixture);AppRegistry.runApplication('LinkedDevicesPopupQA',{rootTag:document.getElementById('root')});`;

async function geometry(page: Page) {
  const result = await page.evaluate(() => {
    const card = document.querySelector<HTMLElement>('[data-testid="linked-devices-popup"]')!;
    const box = card.getBoundingClientRect();
    return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: innerWidth, height: innerHeight, overflow: document.documentElement.scrollWidth > innerWidth, targets: [...card.querySelectorAll<HTMLElement>('[role="button"]')].filter(element => !element.closest('[aria-hidden="true"]')).map(element => { const bounds = element.getBoundingClientRect(); return { id: element.dataset.testid, width: bounds.width, height: bounds.height }; }) };
  });
  expect(result.left).toBeGreaterThanOrEqual(15); expect(result.right).toBeLessThanOrEqual(result.width - 15);
  expect(result.top).toBeGreaterThanOrEqual(15); expect(result.bottom).toBeLessThanOrEqual(result.height - 15); expect(result.overflow).toBe(false);
  for (const target of result.targets) { expect(target.width, target.id).toBeGreaterThanOrEqual(44); expect(target.height, target.id).toBeGreaterThanOrEqual(44); }
  return result;
}
async function main() {
  await mkdir(output, { recursive: true }); await writeFile(fixturePath, fixture, { flag: 'wx' });
  const server = createServer(async (request, response) => {
    try {
      if (request.url?.startsWith('/assets/')) { const asset = await fetch(metro + request.url); response.setHeader('Content-Type', asset.headers.get('content-type') || 'application/octet-stream'); response.end(Buffer.from(await asset.arrayBuffer())); return; }
      response.setHeader('Content-Type', 'text/html;charset=utf-8');
      response.end('<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{margin:0;width:100%;height:100%;overflow:hidden}#root{display:flex;flex-direction:column}</style><div id="root"></div><script src="' + metro + '/tmp/available-devices-table-fixture.tmp.bundle?platform=web&dev=true&hot=false&lazy=false"></script></html>');
    } catch { response.statusCode = 502; response.end(); }
  });
  let browser: Browser | undefined, page: Page | undefined;
  const results: unknown[] = [];
  try {
    await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(8109, '127.0.0.1', resolve); });
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    for (const viewport of [{ width: 393, height: 852 }, { width: 320, height: 640 }, { width: 320, height: 400 }]) {
      const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
      const errors: string[] = [], forbidden: string[] = [];
      await context.route('**/*', async route => { const req = route.request(), url = new URL(req.url()); if (![metro, origin].includes(url.origin) || req.method() !== 'GET') { forbidden.push(req.method() + ' ' + url.origin + url.pathname); await route.abort(); } else await route.continue(); });
      page = await context.newPage(); const current = page; page.on('pageerror', error => errors.push(error.message));
      await page.goto(origin); await expect(page.getByTestId('linked-devices-open')).toBeVisible({ timeout: 90000 });
      await page.evaluate(() => document.fonts.ready);
      const before = await page.evaluate(() => JSON.stringify(localStorage));
      await expect(page.getByTestId('linked-devices-count')).toHaveText('2');
      const row = (await page.getByTestId('linked-devices-open').boundingBox())!;
      await page.mouse.click(row.x + row.width - 8, row.y + row.height / 2);
      await expect(page.getByTestId('linked-devices-popup')).toBeVisible();
      await expect(page.getByTestId('linked-devices-total')).toHaveText('2 vinculados');
      await expect(page.getByTestId('linked-devices-status-qa-ring')).toHaveText('Conectado');
      await expect(page.getByTestId('linked-devices-status-qa-scale')).toHaveText('Sin conexión · Vinculado');
      await expect(page.getByTestId('linked-devices-available')).toBeVisible();
      await expect(page.getByTestId('linked-devices-available').getByTestId('linked-devices-add-jcvital')).toHaveCount(1);
      const info = await geometry(page);
      await page.screenshot({ path: output + '/two-devices-' + viewport.width + 'x' + viewport.height + '.png' });
      await page.getByTestId('apple-health-open').click(); await expect(page.getByTestId('fixture-action')).toHaveText('health');
      await expect(page.getByTestId('apple-health-toggle').locator('input')).toBeEnabled();
      await page.getByTestId('apple-health-toggle').locator('input').click();
      await expect(page.getByTestId('fixture-action')).toHaveText('health');
      await expect(page.getByTestId('apple-health-toggle').locator('input')).not.toBeChecked();
      await page.getByTestId('linked-devices-add-jcvital').click(); await expect(page.getByTestId('fixture-action')).toHaveText('add-jcvital');
      await page.getByTestId('linked-devices-close').focus();
      await page.keyboard.press('Shift+Tab');
      expect(await page.evaluate(() => document.querySelector('[data-testid="linked-devices-popup"]')!.contains(document.activeElement))).toBe(true);
      for (let index = 0; index < 9; index++) { await page.keyboard.press('Tab'); expect(await page.evaluate(() => document.querySelector('[data-testid="linked-devices-popup"]')!.contains(document.activeElement))).toBe(true); }
      await page.keyboard.press('Escape'); await expect(page.getByTestId('linked-devices-popup')).toHaveCount(0);
      await expect(page.getByTestId('linked-devices-open')).toBeFocused();
      await page.getByTestId('linked-devices-open').click();
      await page.getByTestId('linked-devices-unlink-qa-scale').click(); await expect(page.getByTestId('linked-devices-total')).toHaveText('1 vinculado');
      await expect(page.getByTestId('linked-devices-status-qa-ring')).toHaveText('Conectado');
      await page.evaluate(() => (window as any).__linkedDevicesQA.busy());
      await expect(page.getByTestId('linked-devices-close')).toBeDisabled(); await expect(page.getByTestId('linked-devices-add-jcvital')).toBeDisabled();
      await page.keyboard.press('Escape'); await expect(page.getByTestId('linked-devices-popup')).toBeVisible();
      await page.evaluate(() => (window as any).__linkedDevicesQA.error()); await expect(page.getByTestId('linked-devices-error')).toBeVisible();
      await page.evaluate(() => (window as any).__linkedDevicesQA.empty()); await expect(page.getByTestId('linked-devices-empty')).toBeVisible();
      await expect(page.getByTestId('linked-devices-total')).toHaveText('0 vinculados');
      await page.screenshot({ path: output + '/empty-error-' + viewport.width + 'x' + viewport.height + '.png' });
      await page.evaluate(() => { (window as any).__linkedDevicesQA.idle(); (window as any).__linkedDevicesQA.many(); });
      await expect(page.getByTestId('linked-devices-total')).toHaveText('15 vinculados');
      await page.getByTestId('linked-devices-manage-qa-14').scrollIntoViewIfNeeded(); await page.getByTestId('linked-devices-manage-qa-14').click();
      await expect(page.getByTestId('fixture-action')).toHaveText('manage:qa-14');
      await geometry(page);
      await page.getByTestId('linked-devices-close').click(); await expect(page.getByTestId('linked-devices-popup')).toHaveCount(0);
      await page.getByTestId('linked-devices-open').click();
      await page.getByTestId('linked-devices-backdrop').click({ position: { x: 1, y: 1 } });
      await expect(page.getByTestId('linked-devices-popup')).toHaveCount(0);
      expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(before); expect(errors).toEqual([]); expect(forbidden).toEqual([]);
      results.push({ viewport, pass: true, geometry: info, checks: ['row entire area', 'count includes offline', 'health action', 'JC action', 'unlink fixture', 'busy/error/empty', 'long names and scrolling', 'focus/Escape/X/backdrop', 'no storage writes or network'], errors, forbidden });
      await context.close();
      void current;
    }
    await writeFile(output + '/result.json', JSON.stringify({ pass: true, results }, null, 2)); console.log('PASS available devices table3viewports');
  } catch (error) { await page?.screenshot({ path: output + '/failure.png' }); throw error; }
  finally { await browser?.close(); await new Promise<void>(resolve => server.close(() => resolve())); await unlink(fixturePath).catch(() => {}); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
