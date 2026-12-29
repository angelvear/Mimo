'use strict';
const $ = s => document.querySelector(s);
const out = $('#content'), modal = $('dialog');
const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon = i => '<span aria-hidden="true" class="material-symbols-rounded">'+i+'</span>';
const btn = (act,label,i='',primary=false,id='') => `<button type="button" class="${primary?'primary':''}" ${act==="share"?'aria-label="Compartir"':""} data-action="${act}" data-id="${id}">${i?icon(i):''}${label}</button>`;
const tabs=['Descubrir','Favoritos','Solicitudes','Matches','Protectoras'];
let tab=0, items=[], requests=[], account={}, prefs={}, historyStack=[], busy=false, timer;
const token=localStorage.getItem('petgram_jwt');
const linkId=new URLSearchParams(location.search).get('ficha');
function notice(msg){
  const n=modal.open?$('dialog [role=alert]'):$('#notice');
  n.hidden=false;n.textContent=msg;clearTimeout(timer);timer=setTimeout(()=>{n.textContent='';n.hidden=true},4500);
}
function openBox(title,body){
  out.querySelectorAll('video').forEach(v=>v.pause());
  modal.innerHTML='<div class="row"><h2 id="heading">'+esc(title)+'</h2>'+btn('close','Cerrar')+'</div>'+body+'<div role="alert"></div>';
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
}
async function api(path='',method='GET',data){
  const headers={Authorization:'Bearer '+token};
  if(data && !(data instanceof FormData)){headers['Content-Type']='application/json';data=JSON.stringify(data)}
  const r=await fetch('/api/adoptions'+path,{method,headers,body:data});
  if(r.status===401){
    if(linkId) sessionStorage.setItem('mimoFicha',linkId);
    localStorage.removeItem('petgram_jwt');location.replace('/#adoptar');throw Error('Inicia sesión');
  }
  const body=await r.json().catch(()=>null);
  if(!r.ok)throw Error(body?.error || 'No se pudo completar la operación.');
  return body;
}
async function load(){
  [account,items,requests]=await Promise.all([api('/account'),api(),api('/requests')]);
  if(account.demo){
    account.answers=sessionStorage.getItem('mimoDemoProfile');
    items.forEach(a=>a.choice=sessionStorage.getItem('mimoDemoChoice:'+a.id));
  }
  prefs=JSON.parse(account.answers||'{}');
  prefs=forSpecies(prefs,prefs.species);
  items.forEach(a=>{
    a.d=JSON.parse(a.details);
    a.media=JSON.parse(a.gallery);
    if(!a.media.length)a.media=[{url:a.photo,video:false}];
  });
  if(tabs.length===5)tabs.push('Mis fichas');
  render();
}
const fields={
 housing:'Vivienda',garden:'Jardín o terraza',allowed:'Se permiten animales en casa',space:'Espacio adecuado',alone:'Horas fuera al día',walk:'Minutos diarios de paseo',energy:'Actividad',sport:'Practico deporte',travel:'Viajo con frecuencia',experience:'Experiencia previa',dogs:'Convivo con perros',cats:'Convivo con gatos',kids:'Convivo con niños',other:'Otros animales',allergy:'Hay alergias en casa',species:'Especie',size:'Tamaño',sex:'Sexo',special:'Acepto necesidades especiales',city:'Municipio',age:'Edad',breed:'Raza',name:'Nombre',story:'Historia y cuidados',health:'Salud y vacunas',photo:'Fotografía',message:'Presentación',adult:'Confirmo que tengo 18 años o más',body:'Mensaje',reason:'Motivo de la denuncia'
};
const options={housing:'Piso|Casa',species:'Perro|Gato|Conejo|Ave|Otro',size:'Pequeño|Mediano|Grande',sex:'Macho|Hembra',energy:'Baja|Media|Alta'};
function field(k,v='',type='',label=fields[k],required=false){
  const attrs=' name="'+k+'" '+(required?'required':'');
  if(type==='check')return '<label><input type="checkbox" '+attrs+(v?' checked':'')+'> '+esc(label)+'</label>';
  let input;
  if(type==='select'||type==='compat'){
    const opts=type==='compat'?'Sin evaluar|Sí|No':options[k];
    input='<select'+attrs+'>'+(required||type==='compat'?'':'<option value="">Sin preferencia</option>')+opts.split('|').map(o=>'<option '+(o===v?'selected':'')+'>'+o+'</option>').join('')+'</select>';
  }else if(type==='area')input='<textarea maxlength="600"'+attrs+'>'+esc(v)+'</textarea>';
  else input='<input '+attrs+' type="'+(type||'text')+'" value="'+esc(v)+'" maxlength="'+(k==='name'?60:40)+'" '+(type==='number'?'min="0" max="'+(k==='alone'?24:1440)+'"':'')+(type==='file'?' accept="image/jpeg,image/png,image/webp"':'')+'>';
  return '<label>'+esc(label)+input+'</label>';
}
const form=(action,body,text,id='')=>`<form data-form="${action}" data-id="${id}">${body}<button class="primary">${text}</button></form>`;
// El mismo catálogo define lo que ofrece el hogar y lo que necesita cada animal.
const care = {
  Perro: {time:'walk', label:'Minutos diarios de paseo', features:{
    garden:'Jardín o terraza', sport:'Actividad deportiva al aire libre'
  }},
  Gato: {time:'play', label:'Minutos diarios de juego', features:{
    protectedWindows:'Ventanas y balcones protegidos', climbing:'Rascadores y zonas altas'
  }},
  Conejo: {time:'roam', label:'Minutos diarios de movimiento libre', features:{
    rabbitSpace:'Zona segura para correr y saltar', chewing:'Espacio protegido para roer y explorar'
  }},
  Ave: {time:'interaction', label:'Minutos diarios de interacción', features:{
    flight:'Espacio seguro para volar', enrichment:'Perchas y juegos de exploración'
  }},
  Otro: {time:'dailyCare', label:'Minutos diarios de cuidados', features:{
    habitat:'Hábitat adaptado a la especie', climate:'Control de temperatura y humedad'
  }}
};
for(const spec of Object.values(care)){
  fields[spec.time]=spec.label;
  Object.assign(fields,spec.features);
}
const careKeys=Object.values(care).flatMap(spec=>[spec.time,...Object.keys(spec.features)]);
function forSpecies(data,species){
  const copy={...data},spec=care[species];
  for(const key of careKeys){
    if(key!==spec?.time && !Object.hasOwn(spec?.features||{},key))delete copy[key];
  }
  return copy;
}

