import { chromium, expect, type Browser, type Page } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { captureProfile } from '../src/domain/family';
import { STORAGE_KEY } from '../src/domain/reducer';

const metro = 'http://127.0.0.1:8105', origin = 'http://127.0.0.1:8106';
const output = 'test-results/parameter-row-layout';
const fixturePath = 'tmp/parameter-row-layout-fixture.tmp.tsx';
const heart = 'HKQuantityTypeIdentifierHeartRate', steps = 'HKQuantityTypeIdentifierStepCount', sleep = 'HKCategoryTypeIdentifierSleepAnalysis';
const summaryIds = ['body-row-heart-rate', `apple-health-row-${steps}`, `apple-health-row-${sleep}`, 'body-row-weight', 'body-row-blood-pressure', 'body-row-glucose', 'body-row-oxygen', 'body-row-temperature'];
const syntheticIds = [`apple-health-row-${heart}`, `apple-health-row-${steps}`, `apple-health-row-${sleep}`, ...['weight', 'blood-pressure', 'glucose', 'oxygen', 'temperature'].map(id => `synthetic-manual-${id}`)];
const fixture = `import React from 'react';
import { AppRegistry, Dimensions, ScrollView, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import BodyParametersScreen from '../src/screens/BodyParametersScreen';
import { AppProvider } from '../src/state/store';
import { AppleHealthReadingsList } from '../src/components/AppleHealthLiveReadings';
import BodyParameterListRow from '../src/components/BodyParameterListRow';
const heart='${heart}',steps='${steps}',sleep='${sleep}';
const params=new URLSearchParams(location.search);
if(params.has('fontScale')) {
 const originalGet=Dimensions.get.bind(Dimensions);
 Dimensions.get=(name)=>({...originalGet(name),fontScale:1.5});
}
const longSource='Apple Watch de la persona de prueba con un nombre de dispositivo deliberadamente muy largo QA';
const categories=[heart,steps,sleep];
const values=[
 {id:heart,value:61,source:longSource,end:'2026-11-30T17:00:00Z'},
 {id:steps,value:4321,source:'iPhone sintético QA',updated:'2026-11-30T18:00:00Z'},
 {id:sleep,value:41.5,source:'Apple Watch sintético QA',end:'2026-11-30T15:00:00Z',stage:'Sueño profundo'}
];
const manual=[['weight','Peso','68.6','kg','Báscula inteligente'],['blood-pressure','Presión arterial','118/76','mmHg','Manual'],['glucose','Glucosa','92','mg/dL','Abbott'],['oxygen','Oxigenación','98','%','Oxímetro'],['temperature','Temperatura','36.5','°C','Manual']];
function Fixture(){
 if(params.has('presenter')) return <SafeAreaProvider><ScrollView testID='synthetic-presenter' style={{flex:1}} contentContainerStyle={{padding:20}}>
 <Text>QA sintética, sin acceso a HealthKit.</Text>
 <AppleHealthReadingsList selected={categories} loading={params.has('loading')} failed={params.has('failed')} onOpenHistory={()=>{}} readings={params.has('missing')?[]:values}/>
 {manual.map(([kind,label,value,unit,source])=><BodyParameterListRow key={kind} testID={'synthetic-manual-'+kind} label={label} icon='heart-outline' value={value} unit={unit} source={source} sourceIcon='pencil-outline' onPress={()=>{}} metadata='Metadatos sintéticos que no deben añadir una tercera línea visual'/>)}</ScrollView></SafeAreaProvider>;
 return <SafeAreaProvider><AppProvider><BodyParametersScreen onClose={()=>{}}/></AppProvider></SafeAreaProvider>;
}
AppRegistry.registerComponent('ParameterRowLayoutQA',()=>Fixture);
AppRegistry.runApplication('ParameterRowLayoutQA',{rootTag:document.getElementById('root')});`;

