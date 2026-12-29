const {chromium}=require('../../reference/android-zip-review-2026-10-27/klini-mobile/node_modules/@playwright/test');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');
const file=pathToFileURL(path.resolve('output/registro/Klini_Agregar_registro.html')).href;
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
 const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'es-MX',hasTouch:true,isMobile:true});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 p.setDefaultTimeout(2600);
 const get=sel=>p.locator(sel),click=a=>get('[data-a="'+a+'"]:visible').last().click(),fill=(id,v)=>get('#'+id).fill(v);
 const shot=async i=>{
  await p.mouse.move(2,2);await p.waitForTimeout(180);
  console.log(i,await get('#content').evaluate(el=>[el.clientHeight,el.scrollHeight]),await get('#steps').innerText());
  await p.screenshot({path:'output/registro/pantallas/0'+i+'.png'});
 };
 await p.goto(file);
 await shot(1);await click('create');await shot(2);await click('type:3');
 await click('save');assert.match(await get('#warning').innerText(),/nombre/);
 await fill('name','Perfil de lípidos');
 for(const [k,i] of [['cond',0],['date',null],['spec',0],['place',0]]){
  await click('edit:'+k);if(i===null)await fill('when','2026-12-27');else await click('opt:'+i);
  await click('ok')
 }
 await shot(3);await click('attach');await shot(4);await click('sample');await click('pin');await shot(5);await click('save');await shot(6);
 assert.match(await get('#saved').innerText(),/guardado/);
 await click('tab:1');await click('open:11');await click('savedPreview');await click('dismiss');
 await click('list');await click('filter');await click('filterKey:type');await click('opt:3');await click('ok');await click('apply');
 assert.equal(await get('.record').count(),1);await click('tab:0');assert.equal(await get('.record').count(),2);
 await fill('search','perfil de lipidos');assert.equal(await get('.record').count(),2);
 await click('create');await click('type:5');await fill('name','Documento');await click('save');assert.match(await get('#warning').innerText(),/Adjunta/);
 await click('attach');await get('#photos').setInputFiles('output/registro/pantallas/01.png');
 await click('preview');assert.equal(await get('img.preview').count(),1);await click('dismiss');
 await click('remove');await click('attach');await get('#pdf').setInputFiles({name:'Estudio.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n')});await click('details');await fill('note','Prueba <script>');await click('doneDetails');await click('save');
 await click('open:12');assert.match(await get('#content').textContent(),/Prueba <script>/);await click('list');
 await click('create');await click('type:4');await click('param:2');await fill('value','118');await fill('lower','76');await click('save');await click('open:13');assert.match(await get('#content').innerText(),/118\/76 mmHg/);await click('list');
 await click('create');await click('more');await click('type:9');await fill('name','Prueba');await click('edit:type');await click('opt:2');await click('ok');assert.equal(await get('#name').inputValue(),'Prueba');
 await click('close');await click('discard:list');await click('steps');await click('jump:2');assert.equal(await get('#name').inputValue(),'Perfil de lípidos');
 for(const [width,height] of [[320,568],[375,667],[412,915],[390,844],[1280,800],[1440,960]]){
  await p.setViewportSize({width,height});
  for(let j=0;j<6;j++){
    await p.evaluate(j=>jump(j),j);
    const bounds=await p.evaluate(()=>[document.body.scrollWidth,document.querySelector('#content').scrollWidth-document.querySelector('#content').clientWidth,document.querySelector('#content').clientHeight]);
    assert.ok(bounds[0]<=width+1&&bounds[1]<=2&&bounds[2]>120,'bounds '+width+' '+j+' '+bounds);
    if(j===2&&(width===320||width===1280))await p.screenshot({path:'tmp/pdfs/ui'+width+'.png',scale:'css',fullPage:true})
  }
 }
 await p.setViewportSize({width:390,height:844});await p.waitForTimeout(4700);
 assert.equal(await get('.new').count(),0);assert.equal(await get('#saved').textContent(),'');assert.deepEqual(errors,[]);
 console.log('OK: navigation, attachments, details, filters, parameters, size, highlight timer.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