function bindCareFields(values){
  const form=modal.querySelector('form');
  const selector=form.elements.species;
  const box=form.querySelector('[data-care]');
  const draft={...values};
  const publishing=form.dataset.form==='new';
  function refresh(){
    // Mantener borradores al cambiar de especie, pero enviar solo los campos visibles.
    box.querySelectorAll('input').forEach(input=>{
      draft[input.name]=input.type==='checkbox'?input.checked:input.value;
    });
    const spec=care[selector.value];
    if(!spec){
      box.innerHTML='<small>Elige una especie para ajustar las preguntas sobre su cuidado.</small>';
      return;
    }
    const checks=Object.keys(spec.features).map(key=>field(key,draft[key],'check')).join('');
    box.innerHTML='<h3>'+(publishing?'Necesidades':'Cuidados que puedes ofrecer')+' · '+esc(selector.value)+'</h3>'+
      field(spec.time,draft[spec.time],'number',spec.label,!publishing)+
      (publishing?'<small>Marca lo que necesita este animal.</small>':'')+checks;
  }
  selector.addEventListener('change',refresh);
  refresh();
}
function questionnaire(){
  const f=(k,t,req=false)=>field(k,prefs[k],t,fields[k],req);
  openBox('Tu hogar y tus preferencias',form('prefs',
    f('species','select')+'<div data-care aria-live="polite"></div>'+
    '<h3>Tu casa</h3>'+f('housing','select',true)+['allowed','space'].map(k=>f(k,'check')).join('')+
    '<h3>Rutina y familia</h3><div class="grid">'+f('alone','number',true)+f('energy','select',true)+'</div>'+f('other','')+'<div class="grid">'+
    ['travel','experience','kids','dogs','cats','allergy','special'].map(k=>f(k,'check')).join('')+'</div>'+
    '<h3>Qué buscas</h3><div class="grid">'+['size','sex'].map(k=>f(k,'select')).join('')+'</div>'+f('city','')+
    '<small>Usamos tus respuestas para ordenar las fichas. Solo se comparten con quien publica la ficha si confirmas una solicitud. En la cuenta de prueba usa datos ficticios.</small>',
    'Ver recomendaciones'));
  bindCareFields(prefs);
}
const weights={Convivencia:25,Tiempo:20,Actividad:20,Familia:15,Vivienda:10,Experiencia:10};
function match(a){
  const d=a.d,p=forSpecies(prefs,a.species),spec=care[a.species];
  if(!account.answers)return null;
  if(!p.allowed||!p.space||['dogs','cats','kids'].some(k=>p[k]&&d[k]==='No')||
    (a.species==='Perro'&&d.garden&&!p.garden)||d.experience&&!p.experience||d.special&&!p.special)return {blocked:true};
  const unknown=['dogs','cats'].some(k=>p[k]&&d[k]!=='Sí')||p.other;
  const timeShort=spec && p[spec.time]!=null && +p[spec.time]<+d[spec.time];
  const missing=Object.keys(spec?.features||{}).filter(k=>d[k]&&p[k]===false);
  const score={Convivencia:unknown ? .5:1,Tiempo:(timeShort||+p.alone>+d.alone) ? .25:p.travel ? .75:1,
    Actividad:p.energy===d.energy?1:.5,Familia:p.allergy||p.kids&&d.kids!=='Sí' ? .5:1,
    Vivienda:missing.length ? .5 : a.species==='Perro'&&p.housing==='Piso'&&!p.garden&&d.size==='Grande' ? .6:1,Experiencia:p.experience?1:.5};
  const points=Object.entries(weights).map(([k,w])=>[k,Math.round(score[k]*w),w]);
  return {value:points.reduce((sum,x)=>sum+x[1],0),points};
}
function summary(p){
  return Object.entries(p).filter(([k])=>Object.hasOwn(fields,k)).map(([k,v])=>esc(fields[k])+': '+esc(typeof v==='boolean'?(v?'Sí':'No'):v||'—')).join('<br>');
}
function details(a){
  const d=a.d,m=match(a),spec=care[a.species];
  return `<p>${esc(a.story)}</p><p>${esc(d.health)}</p><div class="tags">${Object.entries({dogs:'Perros',cats:'Gatos',kids:'Niños',energy:'Energía',size:'Tamaño'}).map(([k,l])=>'<span class="tag">'+l+' · '+esc(d[k]||'Sin evaluar')+'</span>').join('')}</div>
  ${Object.keys(spec?.features||{}).filter(k=>d[k]).map(k=>'<p>'+esc(fields[k])+'</p>').join('')}${d.experience?'Requiere experiencia. ':''}${d.special?'Necesidades especiales. ':''}
  ${spec&&d[spec.time]?'<p>'+esc(spec.label)+' · '+esc(d[spec.time])+'</p>':''}${d.alone?'Hasta '+esc(d.alone)+' h de soledad.':''}
  ${m?.points?'<h3>Compatibilidad orientativa · '+m.value+' %</h3>'+m.points.map(([k,v,w])=>k+' '+v+'/'+w).join(' · ')+'<p>Las compatibilidades sin evaluar necesitan confirmación. Quien publica la ficha toma la decisión final.</p>':''}`;
}
function publisher(a){
  if(a.demo)return 'Ficha de demostración';
  if(a.title)return a.title+' · Protectora verificada';
  return a.publisher==='foster'?'Casa de acogida':'Particular';
}
function actions(a){
  if(a.mine)return '';
  return '<div class="actions">'+btn('save',a.choice==='saved'?'Quitar':'Guardar','star',false,a.id)+
    (a.requested?btn('requests','Ver solicitud'):btn('interest','Me interesa','favorite',true,a.id))+'</div>';
}
// Editor de la galería. Las URL temporales solo viven mientras está abierto el formulario.
let selection=[];
function releaseFiles(){
  for(const entry of selection)if(entry.file)URL.revokeObjectURL(entry.url);
  selection=[];
}
modal.addEventListener('close',()=>{if(!modal.open)releaseFiles()});
function mediaPicker(){
  return `<fieldset class="media-picker"><legend>Fotos y vídeos</legend>
  <small>Elige hasta 10 archivos. La primera foto será la portada. Las imágenes y los vídeos serán públicos.</small>
  <label class="picker">Añadir fotos o vídeos<input type="file" name="photo" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"></label>
  <small>JPG, PNG o WebP hasta 10 MB. MP4 o WebM hasta 50 MB. Máximo 200 MB por subida.</small>
  <div class="previews"></div></fieldset>`;
}
function bindPicker(a){
  releaseFiles();
  selection=a?a.media.map((m,i)=>({...m,index:i})):[];
  const input=modal.querySelector('[name=photo]'),list=modal.querySelector('.previews');
  function draw(){
    list.innerHTML=selection.map((m,i)=>`<div class="preview">
      ${m.video?'<video muted playsinline controls preload="metadata" src="'+esc(m.url)+'"></video>':'<img src="'+esc(m.url)+'" alt="Foto '+(i+1)+'">'}
      <div class="row"><small>${m.video?'Vídeo':i===0?'Portada':'Foto'} · ${i+1}</small>
      ${!m.video&&i?'<button type="button" data-cover="'+i+'">Usar de portada</button>':''}
      <button type="button" data-remove="${i}" aria-label="Quitar archivo ${i+1}">${icon('delete')}</button></div></div>`).join('');
  }
  function ensureCover(){
    const i=selection.findIndex(m=>!m.video);
    if(i>0)selection.unshift(...selection.splice(i,1));
  }
  input.onchange=()=>{
    const files=[...input.files];input.value='';
    if(files.length+selection.length>10)return notice('Puedes añadir hasta 10 archivos.');
    for(const f of files){
      if(!input.accept.split(',').includes(f.type)||!f.size)return notice('Elige fotos JPG, PNG, WebP o vídeos MP4 y WebM.');
      if(f.size>(f.type.startsWith('video/')?50:10)*1048576)return notice('Máximo 10 MB por foto y 50 MB por vídeo.');
    }
    for(const file of files)selection.push({url:URL.createObjectURL(file),file,video:file.type.startsWith('video/')});
    ensureCover();draw();
  };
  list.onclick=e=>{
    const button=e.target.closest('button');
    if(!button)return;
    if(button.hasAttribute('data-remove')){
      const [m]=selection.splice(+button.dataset.remove,1);
      if(m.file)URL.revokeObjectURL(m.url);
      ensureCover();
    }else selection.unshift(...selection.splice(+button.dataset.cover,1));
    draw();
  };
  draw();
}
async function uploadMedia(f,data,id){
  if(!selection.length||selection[0].video)throw Error('Añade al menos una foto para la portada.');
  if(selection.reduce((total,m)=>total+(m.file?.size||0),0)>200*1048576)throw Error('Máximo 200 MB por subida.');
  data.delete('photo');
  let next=0;
  const order=selection.map(m=>{
    if(!m.file)return m.index;
    data.append('photo',m.file);
    return --next;
  });
  if(id){
    data.set('order',order.join(','));
    data.set('original',items.find(a=>a.id===id).gallery);
  }
  const submit=f.querySelector('.primary'),label=submit.textContent;
  submit.textContent='Subiendo archivos…';
  const controls=[...modal.querySelectorAll('input,button,select,textarea')];
  controls.forEach(el=>el.disabled=true);
  const prevent=e=>e.preventDefault();
  modal.addEventListener('cancel',prevent);
  try{await api(id?'/'+id+'/gallery':'','POST',data)}
  finally{
    modal.removeEventListener('cancel',prevent);
    controls.forEach(el=>el.disabled=false);submit.textContent=label;
  }
}
function gallery(a){
  const count=a.media.length;
  return `<div class="gallery" data-gallery="${a.id}" data-index="0">
    <div class="frame">${frame(a,0)}</div>
    ${count>1?`<button type="button" aria-label="Anterior" data-step="-1">${icon('chevron_left')}</button>
      <button type="button" aria-label="Siguiente" data-step="1">${icon('chevron_right')}</button>
      <span class="counter" aria-live="polite">1 / ${count}</span>`:''}</div>`;
}
function frame(a,i){
  const m=a.media[i];
  return m.video?`<video controls playsinline preload="metadata" src="${esc(m.url)}"></video>`:
    `<img src="${esc(m.url)}" alt="${esc(a.name)} · Foto ${i+1}">`;
}
function step(box,delta){
  const a=items.find(a=>a.id===box.dataset.gallery);
  if(!a||a.media.length<2)return;
  const i=(Number(box.dataset.index)+a.media.length+delta)%a.media.length;
  box.dataset.index=i;
  box.querySelector('.frame').innerHTML=frame(a,i);
  box.querySelector('.counter').textContent=(i+1)+' / '+a.media.length;
}
document.addEventListener('click',e=>{
  const control=e.target.closest('[data-step]');
  if(control)step(control.closest('.gallery'),Number(control.dataset.step));
});
document.addEventListener('keydown',e=>{
  if(!['ArrowLeft','ArrowRight'].includes(e.key)||e.target.closest('input,textarea,select,video'))return;
  const box=modal.open?modal.querySelector('.gallery'):out.querySelector('.gallery');
  if(box)step(box,e.key==='ArrowRight'?1:-1);
});
modal.addEventListener('close',()=>modal.querySelectorAll('video').forEach(v=>v.pause()));
function showDetail(a){
  openBox(a.name+' · '+a.age,`${gallery(a)}<p>${esc([a.species,a.d.breed,a.d.sex,a.city,a.status].filter(Boolean).join(' · '))}</p>
  <b>${esc(publisher(a))}</b>${details(a)}${actions(a)}<div class="row">${btn('share','Compartir','share',false,a.id)}${a.demo||a.mine?'':btn('report','Denunciar','flag',false,a.id)}</div>`);
}
function card(a,count){
  const d=a.d,m=match(a);
  return `<article class="card" data-id="${a.id}">
  <div class="photo">${gallery(a)}<span class="tag">${a.demo?'Demostración':esc(a.status)}</span>${btn('share','<span class="wide">Compartir</span>','share',false,a.id)}</div>
  <div class="info"><div class="row"><small>${esc(publisher(a))}</small>${m?.points?'<span class="tag score">'+m.value+' % compatible</span>':''}</div>
  <h2>${esc(a.name)}</h2><b>${esc([a.d.breed||a.species,a.age,d.sex].filter(Boolean).join(' · '))}</b>
  <small>${esc(a.city)} · ${count} por ver</small>
  <p>${esc(a.story.slice(0,170))}${a.story.length>170?'…':''}</p>
  <div class="tags">${d.energy?'<span class="tag">Energía '+esc(d.energy.toLowerCase())+'</span>':''}${['dogs','cats','kids'].map((k,i)=>d[k]==='Sí'?'<span class="tag">Con '+['perros','gatos','niños'][i]+'</span>':'').join('')}</div>
  ${btn('details','Ficha completa','expand_less',false,a.id)}</div></article>
  <div class="actions">${btn('undo','Volver','undo').replace('<button','<button '+(!historyStack.length?'disabled':''))}${btn('pass','Pasar','close',false,a.id)}${btn('save','Guardar','star',false,a.id)}${btn('interest','Me interesa','favorite',true,a.id)}</div>
  <p class="hint">Desliza la foto a la izquierda para pasar, a la derecha para mostrar interés o hacia arriba para ver la ficha.</p>`;
}