function fixtureState() {
  const state = createDemoState(new Date('2026-11-30T12:00:00-06:00'));
  state.records = [];
  state.medicationReminderDemoVersion = 1;
  state.settings.appleHealth = { ownerId: state.profile.id, enabled: false, selected: [], requested: [] };
  state.family = { ownerId: state.profile.id, profiles: { [state.profile.id]: captureProfile(state, 'Perfil principal') } };
  return state;
}
async function context(browser: Browser, viewport: {width:number;height:number}, path: string) {
  const ctx = await browser.newContext({viewport,timezoneId:'America/Mexico_City',reducedMotion:'reduce'});
  const errors:string[]=[], forbidden:string[]=[];
  await ctx.route('**/*', async route=> {
    const request=route.request(),url=new URL(request.url());
    if (![metro,origin].includes(url.origin)||request.method()!=='GET') {forbidden.push(request.method()+' '+url.origin+url.pathname);await route.abort();}
    else await route.continue();
  });
  await ctx.addInitScript(({state,key})=>localStorage.setItem(key,JSON.stringify(state)),{state:fixtureState(),key:STORAGE_KEY});
  const page=await ctx.newPage();page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin+path);
  await expect(page.getByTestId(path.includes('presenter')?'synthetic-presenter':'body-parameters-screen')).toBeVisible({timeout:90000});
  await page.evaluate(()=>document.fonts.ready);
  return {ctx,page,errors,forbidden};
}
async function rowGeometry(page:Page,ids:string[]) {
  const info = await page.evaluate(ids=>ids.map(id=> {
    const node=document.querySelector<HTMLElement>('[data-testid="'+id+'"]')!;
    const source=node.querySelector<HTMLElement>('[data-testid="'+id+'-source"]')!;
    const value=node.querySelector<HTMLElement>('[data-testid="'+id+'-value"]')!;
    const box=node.getBoundingClientRect(),sourceBox=source.getBoundingClientRect(),valueBox=value.getBoundingClientRect();
    return {id,height:box.height,width:box.width,sourceHeight:sourceBox.height,sourceText:source.textContent,sourceLines:getComputedStyle(source).webkitLineClamp,sourceOverflow:getComputedStyle(source).overflow,sourceWhiteSpace:getComputedStyle(source).whiteSpace,metadataVisible:Array.from(node.querySelectorAll<HTMLElement>('[data-testid$="-date"]')).some(item=>!!item.getClientRects().length),valueHeight:valueBox.height,sourceBottom:sourceBox.bottom,rowBottom:box.bottom,valueBottom:valueBox.bottom};
  }),ids);
  for(const row of info) {
    expect(row.height).toBeGreaterThanOrEqual(44);
    expect(Math.abs(row.height-info[0].height)).toBeLessThanOrEqual(.5);
    expect(row.sourceHeight).toBeLessThanOrEqual(22);
    expect(row.metadataVisible).toBe(false);
    expect(row.sourceBottom).toBeLessThanOrEqual(row.rowBottom);
    expect(row.valueBottom).toBeLessThanOrEqual(row.rowBottom);
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);
  return info;
}
async function main(){
  await mkdir(output,{recursive:true});
  await writeFile(fixturePath,fixture,{flag:'wx'});
  const server=createServer(async(request,response)=>{
    try {
      if(request.url?.startsWith('/assets/')) { const asset=await fetch(metro+request.url);response.statusCode=asset.status;response.setHeader('Content-Type',asset.headers.get('content-type')||'application/octet-stream');response.end(Buffer.from(await asset.arrayBuffer()));return; }
      response.setHeader('Content-Type','text/html;charset=utf-8');
      response.end('<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{margin:0;width:100%;height:100%;overflow:hidden}#root{display:flex;flex-direction:column}</style><div id="root"></div><script src="'+metro+'/tmp/parameter-row-layout-fixture.tmp.bundle?platform=web&dev=true&hot=false&lazy=false"></script></html>');
    }catch{response.statusCode=502;response.end('Fixture no disponible');}
  });
  let browser:Browser|undefined,currentPage:Page|undefined;
  const results:unknown[]=[];
  try{
    await new Promise<void>(resolve=>server.listen(8106,'127.0.0.1',resolve));
    browser=await chromium.launch({channel:'chrome',headless:true});
    for(const viewport of [{width:393,height:852},{width:320,height:640},{width:320,height:400}]){
      for(const presenter of [false,true]){
        const {ctx,page,errors,forbidden}=await context(browser,viewport,presenter?'?presenter':'?summary');currentPage=page;
        try{
          const before=await page.evaluate(key=>localStorage.getItem(key),STORAGE_KEY);
          const rows=await rowGeometry(page,presenter?syntheticIds:summaryIds);
          if(!presenter){
            for(const id of [steps,sleep]) {await expect(page.getByTestId('apple-health-row-'+id+'-source')).toHaveText('Sin medición');await expect(page.getByTestId('apple-health-row-'+id+'-value')).toHaveText('—');}
            for(const id of ['weight','blood-pressure','temperature']) await expect(page.getByTestId('body-row-'+id+'-source')).toHaveText('Manual');
            await expect(page.getByTestId('body-row-heart-rate-source')).toHaveText('Apple Watch');
            await expect(page.getByTestId('body-parameters-screen')).not.toContainText('· ejemplo');
            await page.getByTestId('apple-health-row-'+steps).click();await expect(page.getByTestId('apple-health-info-popup')).toBeVisible();await page.getByTestId('apple-health-info-close').click();
          }else{
            await expect(page.getByTestId('apple-health-row-'+heart+'-source')).toContainText('Apple Watch de la persona');
            await expect(page.getByTestId('apple-health-row-'+steps+'-value')).toContainText('4,321');
            await expect(page.getByTestId('apple-health-row-'+sleep+'-value')).toContainText('41.5');
            await expect(page.getByTestId('apple-health-row-'+steps)).toHaveAttribute('aria-label', /Hoy · total diario/);
            await expect(page.getByTestId('apple-health-row-'+sleep)).toHaveAttribute('aria-label', /Último intervalo.*Sueño profundo/);
          }
          await page.screenshot({path:output+'/'+(presenter?'live':'summary')+'-'+viewport.width+'x'+viewport.height+'.png'});
          await page.getByTestId((presenter?syntheticIds:summaryIds)[7]).scrollIntoViewIfNeeded();
          await expect(page.getByTestId((presenter?syntheticIds:summaryIds)[7])).toBeInViewport();
          expect(await page.evaluate(key=>localStorage.getItem(key),STORAGE_KEY)).toBe(before);
          expect(errors).toEqual([]);expect(forbidden).toEqual([]);
          results.push({viewport,presenter,rows,errors,forbidden});
        }finally{await ctx.close();}
      }
    }
    for(const state of ['missing','loading','failed']){
      const {ctx,page,errors,forbidden}=await context(browser,{width:320,height:640},'?presenter&'+state);currentPage=page;
      try{const rows=await rowGeometry(page,syntheticIds);if(state==='missing')for(const id of [heart,steps,sleep])await expect(page.getByTestId('apple-health-row-'+id+'-source')).toHaveText('Sin medición');expect(errors).toEqual([]);expect(forbidden).toEqual([]);results.push({state,rows,errors,forbidden});}finally{await ctx.close();}
    }
    for(const presenter of [false,true]){
      const {ctx,page,errors,forbidden}=await context(browser,{width:320,height:640},presenter?'?presenter&fontScale':'?fontScale');currentPage=page;
      try{const rows=await rowGeometry(page,presenter?syntheticIds:summaryIds);expect(rows[0].height).toBe(71);await page.screenshot({path:output+'/fontscale-'+(presenter?'live':'summary')+'-320.png'});expect(errors).toEqual([]);expect(forbidden).toEqual([]);results.push({fontScale:1.5,mode:'Injected public Dimensions metadata; native font rendering not certified',presenter,rows,errors,forbidden});}finally{await ctx.close();}
    }
    await writeFile(output+'/result.json',JSON.stringify({result:'PASS',testedAt:new Date().toISOString(),results,scope:'Isolated browser fixture with synthetic saved/live values. No HealthKit/native permissions/external traffic/user state. Only real UI components exercised.'},null,2));
    console.log('PASS '+results.length+' parameter row layout scenarios');
  }catch(error){if(currentPage&&!currentPage.isClosed())await currentPage.screenshot({path:output+'/failure.png'});throw error;}
  finally{await browser?.close();server.closeAllConnections();await new Promise<void>(resolve=>server.close(()=>resolve()));await unlink(fixturePath);}
}
void main();
