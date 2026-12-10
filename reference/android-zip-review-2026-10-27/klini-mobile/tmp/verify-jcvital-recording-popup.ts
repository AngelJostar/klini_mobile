import { chromium, expect, type Browser, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdir, unlink, writeFile } from 'node:fs/promises';

const metro = 'http://127.0.0.1:8102', origin = 'http://127.0.0.1:8110';
const fixturePath = 'tmp/jcvital-recording-fixture.tmp.tsx';
const output = 'test-results/jcvital-recording-popup-v20';
const fixture = `// @ts-nocheck -- controlled settings API, never shipped.
import React,{useState} from 'react';
import {AppRegistry,Pressable,Text,View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import JcVitalPopup from '../src/components/JcVitalPopup';
const device={id:'11223344-5566-7788-9900-AABBCCDDEEFF',name:'JCV8B QA configuración sintética',rssi:null};
const rule=minutes=>({mode:2,intervalMinutes:minutes,startTime:'00:00',endTime:'23:59',weekMask:127});
const settings=minutes=>({heartRate:rule(minutes),oxygen:rule(minutes),temperature:rule(minutes)});
const custom=()=>({heartRate:rule(5),oxygen:{...rule(15),mode:0},temperature:{...rule(30),startTime:'08:00',endTime:'20:00',weekMask:62}});
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no});return{promise,resolve,reject};};
let pendingRead,pendingWrite,mode='normal',service,setSessionRef,openRef;
const calls={reads:0,writes:[],close:0,disconnect:0};
function Fixture(){const[open,setOpen]=useState(true),[session,setSession]=useState({availability:{supported:true,bluetoothState:'on'},status:'connected',device,battery:86,readings:{},devices:[],busy:false,error:'',settingsBusy:false,recordingSettings:undefined});setSessionRef=setSession;openRef=setOpen;
const controller={...session,
scan:async()=>{},stopScan:async()=>{},connect:async()=>null,refresh:async()=>{},disconnect:async()=>{calls.disconnect++;setSession(s=>({...s,status:'disconnected',device:null}));},
getRecordingSettings:async()=>{calls.reads++;setSession(s=>({...s,settingsBusy:true,settingsOperation:'read'}));pendingRead=deferred();try{const result=await pendingRead.promise;setSession(s=>({...s,recordingSettings:result}));return result;}finally{setSession(s=>({...s,settingsBusy:false,settingsOperation:undefined}));}},
setRecordingInterval:async minutes=>{calls.writes.push(minutes);setSession(s=>({...s,settingsBusy:true,settingsOperation:'write'}));pendingWrite=deferred();try{const result=await pendingWrite.promise;setSession(s=>({...s,recordingSettings:result}));return result;}finally{setSession(s=>({...s,settingsBusy:false,settingsOperation:undefined}));}}
};if(mode==='old'){delete controller.getRecordingSettings;delete controller.setRecordingInterval;}if(mode==='old-wrapper')controller.recordingSupported=false;
window.__recordingQA={snapshot:()=>({calls:{...calls,writes:[...calls.writes]},session}),readUniform:minutes=>pendingRead?.resolve(settings(minutes)),readCustom:()=>pendingRead?.resolve(custom()),readFail:()=>pendingRead?.reject(new Error('Fallo sintético de consulta')),writeConfirm:minutes=>pendingWrite?.resolve(settings(minutes)),writeMismatch:()=>pendingWrite?.resolve(custom()),writeFail:()=>pendingWrite?.reject(new Error('Fallo sintético tras posible escritura parcial')),mode:next=>{mode=next;setSession(s=>({...s,status:next==='offline'?'disconnected':next==='reconnecting'?'connecting':'connected',device:['offline','reconnecting'].includes(next)?null:device,reconnecting:next==='reconnecting',busy:next==='busy',settingsBusy:false}));},reopen:()=>setOpen(true)};
return <SafeAreaProvider><View style={{flex:1,backgroundColor:'#A8B4BF'}}><Text>QA sintética de configuración, sin Bluetooth.</Text>{open&&<JcVitalPopup controller={controller} targetName={device.name} onClose={()=>{calls.close++;setOpen(false);}}/>}</View></SafeAreaProvider>;}
AppRegistry.registerComponent('JcRecordingQA',()=>Fixture);AppRegistry.runApplication('JcRecordingQA',{rootTag:document.getElementById('root')});`;