function row(a,extra=''){
  return `<article class="panel"><div class="row"><img class="thumb" src="${esc(a.photo)}" alt=""><b>${esc(a.name)} · ${esc(a.city||a.status)}</b>${a.city?btn('details','Ver ficha','',false,a.id):''}</div>${extra}</article>`;
}
function requestRow(r){
  const button=(act,l)=>btn(act,l,'',false,r.id);
  return row(r,`<small>${r.incoming?'Solicitud recibida':'Solicitud enviada'}</small><p>${esc(r.message)}</p><details><summary>Perfil compartido</summary>${summary(JSON.parse(r.profile))}</details>
  ${r.status==='Match'?'<h3>¡Habéis hecho Match!</h3><p>Ya podéis conoceros. La adopción aún no está aprobada.</p>':''}
  <div class="tags">${['Match','Más información'].includes(r.status)?button('chat','Conversación'):''}
  ${!r.incoming?button('withdraw','Retirar solicitud'):['Pendiente','Más información','Match'].includes(r.status)?
  (r.status==='Match'?'':button('Match','Aceptar')+button('Más información','Pedir información'))+button('Descartada','Descartar'):''}</div>`);
}
const empty=t=>'<div class="panel">'+t+'</div>';
function render(){
  $('main nav').innerHTML=tabs.map((name,i)=>btn('tab',name,'',false,i).replace('<button','<button '+(tab===i?'aria-current="page"':''))).join('');
  const nav=$('main nav'),current=$('main nav [aria-current]');
  nav.scrollLeft=current.offsetLeft-nav.offsetLeft-(nav.clientWidth-current.offsetWidth)/2;
  const saved=items.filter(a=>a.choice==='saved');
  const deck=items.filter(a=>!a.mine&&!a.choice&&!a.requested&&!match(a)?.blocked&&
    ['species','size','sex','city'].every(k=>!prefs[k]||prefs[k].trim().toLowerCase()===(a[k]||a.d[k]||'').toLowerCase()))
    .sort((a,b)=>Number(a.demo)-Number(b.demo)||(match(b)?.value||0)-(match(a)?.value||0));
  const shelters=[...new Set(items.filter(a=>a.title).map(a=>a.title))];
  if(tab===0){
    out.innerHTML=
    (deck.length?card(deck[0],deck.length):empty('<h2>No hay más fichas</h2><p>Revisa tus preferencias o recupera las que has pasado.</p><div class="tags">'+btn('prefs','Preferencias')+(historyStack.length?btn('undo','Volver'):'')+(items.some(a=>a.choice==='passed')?btn('reset','Revisar descartadas'):'')+'</div>'));
    if(deck.length)swipe(deck[0]);
  }else if(tab===1)out.innerHTML=saved.map(a=>row(a,actions(a))).join('')||empty('Pulsa la estrella para guardar una ficha en privado.');
  else if(tab===2||tab===3)out.innerHTML=btn('reload','Actualizar','refresh')+'<br>'+(requests.filter(r=>tab===2||r.status==='Match').map(requestRow).join('')||empty(tab===2?'Todavía no tienes solicitudes.':'Tus conversaciones aparecerán cuando se acepte una solicitud.'));
  else if(tab===4)out.innerHTML=(shelters.map(t=>empty('<h3>'+esc(t)+' · Verificada</h3>'+items.filter(a=>a.title===t).map(a=>row(a)).join(''))).join('')||empty('Aún no hay protectoras verificadas con fichas publicadas.'))+
    (account.verified?btn('panel','Mi panel'):account.title?empty('Verificación pendiente · '+esc(account.title)):btn('shelter','Registrar mi protectora','add'));
  else out.innerHTML=empty('<h2>Mis fichas</h2>'+items.filter(a=>a.mine&&a.status==='Disponible').length+' disponibles · '+requests.filter(r=>r.incoming&&r.status==='Pendiente').length+' pendientes · '+requests.filter(r=>r.incoming&&r.status==='Match').length+' matches<br><br>'+btn('new','Añadir animal','add',true))+
    items.filter(a=>a.mine).map(a=>row(a,'<small>'+esc(publisher(a))+'</small><label>Estado<select data-status="'+a.id+'">'+['Disponible','En proceso','Reservado','En acogida','Urgente','No disponible','Adoptado'].map(s=>'<option '+(s===a.status?'selected':'')+'>'+s+'</option>').join('')+'</select></label>'+'<div class="tags">'+btn('gallery','Editar galería','photo_library',false,a.id)+btn('remove','Retirar ficha','',false,a.id)+'</div>')).join('');
}
function publish(){
  if(account.demo)return openBox('Dar en adopción','<p>Entra con tu cuenta personal para publicar como particular o casa de acogida. Las cuentas de prueba son compartidas.</p>');
  const role='<label>Publicar como<select name="publisher">'+
    (account.verified?'<option value="shelter">'+esc(account.title)+' · Protectora verificada</option>':'')+
    '<option value="individual">Particular</option><option value="foster">Casa de acogida</option></select></label>';
  openBox('Dar en adopción',form('new',role+'<small>Solo adopciones sin compraventa. Indica el municipio, sin direcciones ni datos personales.</small><div class="grid">'+
    ['name','species','age','city','breed','sex','energy','size'].map(k=>field(k,'',options[k]?'select':'',fields[k],true)).join('')+
    ['dogs','cats','kids'].map((k,i)=>field(k,'','compat','Compatible con '+['perros','gatos','niños'][i])).join('')+
    field('health')+field('alone','','number','Horas a solas como máximo')+'</div>'+
    '<div data-care aria-live="polite"></div>'+field('experience',false,'check','Requiere experiencia')+field('special',false,'check','Necesidades especiales')+
    field('story','','area',fields.story,true)+mediaPicker(),'Publicar ficha'));
  bindCareFields({});
  bindPicker();
}
async function chat(id){
  const messages=await api('/requests/'+id+'/messages');
  openBox('Conversación privada',btn('chat','Actualizar','refresh',false,id)+messages.map(m=>'<p style="overflow-wrap:anywhere"><b>'+(m.mine?'Tú':'Contacto')+'</b> · '+esc(m.body)+'</p>').join('')+
    form('chat',field('body','','area','Mensaje',true),'Enviar',id));
  modal.scrollTop=modal.scrollHeight;
}
async function choose(a,value){
  if(account.demo){
    if(value==='clear')sessionStorage.removeItem('mimoDemoChoice:'+a.id);
    else sessionStorage.setItem('mimoDemoChoice:'+a.id,value);
  }else await api('/'+a.id+'/choice?choice='+value,'PUT');
  a.choice=value==='clear'?null:value;
}
function interest(a){
  if(a.demo)return openBox('Ficha de demostración','<p>Esta ficha es ficticia. Puedes guardarla para probar la sección. Solo puedes solicitar la adopción en fichas reales.</p>'+btn('save','Guardar','star',true,a.id));
  if(account.demo)return notice('Usa tu cuenta personal para contactar.');
  if(!account.answers)return questionnaire();
  if(match(a).blocked||['Reservado','No disponible','Adoptado'].includes(a.status))return notice('Esta ficha no admite tu solicitud. Revisa los requisitos.');
  openBox('Conocer a '+a.name,form('apply','<p>Compartirás estas respuestas y tu presentación con quien publica la ficha ('+esc(publisher(a))+'). Un Match inicia la conversación y no garantiza la adopción.</p><details><summary>Revisar mis respuestas</summary>'+summary(forSpecies(prefs,a.species))+'</details>'+
    field('message','','area','Cuéntale cómo sería su hogar',true)+field('adult',false,'check',fields.adult,true),'Confirmar solicitud',a.id));
}
async function action(act,id){
  const a=items.find(x=>x.id===id);
  if(act==='close')return modal.close();
  if(act==='prefs')return questionnaire();
  if(act==='tab'||act==='panel'||act==='requests'){
    modal.close();tab=act==='panel'?5:act==='requests'?2:Number(id);render();return;
  }
  if(act==='reload')return load();
  if(act==='new')return publish();
  if(act==='gallery'){
    openBox('Galería de '+a.name,form('gallery',mediaPicker(),'Guardar galería',id));
    return bindPicker(a);
  }
  if(act==='shelter'&&account.demo)return notice('Accede con la cuenta de tu asociación.');
  if(act==='shelter')return openBox('Registrar protectora',form('shelter','<p>El equipo debe verificar la entidad antes de que puedas publicar como protectora verificada. Mientras tanto puedes publicar como particular o casa de acogida. No se permite la compraventa.</p>'+field('name','','text','Nombre de la asociación',true),'Solicitar verificación'));
  if(act==='details')return showDetail(a);
  if(act==='interest')return interest(a);
  if(act==='report')return openBox('Denunciar ficha',form('report',field('reason','','area','Motivo',true),'Enviar denuncia',id));
  if(act==='share'){
    const url=location.origin+'/adoptar.html?ficha='+id;
    if(navigator.share)return navigator.share({title:a.name+' · Mimo',url});
    if(!navigator.clipboard)return openBox('Enlace','<input readonly value="'+esc(url)+'">');
    await navigator.clipboard.writeText(url);return notice('Enlace copiado');
  }
  if(act==='chat')return chat(id);
  if(act==='undo'){
    const last=historyStack.at(-1),prev=items.find(x=>x.id===last);
    if(prev){await choose(prev,'clear');historyStack.pop()}
  }else if(act==='reset'){
    for(const x of items.filter(x=>x.choice==='passed'))await choose(x,'clear');
    historyStack=[];
  }else if(act==='pass'||act==='save'){
    const value=act==='pass'?'passed':a.choice==='saved'?'clear':'saved';
    await choose(a,value);
    historyStack=historyStack.filter(x=>x!==id);
    if(tab===0&&value!=='clear')historyStack.push(id);
    modal.close();notice(value==='saved'?'Guardado en Favoritos':value==='passed'?'Ficha pasada':'Eliminado de Favoritos');
  }else{
    if(act==='remove'||act==='withdraw'){
      if(!confirm(act==='remove'?'¿Retirar la ficha y eliminar todas sus solicitudes y conversaciones?':'¿Retirar la solicitud y eliminar su conversación?'))return;
      await api((act==='remove'?'/':'/requests/')+id,'DELETE');
    }else if(['Match','Descartada','Más información'].includes(act)){
      await api('/requests/'+id+'?status='+encodeURIComponent(act),'PUT');
      if(act==='Match')tab=3;
      if(act==='Más información')await chat(id);
    }
    return load();
  }
  render();
}

