function adoptionForms(esc, modal, openBox, getPrefs, getAccount) {
const fields={
 housing:'Vivienda',garden:'Jardín o terraza',allowed:'Se permiten animales en casa',space:'Espacio adecuado',alone:'Horas fuera al día',walk:'Minutos diarios de paseo',energy:'Actividad',sport:'Practico deporte',travel:'Viajo con frecuencia',experience:'Experiencia previa',dogs:'Convivo con perros',cats:'Convivo con gatos',kids:'Convivo con niños',other:'Otros animales',allergy:'Hay alergias en casa',species:'Especie',size:'Tamaño',sex:'Sexo',special:'Acepto necesidades especiales',city:'Municipio',age:'Edad',breed:'Raza',name:'Nombre',story:'Historia y cuidados',health:'Salud y vacunas',photo:'Fotografía',message:'Presentación',adult:'Confirmo que tengo 18 años o más',body:'Mensaje',reason:'Motivo de la denuncia',status:'Estado de adopción'
};
const options={housing:'Piso|Casa',species:'Perro|Gato|Conejo|Ave|Otro',size:'Pequeño|Mediano|Grande',sex:'Macho|Hembra',energy:'Baja|Media|Alta',status:'Disponible|En proceso|Reservado|En acogida|Urgente|No disponible|Adoptado'};
function field(k,v='',type='',label=fields[k],required=false){
  const attrs=' name="'+k+'" '+(required?'required':'');
  if(type==='check')return '<label><input type="checkbox" '+attrs+(v?' checked':'')+'> '+esc(label)+'</label>';
  let input;
  if(type==='select'||type==='compat'){
    const list=(type==='compat'?'Sin evaluar|Sí|No':options[k]).split('|');
    const current=type==='compat'?(v||'Sin evaluar'):v;
    if(current&&!list.includes(current))list.unshift(current);
    input='<select'+attrs+'>'+(required||type==='compat'?'':'<option value="">Sin preferencia</option>')+list.map(o=>'<option '+(o===current?'selected':'')+'>'+esc(o)+'</option>').join('')+'</select>';
  }else if(type==='area'){
    const max=k==='story'?800:k==='reason'?500:600;
    input='<textarea maxlength="'+max+'"'+attrs+'>'+esc(v)+'</textarea>';
  }else{
    const max=k==='name'?60:k==='city'?80:k==='breed'?80:k==='health'?160:40;
    input='<input '+attrs+' type="'+(type||'text')+'" value="'+esc(v)+'" maxlength="'+max+'" '+(type==='number'?'min="0" max="'+(k==='alone'?24:1440)+'"':'')+(type==='file'?' accept="image/jpeg,image/png,image/webp"':'')+'>';
  }
  return '<label>'+esc(label)+input+'</label>';
}
const form=(action,body,text,id='',extraBtn='')=>`<form data-form="${action}" data-id="${id}">${body}${extraBtn?`<div class="form-actions">${extraBtn}<button type="submit" class="primary">${text}</button></div>`:`<button type="submit" class="primary">${text}</button>`}</form>`;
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

function bindCareFields(values,form=modal.querySelector('form')){
  const selector=form.elements.species;
  const box=form.querySelector('[data-care]');
  const draft={...values};
  const publishing=form.dataset.form==='new'||form.dataset.form==='edit';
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
function questionnaire(prefs = getPrefs(), submit = 'Ver recomendaciones'){
  const f=(k,t,req=false)=>field(k,prefs[k],t,fields[k],req);
  openBox('Tu hogar y tus preferencias',form('prefs',
    f('species','select')+'<div data-care aria-live="polite"></div>'+
    '<h3>Tu casa</h3>'+f('housing','select',true)+['allowed','space'].map(k=>f(k,'check')).join('')+
    '<h3>Rutina y familia</h3><div class="grid">'+f('alone','number',true)+f('energy','select',true)+'</div>'+f('other','')+'<div class="grid">'+
    ['travel','experience','kids','dogs','cats','allergy','special'].map(k=>f(k,'check')).join('')+'</div>'+
    '<h3>Qué buscas</h3><div class="grid">'+['size','sex'].map(k=>f(k,'select')).join('')+'</div>'+f('city','')+
    '<small>Usamos tus respuestas para ordenar las fichas. Solo se comparten con quien publica la ficha si confirmas una solicitud. En la cuenta de prueba usa datos ficticios.</small>',
    submit));
  bindCareFields(prefs);
}
const weights={Convivencia:25,Tiempo:20,Actividad:20,Familia:15,Vivienda:10,Experiencia:10};
function match(a){
  const prefs=getPrefs(),account=getAccount();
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
function listingFields(values={},includeStatus=false){
  const v=k=>values[k]??'';
  return '<small>Solo adopciones sin compraventa. Indica el municipio, sin direcciones ni datos personales.</small><div class="grid">'+
    ['name','species','age','city','breed','sex','energy','size'].map(k=>field(k,v(k),options[k]?'select':'',fields[k],true)).join('')+
    (includeStatus?field('status',v('status')||'Disponible','select',fields.status,true):'')+
    ['dogs','cats','kids'].map((k,i)=>field(k,v(k),'compat','Compatible con '+['perros','gatos','niños'][i])).join('')+
    field('health',v('health'))+field('alone',v('alone'),'number','Horas a solas como máximo')+'</div>'+
    '<div data-care aria-live="polite"></div>'+field('experience',Boolean(values.experience),'check','Requiere experiencia')+field('special',Boolean(values.special),'check','Necesidades especiales')+
    field('story',v('story'),'area',fields.story,true);
}
function listingPayload(values){
  const details={};
  for(const [k,v] of Object.entries(values)){
    if(!['name','species','age','city','story','status','photo','publisher'].includes(k))details[k]=v;
  }
  const payload={
    name:String(values.name||'').trim(),
    species:String(values.species||'').trim(),
    age:String(values.age||'').trim(),
    city:String(values.city||'').trim(),
    story:String(values.story||'').trim(),
    details
  };
  if(values.status)payload.status=values.status;
  return payload;
}
const paperworkMeta=[
  {key:'fullName',label:'Nombre completo',type:'text',max:150,auto:'name',placeholder:'Ej. Ana Ruiz García'},
  {key:'documentId',label:'DNI / NIE',type:'text',max:32,auto:'off',placeholder:'Ej. 12345678Z'},
  {key:'phone',label:'Teléfono',type:'tel',max:25,auto:'tel',placeholder:'Ej. +34 612 345 678'},
  {key:'email',label:'Correo electrónico',type:'email',max:255,auto:'email',placeholder:'nombre@correo.com'},
  {key:'address',label:'Dirección',type:'text',max:250,auto:'street-address',placeholder:'Calle, número, piso…',wide:true},
  {key:'city',label:'Municipio',type:'text',max:100,auto:'address-level2',placeholder:'Ej. Madrid'},
  {key:'postalCode',label:'Código postal',type:'text',max:12,auto:'postal-code',placeholder:'Ej. 28001'},
  {key:'notes',label:'Observaciones para el papeleo (opcional)',type:'area',max:1000,auto:'off',placeholder:'Horario preferido, notas para el contrato o la entrega…',wide:true}
];
const paperworkKeys=paperworkMeta.map(m=>m.key);
const paperworkRequiredKeys=['fullName','documentId','phone','email','address','city','postalCode'];

function paperworkFields(data={}, opts={}){
  const embedded=Boolean(opts.embedded);
  const privacyText=opts.privacyNote||(embedded
    ?'Tus datos de papeleo solo se compartirán con la protectora o casa de acogida si acepta tu adopción. Al aceptar se crea un Match y estos datos se desbloquean de inmediato, aunque la adopción aún no sea definitiva.'
    :'Tus datos de papeleo solo se compartirán con la protectora o casa de acogida si acepta tu adopción (Match). Si actualizas tu perfil, también se actualizarán al instante en tus matches y adopciones ya autorizadas.');
  const renderOne=m=>{
    const val=data?.[m.key]??'';
    const name='pw_'+m.key;
    const ctrl=m.type==='area'
      ?`<textarea name="${name}" maxlength="${m.max}" placeholder="${esc(m.placeholder)}">${esc(val)}</textarea>`
      :`<input name="${name}" type="${m.type}" value="${esc(val)}" maxlength="${m.max}" autocomplete="${m.auto}" placeholder="${esc(m.placeholder)}">`;
    return `<label${m.wide?' class="pw-wide"':''}>${esc(m.label)}${ctrl}</label>`;
  };
  return `<div class="paperwork-privacy"><span class="material-symbols-rounded" aria-hidden="true">lock</span><p>${esc(privacyText)}</p></div>`+
    `<div class="paperwork-form-grid">${paperworkMeta.map(renderOne).join('')}</div>`;
}

function paperworkPayload(values){
  const out={};
  for(const key of paperworkKeys){
    out[key]=String(values['pw_'+key]??'').trim();
  }
  return out;
}

function hasPaperworkValues(data){
  if(!data)return false;
  return paperworkKeys.some(k=>k!=='email'&&String(data[k]??'').trim().length>0);
}

function missingPaperworkFields(data){
  if(!data)return paperworkMeta.filter(m=>paperworkRequiredKeys.includes(m.key)).map(m=>m.label);
  return paperworkMeta.filter(m=>paperworkRequiredKeys.includes(m.key)&&!String(data[m.key]??'').trim()).map(m=>m.label);
}

function paperworkText(req, animal){
  const d=req.adopterData||{};
  const animalInfo=[animal?.species,animal?.d?.breed,animal?.age,animal?.d?.sex,animal?.city].filter(Boolean).join(' · ');
  const lines=[
    'FICHA DE PAPELEO DE ADOPCIÓN · MIMO',
    '========================================',
    'Animal: '+(req.name||animal?.name||'—')+(animalInfo?' ('+animalInfo+')':''),
    'Estado de la solicitud: '+(req.status||'—'),
    '',
    'DATOS DEL ADOPTANTE',
    '----------------------------------------'
  ];
  for(const m of paperworkMeta){
    const val=String(d[m.key]??'').trim();
    if(m.key==='notes'&&!val)continue;
    lines.push(m.label+': '+(val||'No indicado'));
  }
  return lines.join('\n');
}

function paperworkPrintHtml(req, animal){
  const d=req.adopterData||{};
  const today=new Intl.DateTimeFormat('es-ES',{dateStyle:'long'}).format(new Date());
  const animalMeta=[animal?.species,animal?.d?.breed,animal?.age,animal?.d?.sex,animal?.city].filter(Boolean).join(' · ');
  const rows=paperworkMeta.map(m=>{
    const val=String(d[m.key]??'').trim();
    return `<div class="pf-row${m.wide?' pf-wide':''}"><dt>${esc(m.label)}</dt><dd>${val?esc(val):'<em>Sin completar</em>'}</dd></div>`;
  }).join('');
  return `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ficha de adopción · ${esc(req.name||'Mimo')}</title>
<style>
  *{box-sizing:border-box}
  body{font-family:Roboto,system-ui,-apple-system,sans-serif;color:#2c1d17;background:#fffaf5;margin:0;padding:24px;line-height:1.5}
  .pf-sheet{max-width:760px;margin:0 auto;background:#fff;border:1px solid #dfcfc2;border-radius:20px;padding:32px}
  .pf-bar{max-width:760px;margin:0 auto 16px;display:flex;justify-content:flex-end;gap:10px}
  .pf-bar button{font:500 14px Roboto,sans-serif;padding:10px 18px;border-radius:24px;border:1px solid #dfcfc2;background:#fffcf9;color:#7e2e20;cursor:pointer}
  .pf-bar button.primary{background:#7e2e20;color:#fff;border-color:transparent}
  h1,h2{font-family:Outfit,system-ui,sans-serif;color:#7e2e20;margin:0 0 8px}
  h1{font-size:24px}h2{font-size:17px;margin-top:24px;padding-bottom:6px;border-bottom:1px solid #eadad0}
  .pf-head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap;padding-bottom:16px;border-bottom:2px solid #7e2e20}
  .pf-date{font-size:13px;color:#654f44}
  .pf-animal{background:#fffaf5;border:1px solid #eadad0;border-radius:14px;padding:14px 16px;margin-top:14px}
  .pf-animal strong{font-size:18px;display:block}
  dl{display:grid;grid-template-columns:1fr 1fr;gap:12px 20px;margin:14px 0 0}
  .pf-row{padding:8px 0;border-bottom:1px solid #f2e6dd}
  .pf-wide{grid-column:1/-1}
  dt{font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:#654f44;font-weight:600}
  dd{margin:4px 0 0;font-size:15px;overflow-wrap:anywhere}
  dd em{color:#8c7468;font-style:italic}
  .pf-signs{display:grid;grid-template-columns:1fr 1fr;gap:32px;margin-top:40px;padding-top:16px}
  .pf-sign{border-top:1px solid #977d70;padding-top:8px;font-size:13px;color:#654f44}
  @media print{body{background:#fff;padding:0}.pf-bar{display:none}.pf-sheet{border:none;border-radius:0;padding:0;max-width:none}}
  @media(max-width:560px){dl,.pf-signs{grid-template-columns:1fr}}
</style></head><body>
<div class="pf-bar"><button type="button" class="primary" onclick="window.print()">Imprimir / Guardar PDF</button><button type="button" onclick="window.close()">Cerrar</button></div>
<article class="pf-sheet">
  <header class="pf-head">
    <div><h1>Ficha de datos para papeleo de adopción</h1><div class="pf-date">Generada desde Mimo · ${esc(today)}</div></div>
    <div class="pf-date">Estado: <strong>${esc(req.status||'Match')}</strong></div>
  </header>
  <h2>Datos del animal</h2>
  <div class="pf-animal">
    <strong>${esc(req.name||animal?.name||'—')}</strong>
    ${animalMeta?'<div>'+esc(animalMeta)+'</div>':''}
    ${animal?.title?'<div>Protectora: '+esc(animal.title)+'</div>':''}
  </div>
  <h2>Datos del adoptante</h2>
  <dl>${rows}</dl>
  <div class="pf-signs">
    <div class="pf-sign">Firma de la protectora / casa de acogida</div>
    <div class="pf-sign">Firma de la persona adoptante</div>
  </div>
</article></body></html>`;
}

return {fields, options, field, form, care, forSpecies, bindCareFields, questionnaire, match, summary, details, listingFields, listingPayload, paperworkMeta, paperworkKeys, paperworkFields, paperworkPayload, hasPaperworkValues, missingPaperworkFields, paperworkText, paperworkPrintHtml};
}
