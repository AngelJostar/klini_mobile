'use strict';
const $=id=>document.getElementById(id), screenEl=$('screen'), modal=$('overlay');
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const steps=[
 ['Abre el expediente','En Archivo, abre Expediente clínico y pulsa «Agregar registro».'],
 ['Elige el tipo','Selecciona «Laboratorio» o explora las otras categorías en «Más tipos».'],
 ['Completa la ficha','Escribe el nombre y revisa los datos. «Orden» solo cambia cómo se muestra el historial.'],
 ['Adjunta un archivo','Elige una foto o un PDF. Para probar sin archivos personales, usa el PDF de ejemplo.'],
 ['Revisa y guarda','Puedes anclar el registro y añadir una nota. Al terminar, pulsa «Guardar registro».'],
 ['Confirma el resultado','El registro se resalta unos segundos. Ábrelo para revisar los datos o búscalo en «Anclados».']
];
const types=['Consulta','Receta','Medicamento','Laboratorio','Parámetro corporal','Documento','Estudio de imagen','Vacuna','Nota de evolución','Procedimiento','Hospitalización'];
const captions=['Motivo de consulta','Nombre de la receta','Nombre del medicamento','Nombre del estudio','Parámetro corporal','Nombre del documento','Nombre del estudio','Nombre de la vacuna','Título de la nota','Nombre del procedimiento','Motivo de ingreso'];
const samples=['Consulta de seguimiento','Receta de control','Nombre del medicamento','Perfil de lípidos','','Informe médico','Radiografía de tórax','Influenza','Seguimiento mensual','Curación','Ingreso programado'];
const params={'Frecuencia cardiaca':'lpm','Peso':'kg','Presión arterial':'mmHg','Glucosa':'mg/dL','Oxigenación':'%','Temperatura':'°C','Pasos':'pasos','Sueño':'h'};
const fields={cond:'Padecimiento',type:'Tipo de registro',date:'Fecha',spec:'Especialidad',place:'Institución u hospital',order:'Orden'};
const first={cond:'Sin asociar',spec:'Seleccionar',place:'Seleccionar'};
const any={cond:'Todos',type:'Todos',date:'Cualquier fecha',spec:'Todas',place:'Cualquiera'};
const base={cond:['Colesterol alto','Hipertensión arterial','Diabetes','Asma'],type:types,spec:['Cardiología','Medicina general','Endocrinología','Neurología','Nutrición'],place:['Hospital del Valle','Laboratorio Central','Consultorio Roma','Centro de Salud Roma','Domicilio'],order:['Más recientes','Más antiguos']};
const exampleDate='2026-12-27';
function today(){const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
function dateText(s,mode='long'){
 const [y,m,d]=s.split('-').map(Number),month='enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ')[m-1];
 if(mode==='month')return month[0].toUpperCase()+month.slice(1)+' de '+y;
 return d+' '+month.slice(0,3)+(mode==='short'?'':' '+y);
}
const freshFilters=()=>({cond:[],type:[],date:'',spec:'',place:'',order:base.order[0]});
const blank=()=>({name:'',type:'',date:today(),spec:'',place:'',cond:[],pin:false,note:'',doctor:'',dose:'',freq:'',time:'09:00',value:'',lower:'',file:null});
const seed=()=>[
 ['Consulta de cardiología','Consulta','2026-12-22','Dra. Ana Torres','Cardiología','Hospital del Valle',['Hipertensión arterial'],true],
 ['Receta médica','Receta','2026-12-22','Losartán','Cardiología','Hospital del Valle',['Hipertensión arterial'],false],
 ['Perfil de lípidos','Laboratorio','2026-12-18','Laboratorio Central','Cardiología','Laboratorio Central',['Colesterol alto'],false],
 ['Nota de evolución','Nota de evolución','2026-12-08','Dr. Luis Vega','Medicina general','Consultorio Roma',[],true],
 ['Frecuencia cardiaca','Parámetro corporal','2026-12-02','72 lpm · Apple Watch','','Domicilio',[],false],
 ['Consulta de neurología','Consulta','2026-11-25','Dr. Luis Vega','Neurología','Consultorio Roma',[],false],
 ['Vacuna contra influenza','Vacuna','2026-11-19','Centro de Salud Roma','Medicina general','Centro de Salud Roma',[],false]
].map(([name,type,date,subtitle,spec,place,cond,pin],i)=>({...blank(),id:i+1,name,type,date,subtitle,spec,place,cond,pin,value:i===4?'72':''}));
let records=seed(),sequence=10,step=1,page='list',draft=null,dirty=false,filters=freshFilters(),tab=0,query='',expanded=false,review=false,highlight=0,timer,editing=null,filterEdit=null,opts=[],selected,detailsId=0,editReturn='',url='',oldScroll=0,modalOpener=null;
const elButton=(act,label,cls='',atts='')=>'<button type="button" data-a="'+act+'" class="'+cls+'" '+atts+'>'+label+'</button>';
const topTitle=(title,back='',close='close')=>'<header class="head'+(back?' center':'')+'">'+(back?elButton(back,'Atrás'):'')+'<h2>'+esc(title)+'</h2>'+elButton(close,'Cerrar')+'</header>';
const cta=(act,text)=>elButton(act,text,'cta');
const row=(a,name,value,muted=false)=>elButton(a,'<b>'+esc(name)+'</b><span class="'+(muted?'none':'')+'">'+esc(value)+'</span>','line');
const line=(a,text)=>elButton(a,esc(text),'line pick');
const link=(a,text)=>elButton(a,esc(text),'line link');
const field=(id,label,val='',hint='',attrs='')=>'<label><span class="caption">'+esc(label)+'</span><input id="'+id+'" value="'+esc(val)+'" placeholder="'+esc(hint)+'" '+attrs+'></label>';
const head=s=>'<h2 class="phrase">'+esc(s)+'</h2>';
function guide(){
 const html=steps.map(([label,hint],i)=>elButton('jump:'+i,'<span>'+pad(i+1)+'</span>'+label+(i+1===step?'<small>'+hint+'</small>':''),'stage',i+1===step?'aria-current="step"':'')).join('');
 $('guide').innerHTML=html;
 $('steps').textContent='Demo · '+step+' de 6';
 return html;
}
function sheet(view,number,header,body,footer='',tall=false){
 closeModal();step=number;page=view;guide();
 screenEl.innerHTML='<div class="veil"></div><section class="sheet'+(tall?' tall':'')+'"><div class="grip"></div>'+header+'<div class="body" id="content">'+body+'</div>'+(footer?'<footer class="foot">'+footer+'</footer>':'')+'</section>';
}
function popup(title,body,footer='',back='',close='dismiss'){
 if(!modal.childElementCount)modalOpener=document.activeElement;
 screenEl.inert=true;
 modal.innerHTML='<div class="veil" data-a="'+close+'"></div><section class="sheet auto" role="dialog" aria-modal="true" aria-label="'+esc(title)+'" tabindex="-1"><div class="grip"></div>'+topTitle(title,back,close)+'<div class="body">'+body+'</div><footer class="foot">'+footer+'</footer></section>';
 modal.querySelector('section').focus({preventScroll:true});
}
function closeModal(){
 if(url){URL.revokeObjectURL(url);url=''}
 screenEl.inert=false;modal.innerHTML='';
 if(modalOpener?.isConnected)modalOpener.focus({preventScroll:true});modalOpener=null;
}
function valueOf(f,k,isFilter=false){
 let v=f[k];if(k==='date'&&v){if(v.includes('|'))return v.split('|').map(d=>dateText(d,'short')).join(' – ');return /^\d{4}-/.test(v)?dateText(v):v}
 if(Array.isArray(v))v=v.length>1?v.length+' seleccionados':v[0];
 return v||(isFilter?any[k]:first[k]);
}
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function matches(r,f){
 const date=f.date;
 let ok=true;
 if(date){
   if(date.includes('|')){const [a,b]=date.split('|');ok=r.date>=a&&r.date<=b}
   else if(date==='Este año')ok=r.date.slice(0,4)===today().slice(0,4);
   else if(date==='Hoy'||date.startsWith('Últimos')){
     const d=new Date();d.setDate(d.getDate()-(date==='Hoy'?0:date.includes('7')?6:29));
     ok=r.date>=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())&&r.date<=today();
   }else ok=r.date===date;
 }
 return ok&&(!tab||r.pin)&&(!f.cond.length||f.cond.some(c=>r.cond.includes(c)))&&(!f.type.length||f.type.includes(r.type))&&(!f.spec||r.spec===f.spec)&&(!f.place||r.place===f.place)&&norm([r.name,r.type,r.subtitle,r.place,r.doctor,r.spec,...r.cond].join(' ')).includes(norm(query.trim()));
}
function list(){
 sheet('list',highlight?6:1,topTitle('Expediente clínico'),
 '<div class="rowbar"><div class="seg">'+['Todo','Anclados'].map((v,i)=>elButton('tab:'+i,v,'','aria-pressed="'+(tab===i)+'"')).join('')+'</div>'+elButton('filter','Filtros','text')+'</div><input id="search" type="search" placeholder="Buscar en mi expediente" aria-label="Buscar en mi expediente" value="'+esc(query)+'"><div class="chips" id="chips"></div><div id="rows"></div>',
 '<div id="saved" role="status"></div>'+cta('create','Agregar registro'));
 showRows();
}
function showRows(){
 const res=records.filter(r=>matches(r,filters)).sort((a,b)=>a.date.localeCompare(b.date)*(filters.order===base.order[0]?-1:1));
 $('chips').innerHTML=Object.keys(any).filter(k=>filters[k].length).map(k=>elButton('clear:'+k,esc(valueOf(filters,k,true))+' · Quitar')).join('');
 let month='',html='';
 for(const r of res){
   const m=dateText(r.date,'month');
   if(m!==month){html+='<div class="month"><h3>'+m+'</h3>'+(!month?elButton('sort',filters.order,'order'):'')+'</div>';month=m}
   html+=elButton('open:'+r.id,'<div><strong>'+esc(r.name)+'</strong><small>'+esc(r.subtitle||r.type)+'</small></div><time>'+dateText(r.date,'short')+'</time>','record'+(highlight===r.id?' new':''),'id="record'+r.id+'"');
 }
 $('rows').innerHTML=html||'<div class="noresults"><h3>Sin coincidencias</h3><p>Prueba otra búsqueda o ajusta los filtros.</p>'+elButton('all','Ver todo','text')+'</div>';
 if(highlight&&$('record'+highlight)){
   $('saved').innerHTML='<p class="toast">Registro guardado</p>';
   const item=$('record'+highlight),body=$('content');
   if(item.getBoundingClientRect().bottom>body.getBoundingClientRect().bottom)body.scrollTop+=item.getBoundingClientRect().top-body.getBoundingClientRect().top-56;
 }
}
function endHighlight(){
 clearTimeout(timer);highlight=0;
 if($('saved'))$('saved').innerHTML='';
 screenEl.querySelector('.new')?.classList.remove('new');
}
function choose(){
 sheet('types',2,topTitle('Agregar registro','leave'),head('¿Qué quieres agregar?')+types.slice(0,expanded?types.length:6).map((t,i)=>line('type:'+i,t)).join('')+link('more',expanded?'Menos tipos':'Más tipos'));
}
function parameter(){
 sheet('param',2,topTitle('Parámetro corporal','backTypes'),Object.entries(params).map(([p,u],i)=>row('param:'+i,p,u,true)).join(''));
}
function setType(t,param=''){
 if(draft.type===types[4]&&t!==types[4])draft.name=draft.oldName||'';
 if(t===types[4]){
   if(!param){parameter();return}
   if(draft.type!==t)draft.oldName=draft.name;
   if(param!==draft.name){draft.value='';draft.lower=''}
   draft.name=param;
 }
 draft.type=t;form();
}
function form(){
 const d=draft,idx=types.indexOf(d.type),metric=idx===4;
 let body='<label class="caption" for="name">'+captions[idx]+'</label><div class="titlebox">'+(metric?elButton('metric',esc(d.name),'','id="name" style="flex:1;text-align:left;padding-left:12px;font-weight:600"'):'<input id="name" autocomplete="off" maxlength="100" placeholder="Ej. '+esc(samples[idx])+'" value="'+esc(d.name)+'">')+elButton('pin',d.pin?'Anclado':'Anclar','mini','aria-pressed="'+d.pin+'"')+'</div>';
 if(metric){
   const bp=d.name==='Presión arterial',num='inputmode="decimal" maxlength="8"';
   body+='<div class="inline">'+field('value',bp?'Sistólica':('Valor en '+params[d.name]),d.value,'',num)+(bp?field('lower','Diastólica',d.lower,'',num):'')+field('time','Hora',d.time,'','type="time"')+'</div>';
 }
 body+=Object.keys(fields).map(k=>row('edit:'+k,fields[k],valueOf(d,k),!d[k]?.length)).join('');
 body+=d.file?'<div class="attachment">'+elButton('preview',esc(d.file.name))+elButton('remove','Quitar','text')+'</div>':link('attach','Adjuntar foto o PDF'+(idx===5?' *':''));
 body+=link('details',d.doctor||d.note||d.dose||d.freq?'Editar detalles':'Más detalles');
 sheet('form',review||d.file?5:3,topTitle('Agregar registro','backTypes'),body,'<p class="warn" id="warning" role="alert"></p>'+cta('save','Guardar registro'),true);
}
function attach(){
 step=4;guide();
 popup('Adjuntar al registro',line('input:camera','Tomar foto')+line('input:photos','Elegir de Fotos')+line('input:pdf','Seleccionar PDF')+link('sample','Usar PDF de ejemplo')+'<div id="fileError" class="warn" role="alert"></div>',elButton('dismiss','Cancelar','cta soft'));
}
function attachFile(file){
 draft.file=file;
 if(!draft.name.trim()&&draft.type==='Documento')draft.name=file.name.replace(/\.[^.]+$/,'').slice(0,100);
 review=dirty=true;form()
}
function sampleFile(){
 const data=Uint8Array.from(atob('__PDF__'),c=>c.charCodeAt(0));
 return new File([data],'Perfil de lípidos.pdf',{type:'application/pdf'});
}
function preview(file){
 url=URL.createObjectURL(file);
 const img=file.type.startsWith('image/');
 const sample=file.name==='Perfil de lípidos.pdf'&&file.size===sampleFile().size;
 const body=img?'<img alt="Vista del adjunto" class="preview" src="'+url+'">':sample?'<h3>Perfil de lípidos</h3><p class="tip">Hospital del Valle · 27 dic 2026</p><p class="tip">PDF de demostración sin resultados clínicos.</p>':'<p class="tip">PDF · '+Math.ceil(file.size/1024)+' kB</p>';
 popup('Archivo adjunto',body+'<p class="tip">'+esc(file.name)+'</p><a download="'+esc(file.name)+'" href="'+url+'">Descargar archivo</a>',cta('dismiss','Volver'));
}
function details(){
 const d=draft;
 popup('Más detalles',field('doctor','Nombre del médico',d.doctor,'Opcional','maxlength="90"')+(d.type==='Medicamento'?field('dose','Dosis',d.dose,'Opcional','maxlength="45"')+field('freq','Frecuencia',d.freq,'Opcional','maxlength="60"'):'')+'<label><span class="caption">Nota</span><textarea id="note" maxlength="600" placeholder="Escribe un detalle opcional">'+esc(d.note)+'</textarea></label>',cta('doneDetails','Listo'));
}
function save(){
 const d=draft,metric=d.type===types[4],bp=d.name==='Presión arterial';
 const warn=(id,message)=>{if(id)$(id).focus();$('warning').textContent=message};
 if(!d.name.trim())return warn('name','Escribe un nombre para el registro.');
 const valid=v=>/^\d+(?:[.,]\d+)?$/.test(v.trim());
 if(metric&&(!valid(d.value)||(bp&&!valid(d.lower))||!d.time))return warn(!valid(d.value)?'value':bp&&!valid(d.lower)?'lower':'time','Completa la medición y la hora.');
 if(d.type==='Documento'&&!d.file)return warn(null,'Adjunta una foto o un PDF para guardar el documento.');
 const subtitle=metric?d.value+(bp?'/'+d.lower:'')+' '+params[d.name]+' · '+d.time:d.type;
 const record={...d,name:d.name.trim(),subtitle,id:++sequence};
 delete record.order;delete record.oldName;
 if(!metric){record.value='';record.lower='';record.time=''}
 if(d.type!=='Medicamento'){record.dose='';record.freq=''}
 records.unshift(record);
 filters.order=d.order;
 if(!matches(record,filters)){tab=0;query='';filters={...freshFilters(),order:d.order}}
 draft=null;dirty=false;highlight=record.id;list();timer=setTimeout(endHighlight,4500);
}
function detail(id){
 detailsId=id;
 const r=records.find(item=>item.id===id);
 const datum=(k,v)=>v?'<div class="line"><b>'+esc(k)+'</b><span class="none">'+esc(v)+'</span></div>':'';
 let body='<div class="inline" style="justify-content:space-between"><h2 class="phrase">'+esc(r.name)+'</h2>'+elButton('toggleSaved',r.pin?'Anclado':'Anclar','mini','aria-pressed="'+r.pin+'"')+'</div><p class="caption">'+dateText(r.date)+'</p>'+datum('Tipo',r.type)+datum('Padecimiento',r.cond.join(', ')||'Sin asociar')+datum('Especialidad',r.spec)+datum('Institución',r.place)+datum('Medición',r.value?r.subtitle:'')+datum('Médico',r.doctor||(/^Dra?\./.test(r.subtitle)?r.subtitle:''))+datum('Dosis',r.dose)+datum('Frecuencia',r.freq);
 if(r.note)body+='<p class="tip" style="white-space:pre-wrap">'+esc(r.note)+'</p>';
 if(r.file)body+=link('savedPreview',r.file.name);
 sheet('detail',6,topTitle('Expediente clínico','list','list'),body,cta('list','Volver al expediente'));
}
function filterPanel(){
 const rows=Object.keys(fields).map(k=>row('filterKey:'+k,fields[k],valueOf(filterEdit,k,true),!filterEdit[k].length||k==='order'&&filterEdit[k]===base.order[0])).join('');
 const n=records.filter(r=>matches(r,filterEdit)).length;
 popup('Filtros',rows,cta('apply','Ver '+n+(n===1?' registro':' registros'))+elButton('reset','Limpiar','ghost'));
}
function selectField(key,context){
 editing=key;editReturn=context;
 const filter=context==='filter',target=filter?filterEdit:draft;
 selected=Array.isArray(target[key])?[...target[key]]:target[key];
 opts=key==='date'?['Hoy','Últimos 7 días','Últimos 30 días','Este año']:[...base[key]];
 if(['cond','spec','place'].includes(key)){
   for(const r of [...records,...(draft?[draft]:[])]){
     for(const val of [r[key]].flat())if(val&&!opts.includes(val))opts.push(val)
   }
 }
 optionList();
}
function optionList(){
 const k=editing,filter=editReturn==='filter',multi=Array.isArray(selected);
 const neutral=(filter?any:first)[k];
 const opt=(v,i,on)=>elButton('opt:'+i,esc(v)+(on?'<span>Elegido</span>':''),'line pick'+(on?' select':''),'aria-pressed="'+on+'"');
 let body='';
 if(k==='date'&&!filter)body=field('when','Fecha del registro',selected,'','type="date" min="1900-01-01" max="9999-12-31"');
 else{
   if(neutral)body+=opt(neutral,-1,!selected?.length);
   body+=opts.map((o,i)=>opt(o,i,multi?selected.includes(o):o===selected)).join('');
   if(k==='date'){
    const [a,b]=selected.includes('|')?selected.split('|'):['',''];
    body+='<h3 style="margin:15px 0 0">Elegir intervalo</h3><div class="inline">'+field('since','Desde',a,'','type="date"')+field('until','Hasta',b,'','type="date"')+'</div>'
   }
   if(!filter&&['cond','spec','place'].includes(k)){
     const prompt={cond:'Nuevo padecimiento',spec:'Nueva especialidad',place:'Otra institución'};
     body+='<div class="inline"><input id="custom" maxlength="70" aria-label="'+prompt[k]+'" placeholder="'+prompt[k]+'">'+elButton('custom','Agregar','mini')+'</div>';
   }
 }
 if(k==='order')body+='<p class="tip">Solo cambia el orden de los registros en el expediente.</p>';
 popup(fields[k],body+'<p id="bad" role="alert" class="warn"></p>',cta('ok','Listo'),filter?'filtersBack':'','dismiss');
}
function applySelection(){
 const filter=editReturn==='filter';
 if(editing==='date'&&!filter){
   if(!$('when').value||!$('when').validity.valid){$('bad').textContent='Elige una fecha válida.';return}
   selected=$('when').value;
 }
 if(filter&&editing==='date'&&($('since').value||$('until').value)){
   const a=$('since').value,b=$('until').value;
   if(!a||!b||a>b){$('bad').textContent='Elige un inicio y un fin en orden cronológico.';return}
   selected=a===b?a:a+'|'+b;
 }
 if(filter){filterEdit[editing]=selected;filterPanel();return}
 dirty=true;
 if(editing==='type'&&selected!==draft.type){setType(selected);return}
 draft[editing]=selected;form();
}
function dismiss(){
 closeModal();
 if(page==='form'){step=review||draft.file?5:3;guide()}
}
function leave(next){
 if(dirty&&draft){
   popup('¿Descartar cambios?','<p class="tip">Tu registro aún no se ha guardado.</p>',cta('dismiss','Seguir editando')+elButton('discard:'+next,'Descartar cambios','ghost'));
 }else discard(next);
}
function discard(next){
 dirty=false;draft=null;review=false;
 if(next==='list')list();else jump(Number(next));
}
function jump(n){
 endHighlight();closeModal();draft=null;tab=0;query='';filters=freshFilters();dirty=review=expanded=false;
 records=records.filter(r=>!r.demo);
 if(n===0){list();return}
 draft={...blank(),order:filters.order};
 if(n===1){choose();return}
 Object.assign(draft,{name:'Perfil de lípidos',date:exampleDate,type:'Laboratorio',spec:'Cardiología',cond:['Colesterol alto'],place:'Hospital del Valle'});
 if(n>=4){draft.pin=true;draft.file=sampleFile();review=true}
 if(n===5){draft.demo=true;save();return}
 form();if(n===3)attach();
}
function action(act,key){
 const i=Number(key),record=records.find(r=>r.id===detailsId);
 switch(act){
 case 'steps':popup('Seis pasos','<div id="guideMobile">'+guide()+'</div><p class="tip">Usa datos de ejemplo. Al recargar la página se borra la sesión.</p>');break;
 case 'jump':leave(key);break;
 case 'discard':discard(key);break;
 case 'list':endHighlight();list();$('content').scrollTop=oldScroll;break;
 case 'leave':leave('list');break;
 case 'close':
   if(page!=='list'){leave('list');break}
   endHighlight();page='home';step=1;guide();
   screenEl.innerHTML='<div class="home">'+cta('list','Expediente clínico')+'</div>';break;
 case 'dismiss':dismiss();break;
 case 'tab':endHighlight();tab=i;list();break;
 case 'sort':endHighlight();filters.order=base.order[Number(filters.order===base.order[0])];showRows();break;
 case 'filter':filterEdit={...filters};filterPanel();break;
 case 'reset':filterEdit=freshFilters();filterPanel();break;
 case 'filtersBack':filterPanel();break;
 case 'apply':endHighlight();filters=filterEdit;list();break;
 case 'clear':filters[key]=freshFilters()[key];showRows();break;
 case 'all':filters=freshFilters();query='';tab=0;list();break;
 case 'open':endHighlight();oldScroll=$('content').scrollTop;detail(i);break;
 case 'toggleSaved':record.pin=!record.pin;detail(detailsId);break;
 case 'savedPreview':preview(record.file);break;
 case 'create':
   endHighlight();dirty=review=expanded=false;draft={...blank(),order:filters.order};choose();break;
 case 'backTypes':if(page==='param'&&draft.type){form()}else choose();break;
 case 'more':expanded=!expanded;choose();if(expanded)$('content').scrollTop=$('content').scrollHeight;break;
 case 'type':setType(types[i]);break;
 case 'metric':parameter();break;
 case 'param':setType('Parámetro corporal',Object.keys(params)[i]);break;
 case 'pin':
   dirty=true;draft.pin=!draft.pin;
   const pin=screenEl.querySelector('[data-a=pin]');pin.textContent=draft.pin?'Anclado':'Anclar';pin.setAttribute('aria-pressed',String(draft.pin));break;
 case 'edit':selectField(key,'form');break;
 case 'filterKey':selectField(key,'filter');break;
 case 'custom':{
   const val=$('custom').value.trim();if(!val){$('bad').textContent='Escribe un nombre.';return}
   let v=opts.find(o=>norm(o)===norm(val));if(!v){v=val;opts.push(val)}
   selected=Array.isArray(selected)?[...new Set([...selected,v])]:v;
   optionList();modal.querySelector('.body').scrollTop=10000;break;
 }
 case 'opt':{
   const body=modal.querySelector('.body'),scroll=body.scrollTop;
   if(Array.isArray(selected))selected=i<0?[]:selected.includes(opts[i])?selected.filter(v=>v!==opts[i]):[...selected,opts[i]];
   else selected=i<0?'':opts[i];
   optionList();modal.querySelector('.body').scrollTop=scroll;break;
 }
 case 'ok':applySelection();break;
 case 'attach':attach();break;
 case 'input':$(key).click();break;
 case 'sample':attachFile(sampleFile());break;
 case 'remove':draft.file=null;dirty=true;review=false;form();break;
 case 'preview':preview(draft.file);break;
 case 'details':details();break;
 case 'doneDetails':
   for(const f of ['doctor','note','dose','freq'])if($(f))draft[f]=$(f).value.trim();
   dirty=review=true;form();break;
 case 'save':save();break;
 }
}
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-a]');if(!button)return;
 const [act,key]=button.dataset.a.split(':');action(act,key)
});
document.addEventListener('input',e=>{
 const id=e.target.id;
 if(id==='search'){endHighlight();query=e.target.value;showRows()}
 if(['name','value','lower','time'].includes(id)&&draft){draft[id]=e.target.value;dirty=true;$('warning').textContent=''}
});
for(const id of ['camera','photos','pdf'])$(id).addEventListener('change',e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 const ok=id==='pdf'?f.type==='application/pdf'||(!f.type&&/\.pdf$/i.test(f.name)):/^image\/(jpeg|png|webp|heic|heif|gif|avif|bmp)$/i.test(f.type);
 if(!ok){$('fileError').textContent='Selecciona una foto o un PDF válido.';return}
 attachFile(f);
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){
  if(modal.childElementCount)dismiss();
  else if(page==='detail')action('list');
  else if(page!=='home'&&page!=='list')leave('list');
 }
 if(e.key==='Enter'&&e.target.id==='custom'){e.preventDefault();action('custom')}
 if(e.key==='Tab'&&modal.childElementCount){
  const els=[...modal.querySelectorAll('button,input,textarea,a')],first=els[0],last=els[els.length-1];
  if(e.shiftKey&&(document.activeElement===first||document.activeElement===modal.querySelector('section'))){e.preventDefault();last.focus()}
  else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
 }
});
list();

