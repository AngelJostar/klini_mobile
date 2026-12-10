import { chromium, expect, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { createDemoState } from '../src/domain/seed';
import { STORAGE_KEY } from '../src/domain/reducer';
const origin = 'http://127.0.0.1:8113';
const output = 'test-results/insurance-home-card-20261206';
const settle = (page: Page) => page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
const stored = (page: Page) => page.evaluate(key => localStorage.getItem(key), STORAGE_KEY);
async function logos(page: Page, id: string) {
 for (const suffix of ['klini-logo', 'insurer-logo-axa']) await expect.poll(() => page.getByTestId(`${id}-${suffix}`).locator('img').evaluate(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0)).toBe(true);
}
async function summary(page: Page) {
 await expect(page.locator('[data-testid^="insurance-home-card-"]')).toHaveCount(0);
 await expect(page.getByTestId('insurance-summary-card')).toHaveCount(0);
 await expect(page.getByTestId('insurance-service-credential')).toHaveCount(0);
 await expect(page.getByTestId('insurance-service-documents')).toHaveCount(0);
 await expect(page.getByTestId('insurance-manage')).toHaveCount(0);
 await expect(page.locator('[data-testid^="insurance-service-"]')).toHaveCount(2);
 await expect(page.getByTestId('insurance-service-coverage')).toBeVisible();
 await expect(page.getByTestId('insurance-service-network')).toBeVisible();
 const a = (await page.getByTestId('insurance-service-coverage').boundingBox())!;
 const b = (await page.getByTestId('insurance-service-network').boundingBox())!;
 expect(a.height).toBeCloseTo(76, 0); expect(b.height).toBeCloseTo(76, 0);
 expect(b.y).toBeGreaterThanOrEqual(a.y + a.height - .5);
}
async function main() {
 await mkdir(output,{recursive:true});
 const browser = await chromium.launch({channel:'chrome',headless:true});
 const reports = [];
 try {
  for (const width of [320]) for (const count of [1]) {
   const state = createDemoState();
   if (count === 2) state.policies.push({...state.policies[0],id:'policy-second',insurer:'AXA Seguros',holder:'Segunda titular',number:'DEMO-8888',endDate:'2027-04-01',coverage:'Cobertura ilustrativa de segunda póliza'});
   if (count === 0) {state.policies=[];state.claims=[];state.appointments=state.appointments.map(item=>({...item,insuranceId:undefined}));}
   const context=await browser.newContext({viewport:{width,height:width===320?640:844},reducedMotion:'reduce',timezoneId:'America/Mexico_City'});
   const errors:string[]=[],forbidden:string[]=[];
   await context.route('**/*',async route=>{const req=route.request();if(new URL(req.url()).origin!==origin||req.method()!=='GET'){forbidden.push(req.method()+' '+new URL(req.url()).origin);await route.abort();}else await route.continue();});
   await context.addInitScript(({state,key})=>localStorage.setItem(key,JSON.stringify(state)),{state,key:STORAGE_KEY});
   const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
   try {
    await page.goto(origin);
    await page.getByTestId('menu-insurance').click();
    await expect(page.getByRole('heading',{name:'Mi seguro',exact:true})).toBeVisible();
    await settle(page);
    const original=await stored(page);
    const cards=page.locator('[data-testid^="insurance-home-card-"]').filter({hasNot:page.locator('[data-testid$="-holder"]')});
    if(count===0){
     await expect(page.getByText('Agrega una póliza para consultar tu seguro.',{exact:true})).toBeVisible();
     await expect(page.locator('[data-testid^="insurance-select-"]')).toHaveCount(0);
     await expect(page.locator('[data-testid^="insurance-home-card-"]')).toHaveCount(0);
     await expect(page.getByTestId('insurance-add-policy')).toBeVisible();
     await page.screenshot({path:`${output}/empty-${width}.png`});
    } else {
     const ids = state.policies.map(policy=>policy.id);
     for(const policy of state.policies){
      const id=`insurance-home-card-${policy.id}`;
      await logos(page,id);
      await expect(page.getByTestId(`${id}-holder`)).toHaveText(policy.holder.toLocaleUpperCase('es'));
      await expect(page.getByTestId(`${id}-number`)).toHaveText('Póliza ••••'+policy.number.replace(/[^a-zA-Z0-9]/g,'').slice(-4));
      await settle(page);
      const row=(await page.getByTestId(`insurance-select-${policy.id}`).boundingBox())!;
      const card=(await page.getByTestId(id).boundingBox())!;
      expect(card.y-row.y-row.height).toBeCloseTo(8,0);
      const renew=page.getByTestId(`insurance-renew-${policy.id}`);
      if(await renew.count()){const box=(await renew.boundingBox())!;expect(box.y+box.height).toBeLessThanOrEqual(card.y);}
     }
     const firstCard=(await page.getByTestId('insurance-home-card-policy-demo').boundingBox())!;
     const lastCard=(await page.getByTestId(`insurance-home-card-${ids.at(-1)}`).boundingBox())!;
     const add=(await page.getByTestId('insurance-add-policy').boundingBox())!;
     expect(add.y).toBeGreaterThanOrEqual(lastCard.y+lastCard.height);
     if(count===1) {
      await page.screenshot({path:`${output}/home-initial-${width}.png`});
      await page.getByTestId('insurance-home-card-policy-demo').scrollIntoViewIfNeeded();
      await expect(page.getByTestId('insurance-home-card-policy-demo')).toBeInViewport({ratio:.99});
     }
     if(count===2) await page.getByTestId('insurance-home-card-policy-second').scrollIntoViewIfNeeded();
     await page.screenshot({path:`${output}/home-${count}-${width}.png`});
     const selected=count===2?'policy-second':'policy-demo';
     await page.getByTestId(`insurance-select-${selected}`).click();
     await summary(page);
     if(count===1) await page.screenshot({path:`${output}/summary-${width}.png`});
     await page.getByTestId('insurance-service-coverage').click();
     await expect(page.getByTestId('insurance-popup')).toBeVisible();
     await page.getByTestId('insurance-coverage-hospitalization').click();
     await expect(page.getByTestId('insurance-service-detail')).toContainText(state.policies.find(p=>p.id===selected)!.coverage);
     await page.getByTestId('insurance-popup-back').click();
     await expect(page.getByTestId('insurance-coverage-hospitalization')).toBeVisible();
     await page.getByTestId('insurance-popup-close').click();
     await expect(page.getByTestId('insurance-popup')).toHaveCount(0);
     await summary(page);
     await page.getByTestId('insurance-service-network').click();
     await expect(page.getByTestId('insurance-network-popup')).toBeVisible();
     await page.getByTestId('insurance-network-doctors').click();
     await page.getByTestId('insurance-network-popup').getByTestId('directory-close').click();
     await expect(page.getByTestId('insurance-network-popup')).toHaveCount(0);
     await summary(page);
     await page.getByTestId('insurance-detail-back').click();
     await expect(page.getByTestId('insurance-home-card-policy-demo')).toBeVisible();
     await expect(page.getByTestId('insurance-add-policy')).toHaveCount(1);
     if(count===2) await expect(page.getByTestId('insurance-home-card-policy-second')).toHaveCount(1);
     reports.push({width,count,firstCard,add,checks:'home gap8;renewal clear;add below;summary two76pxrows;coverage and network return;logos;data'});
    }
    expect(await stored(page)).toBe(original);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)).toBe(false);
    expect(errors).toEqual([]);expect(forbidden).toEqual([]);
    if(count===0)reports.push({width,count,checks:'empty home and add only'});
   } finally {await context.close();}
  }
  await writeFile(`${output}/result-320.json`,JSON.stringify(reports,null,2));
  console.log(JSON.stringify({passed:true,cases:reports.length,output}));
 } finally {await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