async function run(fn){
  if(busy)return;
  busy=true;
  try{await fn()}catch(e){if(e.name!=='AbortError')notice(e.message)}finally{busy=false}
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-action]');
  if(b)run(()=>action(b.dataset.action,b.dataset.id));
});
document.addEventListener('change',e=>{
  const id=e.target.dataset.status;
  if(id)run(async()=>{
    if(e.target.value==='Adoptado'&&!confirm('¿Marcar como adoptado y cerrar las solicitudes?'))return render();
    await api('/'+id+'/status?status='+encodeURIComponent(e.target.value),'PUT');await load();
  });
});
modal.addEventListener('submit',e=>{
  e.preventDefault();
  const f=e.target,{form:act,id}=f.dataset;
  const data=new FormData(f),values=Object.fromEntries(data);
  f.querySelectorAll('[type=checkbox]').forEach(x=>values[x.name]=x.checked);
  run(async()=>{
    if(act==='prefs'){
      if(account.demo)sessionStorage.setItem('mimoDemoProfile',JSON.stringify(values));
      else await api('/profile','PUT',values);
      tab=0;
    }else if(act==='new'){
      const d={};
      for(const [k,v] of Object.entries(values))if(!['name','age','city','story','photo','species','publisher'].includes(k)){d[k]=v;data.delete(k)}
      data.append('details',new Blob([JSON.stringify(d)],{type:'application/json'}));
      await uploadMedia(f,data);tab=5;
    }else if(act==='gallery'){
      await uploadMedia(f,data,id);

    }else if(act==='shelter')await api('/shelter','POST',data);
    else if(act==='apply'){await api('/'+id+'/request','POST',values);tab=2}
    else if(act==='report'){
      if(values.reason.length>500)return notice('Usa hasta 500 caracteres.');
      await api('/'+id+'/report','POST',data);modal.close();return notice('Denuncia recibida');
    }else if(act==='chat'){
      await api('/requests/'+id+'/messages','POST',data);return chat(id);
    }
    modal.close();await load();
    if(act==='gallery')notice('Galería actualizada');
    if(act==='new')notice('Ficha publicada. Gestiona las respuestas en Solicitudes.');
  });
});
function swipe(a){
  const photo=$('.photo'),card=$('.card');
  let start;
  photo.onpointerdown=e=>{
    if(e.target.closest('button,video')||!e.isPrimary)return;
    start=e;photo.setPointerCapture(e.pointerId);
  };
  photo.onpointermove=e=>{
    if(!start)return;
    const dx=e.clientX-start.clientX;
    if(Math.abs(dx)>10)card.style.transform='translateX('+dx*.35+'px) rotate('+dx*.025+'deg)';
  };
  photo.onpointercancel=()=>{start=null;card.style.transform=''};
  photo.onpointerup=e=>{
    if(!start)return;
    const dx=e.clientX-start.clientX,dy=e.clientY-start.clientY;
    photo.onpointercancel();
    if(Math.abs(dx)>Math.abs(dy)&&Math.abs(dx)>55)run(()=>action(dx<0?'pass':'interest',a.id));
    else if(dy < -55)showDetail(a);
    else if(Math.hypot(dx,dy)<10){
      const rect=photo.getBoundingClientRect();
      step(photo.querySelector('.gallery'),e.clientX-rect.left<rect.width/2?-1:1);
    }
  };
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
run(async()=>{
  await load();
  const direct=linkId||sessionStorage.getItem('mimoFicha');
  sessionStorage.removeItem('mimoFicha');
  if(direct){
    const a=items.find(a=>a.id===direct);
    if(a)showDetail(a);else notice('La ficha ya no está disponible.');
  }
});

async function accountApi(path,options={}) {
  const response=await fetch(path,{...options,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'}});
  if(response.status===401) location.replace('/');
  if(!response.ok) throw Error('No se pudo actualizar la privacidad. Inténtalo de nuevo.');
  return response.json();
}

setupAccountMenu(accountApi,()=>{
  localStorage.removeItem('petgram_jwt');
  location.replace('/');
});

const drawerScreen = matchMedia('(min-width:768px)');
let badgeTimer;
function updateDrawer() {
  clearTimeout(badgeTimer);
  if (!token || document.hidden || !drawerScreen.matches) return;
  accountApi('/api/pets/following').then(pets => {
    $('#nav-favorites-badge').textContent = pets.length;
  }).catch(() => { $('#nav-favorites-badge').textContent = ''; });
  refreshUnread();
}
async function refreshUnread() {
  try {
    const count = await accountApi('/api/chat/unread');
    const badge = $('.mimo-sidebar .dm-count');
    badge.hidden = !count;
    badge.textContent = count > 99 ? '99+' : count;
  } catch {
    // Conserva el último contador si se pierde la conexión.
  }
  if (!document.hidden && drawerScreen.matches) {
    clearTimeout(badgeTimer);
    badgeTimer = setTimeout(refreshUnread,30000);
  }
}
drawerScreen.addEventListener('change',updateDrawer);
document.addEventListener('visibilitychange',updateDrawer);
updateDrawer();