async function main() {
  await mkdir(output, { recursive: true }); await writeFile(fixturePath, fixture, { flag: 'wx' });
  const server = createServer(async (request, response) => {
    if (request.url?.startsWith('/assets/')) { try { const result = await fetch(metro + request.url); response.setHeader('Content-Type', result.headers.get('content-type') || 'application/octet-stream'); response.end(Buffer.from(await result.arrayBuffer())); } catch { response.statusCode = 502; response.end(); } return; }
    response.setHeader('Content-Type', 'text/html;charset=utf-8'); response.end('<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{margin:0;width:100%;height:100%;overflow:hidden}#root{display:flex;flex-direction:column}</style><div id="root"></div><script src="' + metro + '/tmp/jcvital-recording-fixture.tmp.bundle?platform=web&dev=true&hot=false&lazy=false"></script></html>');
  });
  let browser: Browser | undefined;
  const results: unknown[] = [];
  try {
    await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(8110, '127.0.0.1', resolve); });
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    for (const viewport of [{width:393,height:852},{width:320,height:640},{width:320,height:400}]) {
      const context = await browser.newContext({ viewport, reducedMotion: 'reduce' }), errors: string[] = [], forbidden: string[] = [];
      await context.route('**/*', async route => { const request=route.request(),url=new URL(request.url()); if (![metro,origin].includes(url.origin)||request.method()!=='GET') {forbidden.push(request.method()+' '+url.origin+url.pathname);await route.abort();}else await route.continue(); });
      const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
      const call=(method:string,arg?:unknown)=>page.evaluate(({method,arg})=>(window as any).__recordingQA[method](arg),{method,arg});
      const snapshot=()=>page.evaluate(()=>(window as any).__recordingQA.snapshot());
      await page.goto(origin);
      try { await expect(page.getByTestId('jc-vital-recording-open')).toBeEnabled({timeout:90000}); }
      catch(error) { await writeFile(output+'/initial-failure.json',JSON.stringify({errors,forbidden,body:await page.locator('body').innerText()},null,2));await page.screenshot({path:output+'/initial-failure.png'});throw error; }
      await page.screenshot({path:output+`/bracelet-${viewport.width}x${viewport.height}.png`});
      await page.getByTestId('jc-vital-recording-open').click();await expect.poll(async()=>(await snapshot()).calls.reads).toBe(1);
      await expect(page.getByTestId('jc-vital-close')).toBeEnabled();await expect(page.getByTestId('jc-vital-recording-choice-15')).toBeEnabled();await expect(page.getByTestId('jc-vital-recording-apply')).toHaveText('Consultando…');await expect(page.getByTestId('jc-vital-recording-popup')).toBeVisible();
      expect((await snapshot()).calls.writes).toEqual([]);
      await call('readCustom');await expect(page.getByTestId('jc-vital-recording-current')).toHaveText('Personalizada');
      await expect(page.getByTestId('jc-vital-recording-choice-15')).toHaveAttribute('aria-checked','false');
      await expect(page.getByTestId('jc-vital-recording-apply')).toBeDisabled();
      const card=await page.getByTestId('jc-vital-popup').boundingBox();expect(card).not.toBeNull();expect(card!.x).toBeGreaterThanOrEqual(19);expect(card!.x+card!.width).toBeLessThanOrEqual(viewport.width-19);expect(card!.y).toBeGreaterThanOrEqual(15);expect(card!.y+card!.height).toBeLessThanOrEqual(viewport.height-15);
      await page.getByTestId('jc-vital-recording-choice-15').click();await page.getByTestId('jc-vital-recording-apply').click();
      await expect.poll(async()=>(await snapshot()).calls.writes.length).toBe(1);expect((await snapshot()).calls.writes).toEqual([15]);
      await expect(page.getByTestId('jc-vital-recording-success')).toHaveCount(0);await expect(page.getByTestId('jc-vital-recording-back')).toBeDisabled();
      await call('writeMismatch');await expect(page.getByTestId('jc-vital-recording-error')).toContainText('no confirmó toda');
      await expect(page.getByTestId('jc-vital-recording-apply')).toBeDisabled();expect((await snapshot()).calls.writes).toEqual([15]);
      await page.getByTestId('jc-vital-recording-retry').click();await expect.poll(async()=>(await snapshot()).calls.reads).toBe(2);
      await call('readUniform',30);await expect(page.getByTestId('jc-vital-recording-current')).toHaveText('Cada 30 min');
      await page.getByTestId('jc-vital-recording-choice-60').click();await page.getByTestId('jc-vital-recording-apply').click();await call('writeFail');
      await expect(page.getByTestId('jc-vital-recording-error')).toContainText('Algunos ajustes pueden haber cambiado');await expect(page.getByTestId('jc-vital-recording-apply')).toBeDisabled();
      const writesAfterFailure=(await snapshot()).calls.writes;await page.waitForTimeout(100);expect((await snapshot()).calls.writes).toEqual(writesAfterFailure);
      await page.getByTestId('jc-vital-recording-retry').click();await call('readUniform',30);
      await page.getByTestId('jc-vital-recording-choice-5').click();await page.getByTestId('jc-vital-recording-apply').click();await call('writeConfirm',5);
      await expect(page.getByTestId('jc-vital-recording-success')).toContainText('cada 5 minutos');await expect(page.getByTestId('jc-vital-recording-current')).toHaveText('Cada 5 min');await expect(page.getByTestId('jc-vital-recording-apply')).toBeDisabled();
      await page.getByTestId('jc-vital-recording-apply').scrollIntoViewIfNeeded();const apply=await page.getByTestId('jc-vital-recording-apply').boundingBox();expect(apply!.y).toBeGreaterThanOrEqual(card!.y);expect(apply!.y+apply!.height).toBeLessThanOrEqual(card!.y+card!.height);expect(apply!.height).toBeGreaterThanOrEqual(44);
      await page.screenshot({path:output+`/confirmed-${viewport.width}x${viewport.height}.png`});
      await page.keyboard.press('Escape');await expect(page.getByTestId('jc-vital-recording-popup')).toHaveCount(0);await expect(page.getByTestId('jc-vital-popup')).toBeVisible();await expect(page.getByTestId('jc-vital-recording-summary')).toHaveText('Cada 5 minutos');expect((await snapshot()).calls.close).toBe(0);expect((await snapshot()).calls.disconnect).toBe(0);
      await call('mode','busy');await expect(page.getByTestId('jc-vital-recording-open')).toBeDisabled();await expect(page.getByTestId('jc-vital-recording-disabled-reason')).toContainText('Espera');
      await call('mode','offline');await expect(page.getByTestId('jc-vital-recording-open')).toBeDisabled();await expect(page.getByTestId('jc-vital-recording-disabled-reason')).toContainText('Conecta');
      await call('mode','old');await expect(page.getByTestId('jc-vital-recording-open')).toBeDisabled();await expect(page.getByTestId('jc-vital-recording-disabled-reason')).toContainText('Actualiza');
      await call('mode','old-wrapper');await expect(page.getByTestId('jc-vital-recording-open')).toBeDisabled();await expect(page.getByTestId('jc-vital-recording-disabled-reason')).toContainText('Actualiza');
      await call('mode','reconnecting');await expect(page.getByTestId('jc-vital-status')).toHaveText('Reconectando brazalete…');await expect(page.getByTestId('jc-vital-cancel-connection')).toBeEnabled();await page.getByTestId('jc-vital-cancel-connection').click();expect((await snapshot()).calls.disconnect).toBe(1);
      expect(errors).toEqual([]);expect(forbidden).toEqual([]);results.push({viewport,card,checks:['reads actual settings on open without writes','custom unequal/disabled/scheduled state not claimed uniform','no success before matching full readback','mismatch and partial failure require fresh read before explicit retry','confirmed schedule in editing menu','Escape returns inner step without disconnecting','offline busy and old ABI wrapper explained','explicit cancellation remains available while reconnecting'],errors,forbidden});
      await context.close();
    }
    await writeFile(output+'/result.json',JSON.stringify({result:'PASS',checkedAt:new Date().toISOString(),results,scope:'Real JcVitalPopup and recording step with synthetic read/write confirmations. No SDK, BLE, external server or phone contacted.'},null,2));console.log('PASS JC Vital recording popup: '+results.length+' responsive scenarios.');
    for(const file of ['initial-failure.json','initial-failure.png'])await unlink(output+'/'+file).catch(()=>{});
  } finally {await browser?.close();server.closeAllConnections();if(server.listening)await new Promise<void>(resolve=>server.close(()=>resolve()));await unlink(fixturePath).catch(()=>{});}
}
void main();
