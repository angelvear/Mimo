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
return {fields, options, field, form, care, forSpecies, bindCareFields, questionnaire, match, summary, details, listingFields, listingPayload};
}
