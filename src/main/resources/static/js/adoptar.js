'use strict';
function createAdoptions(request) {
const root = document.getElementById('adoption-view');
const $ = s => root.querySelector(s);
let loadedAt = 0, pending, session = new AbortController(), visit = 0;
const out = $('#content'), modal = $('dialog');
const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon = i => '<span aria-hidden="true" class="material-symbols-rounded">'+i+'</span>';
const btn = (act,label,i='',primary=false,id='') => `<button type="button" class="${primary?'primary':''}" ${act==="share"?'aria-label="Compartir"':""} data-action="${act}" data-id="${id}">${i?icon(i):''}${label}</button>`;
const tabs=['Descubrir','Favoritos','Solicitudes','Matches','Protectoras'];
let tab=0, items=[], requests=[], account={}, prefs={}, adopterProfile=null, historyStack=[], busy=false, timer, editReturnId=null;
function notice(msg){
  const n=modal.open?$('dialog [role=alert]'):$('#notice');
  n.hidden=false;n.textContent=msg;clearTimeout(timer);timer=setTimeout(()=>{n.textContent='';n.hidden=true},4500);
}
function openBox(title,body){
  if(root.hidden)return;
  out.querySelectorAll('video').forEach(v=>v.pause());
  modal.innerHTML='<div class="row"><h2 id="heading">'+esc(title)+'</h2>'+btn('close','Cerrar')+'</div>'+body+'<div role="alert"></div>';
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
}
async function api(path='',method='GET',data){
  const signal = session.signal;
  const body = data instanceof FormData ? data : JSON.stringify(data);
  const result = await request('/api/adoptions'+path,{method,body,signal});
  signal.throwIfAborted();
  return result;
}
async function load(){
  [account,items,requests]=await Promise.all([api('/account'),api(),api('/requests')]);
  if(account.demo){
    adopterProfile=null;
    account.answers=sessionStorage.getItem('mimoDemoProfile');
    items.forEach(a=>a.choice=sessionStorage.getItem('mimoDemoChoice:'+a.id));
  }else{
    adopterProfile=await api('/adopter-profile').catch(()=>null);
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
  loadedAt=Date.now();
}
const {fields, options, field, form, care, forSpecies, bindCareFields, questionnaire, match, summary, details, listingFields, listingPayload, paperworkMeta, paperworkFields, paperworkPayload, hasPaperworkValues, missingPaperworkFields, paperworkText, paperworkPrintHtml} = adoptionForms(esc,modal,openBox,()=>prefs,()=>account);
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
modal.addEventListener('close',()=>{if(!modal.open){releaseFiles();editReturnId=null}});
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
root.addEventListener('click',e=>{
  const control=e.target.closest('[data-step]');
  if(control)step(control.closest('.gallery'),Number(control.dataset.step));
});
root.addEventListener('keydown',e=>{
  if(!['ArrowLeft','ArrowRight'].includes(e.key)||e.target.closest('input,textarea,select,video'))return;
  const box=modal.open?modal.querySelector('.gallery'):out.querySelector('.gallery');
  if(box)step(box,e.key==='ArrowRight'?1:-1);
});
modal.addEventListener('close',()=>modal.querySelectorAll('video').forEach(v=>v.pause()));
function showDetail(a){
  const ownerActions=a.mine&&!a.demo?'<div class="tags owner-actions">'+btn('edit','Editar','edit',true,a.id)+btn('gallery','Editar galería','photo_library',false,a.id)+'</div>':'';
  openBox(a.name+' · '+a.age,`${gallery(a)}<p>${esc([a.species,a.d.breed,a.d.sex,a.city,a.status].filter(Boolean).join(' · '))}</p>
  <b>${esc(publisher(a))}</b>${details(a)}${actions(a)}${ownerActions}<div class="row">${btn('share','Compartir','share',false,a.id)}${a.demo||a.mine?'':btn('report','Denunciar','flag',false,a.id)}</div>`);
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
function paperworkPanel(r){
  const d=r.adopterData;
  if(!d)return '';
  const missing=missingPaperworkFields(d);
  const itemsHtml=paperworkMeta.map(m=>{
    const val=String(d[m.key]??'').trim();
    if(m.key==='notes'&&!val)return '';
    return `<div class="paperwork-item${m.wide?' is-wide':''}"><dt>${esc(m.label)}</dt><dd>${val?esc(val):'<span class="paperwork-empty">Sin completar</span>'}</dd></div>`;
  }).join('');
  const heading=r.incoming?'Datos del adoptante para papeleo':'Tus datos compartidos para papeleo';
  const badge=r.incoming?'Desbloqueados al aceptar':'Visibles para la organización';
  let statusBlock='';
  if(missing.length){
    statusBlock=r.incoming
      ?`<p class="paperwork-missing-note">${icon('info')}<span>Faltan campos por completar (${esc(missing.join(', '))}). El adoptante puede rellenarlos desde su Match; pulsa Actualizar para verlos.</span></p>`
      :`<div class="paperwork-incomplete-alert"><p>${icon('edit_note')}<span>Faltan datos para el papeleo (${esc(missing.join(', '))}). Complétalos ahora para que la protectora o casa de acogida los reciba al instante.</span></p>${btn('request-paperwork','Completar datos de papeleo','edit',true,r.id)}</div>`;
  }else if(!r.incoming){
    statusBlock=`<div class="paperwork-actions">${btn('request-paperwork','Editar mis datos de papeleo','edit',false,r.id)}</div>`;
  }
  const orgActions=r.incoming
    ?`<div class="paperwork-actions">${btn('copy-paperwork','Copiar datos','content_copy',false,r.id)}${btn('print-paperwork','Imprimir / Guardar ficha','print',false,r.id)}</div>`
    :'';
  return `<section class="paperwork-panel" aria-label="${esc(heading)}">
    <div class="paperwork-head"><h4>${icon('assignment_ind')}${esc(heading)}</h4><span class="tag score">${esc(badge)}</span></div>
    <dl class="paperwork-grid">${itemsHtml}</dl>
    ${statusBlock}${orgActions}
  </section>`;
}
function requestRow(r){
  const button=(act,l,i='',primary=false)=>btn(act,l,i,primary,r.id);
  let paperworkBlock='';
  if(r.adopterData){
    paperworkBlock=paperworkPanel(r);
  }else if(r.incoming&&['Pendiente','Más información'].includes(r.status)){
    paperworkBlock=r.hasAdopterPaperworkData
      ?`<p class="paperwork-ready-badge">${icon('verified_user')}<span>Datos de papeleo preparados · Se desbloquearán al aceptar</span></p>`
      :`<small class="paperwork-pending-hint">El adoptante aún no ha guardado datos de papeleo.</small>`;
  }
  return row(r,`<div class="request-meta"><small>${r.incoming?'Solicitud recibida':'Solicitud enviada'}</small><span class="tag status-badge">${esc(r.status)}</span></div><p>${esc(r.message)}</p><details><summary>Perfil compartido</summary>${summary(JSON.parse(r.profile))}</details>
  ${r.status==='Match'?'<h3>¡Habéis hecho Match!</h3><p>Ya podéis conoceros. La adopción aún no está aprobada.</p>':''}
  ${paperworkBlock}
  <div class="tags">${['Match','Más información'].includes(r.status)?button('chat','Conversación','chat'):''}
  ${!r.incoming?button('withdraw','Retirar solicitud'):['Pendiente','Más información','Match'].includes(r.status)?
  (r.status==='Match'?'':button('Match','Aceptar','check',true)+button('Más información','Pedir información'))+button('Descartada','Descartar'):''}</div>`);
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
  else if(tab===2||tab===3){
    const filtered=requests.filter(r=>tab===2||r.status==='Match'||Boolean(r.adopterData));
    const toolbar='<div class="requests-toolbar">'+btn('reload','Actualizar','refresh')+(account.demo?'':btn('paperwork','Mis datos de papeleo','badge'))+'</div>';
    out.innerHTML=toolbar+(filtered.map(requestRow).join('')||empty(tab===2?'Todavía no tienes solicitudes.':'Tus conversaciones y datos de papeleo aparecerán cuando se acepte una solicitud.'));
  }
  else if(tab===4)out.innerHTML=(shelters.map(t=>empty('<h3>'+esc(t)+' · Verificada</h3>'+items.filter(a=>a.title===t).map(a=>row(a,a.mine&&!a.demo?'<div class="tags">'+btn('edit','Editar','edit',false,a.id)+'</div>':'')).join(''))).join('')||empty('Aún no hay protectoras verificadas con fichas publicadas.'))+
    (account.verified?btn('panel','Mi panel'):account.title?empty('Verificación pendiente · '+esc(account.title)):btn('shelter','Registrar mi protectora','add'));
  else renderPanel();
}
const statuses=['Disponible','En proceso','Reservado','En acogida','Urgente','No disponible','Adoptado'];
function renderPanel(){
  out.innerHTML=empty('<h2>Mis fichas</h2>'+items.filter(a=>a.mine&&a.status==='Disponible').length+' disponibles · '+requests.filter(r=>r.incoming&&r.status==='Pendiente').length+' pendientes · '+requests.filter(r=>r.incoming&&r.status==='Match').length+' matches<br><br>'+btn('new','Añadir animal','add',true)+
    '<div class="grid"><label>Buscar animal<input type="search" id="panel-search" placeholder="Nombre"></label>'+
    '<label>Estado<select id="panel-status"><option value="">Todos</option>'+statuses.map(s=>'<option>'+s+'</option>').join('')+'</select></label></div>')+
    '<div id="panel-list"></div>';
  const list=$('#panel-list'),search=$('#panel-search'),status=$('#panel-status');
  const filter=()=>{
    const query=search.value.trim().toLocaleLowerCase('es');
    list.innerHTML=
    items.filter(a=>a.mine&&(!status.value||a.status===status.value)&&a.name.toLocaleLowerCase('es').includes(query)).map(a=>row(a,'<small>'+esc([publisher(a),a.species,a.age,a.d.breed].filter(Boolean).join(' · '))+'</small><label>Estado<select data-status="'+a.id+'">'+statuses.map(s=>'<option '+(s===a.status?'selected':'')+'>'+s+'</option>').join('')+'</select></label>'+'<div class="tags">'+(a.mine&&!a.demo?btn('edit','Editar','edit',false,a.id):'')+btn('gallery','Editar galería','photo_library',false,a.id)+btn('remove','Retirar ficha','',false,a.id)+'</div>')).join('')||empty('No hay fichas que coincidan.');
  };
  search.oninput=filter;
  status.onchange=filter;
  filter();
}
function openEdit(a){
  if(!a||!a.mine||a.demo)return;
  editReturnId=modal.open?a.id:null;
  const initial={...a.d,name:a.name,species:a.species,age:a.age,city:a.city,story:a.story,status:a.status};
  openBox('Editar ficha de '+a.name,form('edit',listingFields(initial,true),'Guardar cambios',a.id,btn('close','Cancelar')));
  bindCareFields(a.d);
  modal.querySelector('input,select,textarea')?.focus();
}
function publish(){
  if(account.demo)return openBox('Dar en adopción','<p>Entra con tu cuenta personal para publicar como particular o casa de acogida. Las cuentas de prueba son compartidas.</p>');
  const role=(account.verified?'<p>Al publicar como protectora, la portada y la etiqueta de adopción aparecerán también en Inicio.</p>':'')+'<label>Publicar como<select name="publisher">'+
    (account.verified?'<option value="shelter">'+esc(account.title)+' · Protectora verificada</option>':'')+
    '<option value="individual">Particular</option><option value="foster">Casa de acogida</option></select></label>';
  openBox('Dar en adopción',form('new',role+listingFields()+mediaPicker(),'Publicar ficha'));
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
async function openPaperworkModal(requestId=''){
  if(account.demo)return openBox('Datos de papeleo','<p>Usa tu cuenta personal para guardar tus datos de papeleo. Las cuentas de prueba no permiten almacenar datos personales.</p>');
  const data=requestId
    ?await api('/requests/'+requestId+'/paperwork')
    :await api('/adopter-profile');
  adopterProfile=data;
  const title=requestId?'Completar datos de papeleo':'Mis datos de papeleo';
  openBox(title,form('paperwork',paperworkFields(data,{embedded:false}),'Guardar datos de papeleo',requestId,btn('close','Cancelar')));
  modal.querySelector('input,textarea')?.focus();
}
function openPreferences(){
  questionnaire();
  if(!account.demo){
    const extra=document.createElement('div');
    extra.className='paperwork-prefs-box';
    extra.innerHTML='<h3>Datos de papeleo para adopciones</h3><p>Guarda tus datos de contacto y domicilio para agilizar el contrato cuando acepten tu solicitud.</p>'+btn('paperwork','Editar mis datos de papeleo','badge');
    modal.querySelector('form')?.after(extra);
  }
}
async function copyPaperwork(id,triggerBtn){
  const r=requests.find(x=>x.id===id);
  if(!r||!r.adopterData)return;
  const animal=items.find(a=>a.id===r.adoption_id);
  const text=paperworkText(r,animal);
  let copied=false;
  if(navigator.clipboard&&navigator.clipboard.writeText){
    try{await navigator.clipboard.writeText(text);copied=true;}catch{}
  }
  if(!copied){
    const ta=document.createElement('textarea');
    ta.value=text;ta.setAttribute('readonly','');ta.style.position='fixed';ta.style.opacity='0';
    document.body.appendChild(ta);ta.select();
    try{copied=document.execCommand('copy');}catch{}
    ta.remove();
  }
  if(!copied)return openBox('Copiar datos del adoptante','<textarea readonly rows="10">'+esc(text)+'</textarea>');
  if(triggerBtn){
    const prev=triggerBtn.innerHTML;
    triggerBtn.innerHTML=icon('check')+'Datos copiados';
    setTimeout(()=>{if(triggerBtn.isConnected)triggerBtn.innerHTML=prev;},2200);
  }
  notice('Datos copiados');
}
function printPaperwork(id){
  const r=requests.find(x=>x.id===id);
  if(!r||!r.adopterData)return;
  const animal=items.find(a=>a.id===r.adoption_id);
  const html=paperworkPrintHtml(r,animal);
  const win=window.open('','_blank','width=840,height=920');
  if(win){
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    return;
  }
  const d=r.adopterData;
  const rows=paperworkMeta.map(m=>`<div class="paperwork-item${m.wide?' is-wide':''}"><dt>${esc(m.label)}</dt><dd>${esc(d[m.key]||'Sin completar')}</dd></div>`).join('');
  openBox('Ficha imprimible · '+r.name,`<div class="print-fallback-sheet"><p><strong>Animal:</strong> ${esc(r.name)}${animal?' · '+esc([animal.species,animal.age,animal.city].filter(Boolean).join(' · ')):''}</p><dl class="paperwork-grid">${rows}</dl><div class="form-actions">${btn('close','Cerrar')}${btn('print-dialog-now','Imprimir / Guardar PDF','print',true)}</div></div>`);
}
async function interest(a){
  if(a.demo)return openBox('Ficha de demostración','<p>Esta ficha es ficticia. Puedes guardarla para probar la sección. Solo puedes solicitar la adopción en fichas reales.</p>'+btn('save','Guardar','star',true,a.id));
  if(account.demo)return notice('Usa tu cuenta personal para contactar.');
  if(!account.answers)return openPreferences();
  if(match(a).blocked||['Reservado','No disponible','Adoptado'].includes(a.status))return notice('Esta ficha no admite tu solicitud. Revisa los requisitos.');
  if(!adopterProfile)adopterProfile=await api('/adopter-profile').catch(()=>({}));
  openBox('Conocer a '+a.name,form('apply','<p>Compartirás estas respuestas y tu presentación con quien publica la ficha ('+esc(publisher(a))+'). Un Match inicia la conversación y no garantiza la adopción.</p><details><summary>Revisar mis respuestas</summary>'+summary(forSpecies(prefs,a.species))+'</details>'+
    field('message','','area','Cuéntale cómo sería su hogar',true)+
    '<fieldset class="paperwork-fieldset"><legend>Datos de papeleo (opcional ahora)</legend>'+paperworkFields(adopterProfile||{},{embedded:true})+'</fieldset>'+
    field('adult',false,'check',fields.adult,true),'Confirmar solicitud',a.id));
}
async function action(act,id,triggerBtn){
  const a=items.find(x=>x.id===id);
  if(act==='close')return modal.close();
  if(act==='prefs')return openPreferences();
  if(act==='paperwork')return openPaperworkModal();
  if(act==='request-paperwork')return openPaperworkModal(id);
  if(act==='copy-paperwork')return copyPaperwork(id,triggerBtn);
  if(act==='print-paperwork')return printPaperwork(id);
  if(act==='print-dialog-now')return window.print();
  if(act==='tab'||act==='panel'||act==='requests'){
    modal.close();tab=act==='panel'?5:act==='requests'?2:Number(id);render();return;
  }
  if(act==='reload')return load();
  if(act==='new')return publish();
  if(act==='edit')return openEdit(a);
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
      if(!confirm(act==='remove'?'¿Retirar la ficha y eliminar todas sus solicitudes y conversaciones? Si hay una publicación vinculada, seguirá en el feed sin la etiqueta.':'¿Retirar la solicitud y eliminar su conversación?'))return;
      await api((act==='remove'?'/':'/requests/')+id,'DELETE');
    }else if(['Match','Descartada','Más información'].includes(act)){
      await api('/requests/'+id+'?status='+encodeURIComponent(act),'PUT');
      if(act==='Match')tab=3;
      if(act==='Más información')await chat(id);
    }
    await load();
    if(act==='Match')notice('Adopción aceptada. Datos de papeleo desbloqueados.');
    return;
  }
  render();
}

async function run(fn){
  if(busy || pending)return;
  busy=true;
  try{await fn()}catch(e){if(e.name!=='AbortError')notice(e.message)}finally{busy=false}
}
root.addEventListener('click',e=>{
  const b=e.target.closest('[data-action]');
  if(b)run(()=>action(b.dataset.action,b.dataset.id,b));
});
root.addEventListener('change',e=>{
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
    }else if(act==='edit'){
      const current=items.find(x=>x.id===id);
      if(!current||!current.mine||current.demo)return;
      if(values.status==='Adoptado'&&current.status!=='Adoptado'&&!confirm('¿Marcar como adoptado y cerrar las solicitudes?'))return;
      const payload=listingPayload(values);
      const submit=f.querySelector('.primary'),label=submit.textContent;
      submit.textContent='Guardando…';
      const controls=[...modal.querySelectorAll('input,button,select,textarea')];
      controls.forEach(el=>el.disabled=true);
      const prevent=ev=>ev.preventDefault();
      modal.addEventListener('cancel',prevent);
      try{
        await api('/'+id,'PUT',payload);
      }finally{
        modal.removeEventListener('cancel',prevent);
        controls.forEach(el=>el.disabled=false);
        submit.textContent=label;
      }
      const reopenId=editReturnId;
      if(!reopenId)modal.close();
      await load();
      if(reopenId){
        const updated=items.find(x=>x.id===reopenId);
        if(updated)showDetail(updated);
        else modal.close();
      }
      return notice('Ficha actualizada.');
    }else if(act==='gallery'){
      await uploadMedia(f,data,id);

    }else if(act==='shelter')await api('/shelter','POST',data);
    else if(act==='paperwork'){
      const payload=paperworkPayload(values);
      const submit=f.querySelector('.primary'),label=submit.textContent;
      submit.textContent='Guardando…';
      const controls=[...modal.querySelectorAll('input,button,select,textarea')];
      controls.forEach(el=>el.disabled=true);
      const prevent=ev=>ev.preventDefault();
      modal.addEventListener('cancel',prevent);
      try{
        adopterProfile=await api(id?'/requests/'+id+'/paperwork':'/adopter-profile','PUT',payload);
      }finally{
        modal.removeEventListener('cancel',prevent);
        controls.forEach(el=>el.disabled=false);
        submit.textContent=label;
      }
      modal.close();await load();
      return notice('Datos de papeleo guardados.');
    }else if(act==='apply'){
      const pw=paperworkPayload(values);
      const initialEmail=String(adopterProfile?.email??'').trim();
      const includePaperwork=hasPaperworkValues(pw)||hasPaperworkValues(adopterProfile)||pw.email!==initialEmail;
      const payload={adult:Boolean(values.adult),message:values.message};
      if(includePaperwork)payload.adopterData=pw;
      const submit=f.querySelector('.primary'),label=submit.textContent;
      submit.textContent='Guardando…';
      const controls=[...modal.querySelectorAll('input,button,select,textarea')];
      controls.forEach(el=>el.disabled=true);
      const prevent=ev=>ev.preventDefault();
      modal.addEventListener('cancel',prevent);
      try{
        await api('/'+id+'/request','POST',payload);
      }finally{
        modal.removeEventListener('cancel',prevent);
        controls.forEach(el=>el.disabled=false);
        submit.textContent=label;
      }
      tab=2;
    }else if(act==='report'){
      if(values.reason.length>500)return notice('Usa hasta 500 caracteres.');
      await api('/'+id+'/report','POST',data);modal.close();return notice('Denuncia recibida');
    }else if(act==='chat'){
      await api('/requests/'+id+'/messages','POST',data);return chat(id);
    }
    modal.close();await load();
    if(act==='gallery')notice('Galería actualizada');
    if(act==='new')notice('Ficha publicada. Gestiona las respuestas en Solicitudes.');
    if(act==='apply')notice('Solicitud enviada.');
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

async function show(panel, direct) {
  const current = ++visit;
  if(panel)tab=5;
  if(!loadedAt || Date.now()-loadedAt>30000 || direct || panel){
    try {
      const owner=session;
      pending ??= load().finally(()=>{if(session===owner)pending=null});
      await pending;
    } catch(error) {
      if(current===visit && error.name!=='AbortError'){
        out.innerHTML=empty(esc(error.message)+btn('reload','Reintentar'));
      }
      return;
    }
  }
  if(current!==visit || root.hidden)return;
  if(direct){
    const animal=items.find(a=>a.id===direct);
    if(animal)showDetail(animal);else notice('La ficha ya no está disponible.');
  }
}
function leave(){
  ++visit;
  modal.close();
  root.querySelectorAll('video').forEach(video=>video.pause());
  $('#notice').hidden=true;
}
function reset(){
  leave();
  session.abort();
  session=new AbortController();
  pending=null;
  loadedAt=tab=0;
  account={};prefs={};adopterProfile=null;items=[];requests=[];historyStack=[];
  releaseFiles();
  modal.replaceChildren();
  $('main nav').replaceChildren();
  out.textContent='Buscando compañeros…';
}
return {show,leave,reset,invalidate(){loadedAt=0}};
}
