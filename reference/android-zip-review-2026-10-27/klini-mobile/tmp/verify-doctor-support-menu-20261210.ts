import { chromium, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY } from '../src/domain/reducer';

const output='test-results/doctor-support-menu-20261210';
const profiles=[
 {id:'qa-support-doctor',name:'Médica de ejemplo',kind:'Profesional de la salud',professionalType:'doctor',licenseNumber:'111111',specialty:'Medicina general'},
 {id:'qa-support-licensed',name:'Profesional de ejemplo',kind:'Profesional de la salud',professionalType:'licensed',licenseNumber:'222222',degreeType:'Enfermería'},
 {id:'qa-support-legacy-doctor',name:'Médico anterior de ejemplo',kind:'Profesional de la salud',profession:'Médico/a'},
 {id:'qa-support-child',name:'Familiar de ejemplo',kind:'Niño'},
];
async function main(){
 await mkdir(output,{recursive:true});
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 const results=[];
 try{
  for(const scenario of [{id:'patient-sofia',kind:'patient',hidden:false,services:false},{id:'qa-support-doctor',kind:'doctor',hidden:true,services:true},{id:'qa-support-licensed',kind:'licensed',hidden:false,services:true},{id:'qa-support-legacy-doctor',kind:'legacy-doctor',hidden:true,services:true},{id:'qa-support-child',kind:'child',hidden:false,services:false}]){
   const seed=createDemoState();const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});const errors:string[]=[],external:string[]=[];
   await context.route('**/*',route=>{const u=new URL(route.request().url());if(!['http:','https:'].includes(u.protocol)||['127.0.0.1','localhost'].includes(u.hostname))return route.continue();external.push(u.origin);return route.abort();});
   await context.addInitScript(({key,seed,profiles})=>{localStorage.setItem(key,JSON.stringify(seed));localStorage.setItem('klini-managed-profiles-v1:'+seed.profile.id,JSON.stringify(profiles));},{key:STORAGE_KEY,seed,profiles});
   const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:8102',{timeout:90000});await expect(page.getByTestId('header-menu')).toBeVisible({timeout:90000});
   if(scenario.id!=='patient-sofia'){await page.getByTestId('header-profile').click();await page.getByTestId('profile-select-'+scenario.id).click();await expect(page.getByTestId('profile-drawer')).toHaveCount(0);}
   await page.getByTestId('header-menu').click();const panel=page.getByTestId('header-panel');await expect(panel).toBeVisible();
   for(const id of ['nav-studies','nav-pharmacy','nav-adherence-programs']){if(scenario.hidden)await expect(panel.getByTestId(id)).toHaveCount(0);else await expect(panel.getByTestId(id)).toBeVisible();}
   await expect(panel.getByText('SOPORTE MÉDICO',{exact:true})).toHaveCount(scenario.hidden?0:1);
   await expect(panel.getByTestId('nav-wallet')).toBeVisible();await expect(panel.getByTestId('menu-interactions')).toBeVisible();
   for(const id of ['nav-professional-agenda','nav-professional-office','nav-professional-services']){if(scenario.services)await expect(panel.getByTestId(id)).toBeVisible();else await expect(panel.getByTestId(id)).toHaveCount(0);}
   await page.screenshot({path:output+'/'+scenario.kind+'.png'});await page.keyboard.press('Escape');await expect(panel).toHaveCount(0);await page.getByTestId('header-menu').click();await expect(panel).toBeVisible();await expect(panel.getByTestId('nav-pharmacy')).toHaveCount(scenario.hidden?0:1);
   expect(errors).toEqual([]);expect(external).toEqual([]);results.push({...scenario,passed:true,errors,external});await context.close();
  }
  await writeFile(output+'/result.json',JSON.stringify(results,null,2));console.log(JSON.stringify({passed:true,scenarios:results.length,results}));
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e.stack);process.exitCode=1;});
