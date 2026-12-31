function createShelterFeed(api, esc, state, toast, registerAccount) {
  const byId = id => document.getElementById(id);
  const modal = byId('feed-adoption'), content = modal.querySelector('.shelter-fields');
  const error = modal.querySelector('[role=alert]');
  const fields = byId('listing-fields'), offer = byId('offer-adoption');
  let prefs, account, animal, adopterProfile = null, version = 0;
  const ui = adoptionForms(esc, modal, open, () => prefs, () => account);
  const endpoint = '/api/adoptions';
  const canApply = a => ['Disponible','En proceso','Urgente','En acogida'].includes(a.status);

  function open(title, html) {
    byId('feed-adoption-title').textContent = title;
    content.innerHTML = html;
    error.textContent = '';
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
  }
  modal.querySelector('.shelter-head button').onclick = () => modal.close();
  modal.onclose = () => { version++; content.replaceChildren(); animal = account = prefs = adopterProfile = null; };
  byId('register-shelter').onclick = async () => {
    const current = ++version;
    open('Registrar una protectora', '<p>Comprobando la cuenta…</p>');
    try {
      const profile = await api(endpoint + '/account');
      if (current !== version || !modal.open) return;
      if (profile.demo) {
        open('Cuenta de prueba',
          '<p>Para registrar una protectora necesitas una cuenta propia. El acceso de prueba no permite enviar solicitudes de verificación.</p>' +
          '<p>Si usaste Google de prueba, elige otro correo para crear tu cuenta con contraseña.</p>' +
          '<button type="button" class="primary">Cerrar sesión y crear cuenta</button>');
        content.querySelector('button').onclick = () => {
          modal.close();
          registerAccount();
        };
        return;
      }
      open('Registrar una protectora',
        ui.form('register','<p>Usa un único perfil para todos los animales de tu asociación. Una vez verificada, podrás publicar fichas de adopción desde tus fotos.</p>' +
        ui.field('name','','','Nombre de la protectora',true) + ui.field('logo','','file','Logo (opcional)') +
        ui.field('story','','area','Sobre la asociación (opcional)'), 'Crear perfil y solicitar verificación'));
    } catch (err) {
      if (current === version && modal.open) open('Registrar una protectora', esc(err.message));
    }
  };

  function identity(p, label) {
    if (p.shelter) return 'Protectora verificada';
    if (p.animalType === 'Protectora') return p.mine ? 'Protectora · Verificación pendiente' : 'Asociación sin verificar';
    return esc(label) + ', ' + esc(p.age);
  }
  function tag(post) {
    const a = post.adoption;
    if (!a) return post.mine && post.shelter
      ? '<button type="button" class="adopt-tag" data-offer="'+post.id+'">Dar en adopción</button>' : '';
    const label = !canApply(a) ? a.status : a.requested ? 'Solicitud enviada' : 'En adopción';
    const icon = '<span class="material-symbols-rounded" aria-hidden="true">volunteer_activism</span>';
    return '<button type="button" class="adopt-tag" data-listing="'+a.id+'">'+icon+
      '<span>'+esc(label)+' · '+esc(a.name)+'</span></button>';
  }
  function prepare(pet) {
    byId('shelter-post').hidden = !pet?.shelter;
    fields.hidden = fields.disabled = true;
    fields.replaceChildren();
    offer.checked = false;
  }
  offer.onchange = () => {
    fields.hidden = fields.disabled = !offer.checked;
    if (offer.checked && !fields.childElementCount) {
      fields.innerHTML = ui.listingFields();
      offer.form.dataset.form = 'new';
      ui.bindCareFields({},offer.form);
    }
  };
  function values(form) {
    const data = Object.fromEntries(new FormData(form));
    form.querySelectorAll('input[type=checkbox][name]').forEach(x=>data[x.name]=x.checked);
    return data;
  }
  async function publish(form, photo, sourcePost, folderId) {
    const data = new FormData(), info = values(form);
    for (const key of ['name','species','age','city','story']) {
      data.set(key,info[key]);
      delete info[key];
    }
    delete info.image;
    delete info.caption;
    data.set('publisher','shelter');
    if (sourcePost) data.set('sourcePost',sourcePost);
    else {
      if (folderId) data.set('folderId',folderId);
      data.set('photo',photo);
      data.set('caption',byId('post-caption-input').value);
    }
    data.set('details',new Blob([JSON.stringify(info)],{type:'application/json'}));
    return api(endpoint,{method:'POST',body:data});
  }

  function detail() {
    const a = animal;
    const intro = '<img class="shelter-cover" src="'+esc(a.photo)+'" alt="'+esc(a.name)+'">'+
      '<strong>'+esc(a.species)+' · '+esc(a.age)+' · '+esc(a.city)+'</strong><p>'+esc(a.title)+'</p>';
    let actions;
    if (a.mine && !a.demo) {
      actions = '<div class="shelter-owner-actions">' +
        '<button type="button" class="primary" data-step="edit">Editar</button>' +
        '<a class="m3-btn-tonal" href="/adoptar.html#panel">Gestionar adopciones</a>' +
        '</div>';
    }
    else if (!canApply(a)) actions = '<p>Esta ficha ya no admite solicitudes.</p>';
    else if (a.requested) actions = '<p>Ya has enviado una solicitud para '+esc(a.name)+'.</p>';
    else if (account.demo) actions = '<p>Necesitas una cuenta personal para contactar con la protectora.</p>';
    else if (ui.match(a)?.blocked) actions = '<p>Tu perfil no cumple los requisitos de esta ficha.</p><button class="primary" data-step="prefs">Revisar preferencias</button>';
    else actions = '<button class="primary" data-step="apply">Solicitar adopción</button>';
    open(a.name, intro + ui.details(a) + actions);
  }

  function preferences() {
    ui.questionnaire({...prefs,species:animal.species},'Guardar y continuar');
    content.querySelector('[name=species]').disabled = true;
  }
  function confirmRequest() {
    if (!account.answers || prefs.species !== animal.species || ui.match(animal)?.blocked) return preferences();
    open('Adoptar a '+animal.name,ui.form('apply',
      '<p>Compartirás tus respuestas y tu presentación con '+esc(animal.title)+'. La protectora revisará tu solicitud antes de iniciar el proceso.</p>'+
      '<details><summary>Revisar mis respuestas</summary>'+ui.summary(ui.forSpecies(prefs,animal.species))+
      '<button type="button" class="m3-btn-text" data-step="prefs">Editar respuestas</button></details>'+
      ui.field('message','','area','Cuéntale cómo sería su hogar',true)+
      '<fieldset class="paperwork-fieldset"><legend>Datos de papeleo (opcional ahora)</legend>'+ui.paperworkFields(adopterProfile||{},{embedded:true})+'</fieldset>'+
      ui.field('adult',false,'check',ui.fields.adult,true),'Confirmar solicitud'));
  }
  function openEdit() {
    if (!animal || !animal.mine || animal.demo) return;
    const initial = {...animal.d, name: animal.name, species: animal.species, age: animal.age, city: animal.city, story: animal.story, status: animal.status};
    open('Editar ficha de ' + animal.name,
      ui.form('edit', ui.listingFields(initial, true), 'Guardar cambios', animal.id,
        '<button type="button" class="m3-btn-text" data-step="cancel-edit">Cancelar</button>'));
    ui.bindCareFields(animal.d);
    content.querySelector('input,select,textarea')?.focus();
  }
  content.onclick = e => {
    const step = e.target.closest('[data-step]')?.dataset.step;
    if (step === 'prefs') preferences();
    if (step === 'apply') confirmRequest();
    if (step === 'edit') openEdit();
    if (step === 'cancel-edit') detail();
  };
  document.addEventListener('click',async e => {
    const target = e.target.closest('[data-listing],[data-offer]');
    if (!target) return;
    if (target.dataset.offer) {
      open('Dar en adopción',ui.form('new',ui.listingFields(),'Añadir etiqueta de adopción',target.dataset.offer));
      ui.bindCareFields({});
      return;
    }
    const current = ++version;
    open('Ficha de adopción','Cargando…');
    try {
      const [rows, profile] = await Promise.all([api(endpoint+'?id='+target.dataset.listing),api(endpoint+'/account')]);
      if (current !== version || !modal.open) return;
      if (!rows.length) return open('Adopción','Esta ficha ya no está disponible.');
      animal = rows[0];
      animal.d = JSON.parse(animal.details);
      account = profile;
      prefs = JSON.parse(account.answers || '{}');
      adopterProfile = account.demo ? null : await api(endpoint + '/adopter-profile').catch(() => null);
      if (current !== version || !modal.open) return;
      detail();
    } catch (e) { if (current === version) open('Adopción',esc(e.message)); }
  });

  modal.onsubmit = async e => {
    e.preventDefault();
    const form = e.target, action = form.dataset.form, submit = form.querySelector('.primary');
    if (submit.disabled) return;
    submit.disabled = true;
    const current = version;
    const data = values(form);
    const id = animal?.id;
    error.textContent = '';
    try {
      if (action === 'register') {
        await api(endpoint+'/shelter',{method:'POST',body:new FormData(form)});
        location.reload();
      } else if (action === 'new') {
        const result = await publish(form,null,form.dataset.id);
        const post = state.posts.find(p=>p.id === form.dataset.id);
        if (post) {
          post.adoption = {id:result.id, name:data.name, status:'Disponible', requested:false};
          const button = document.querySelector('[data-offer="'+post.id+'"]');
          if (button) button.outerHTML = tag(post);
        }
        if (current === version) modal.close();
        toast('Ficha publicada en Adoptar.');
      } else if (action === 'edit') {
        if (!animal || !animal.mine || animal.demo) return;
        if (data.status === 'Adoptado' && animal.status !== 'Adoptado' && !confirm('¿Marcar como adoptado y cerrar las solicitudes?')) return;
        const controls = [...modal.querySelectorAll('input,button,select,textarea')];
        const idleLabel = submit.textContent;
        submit.textContent = 'Guardando…';
        controls.forEach(el => el.disabled = true);
        let updated;
        try {
          updated = await api(endpoint + '/' + id, {method: 'PUT', body: JSON.stringify(ui.listingPayload(data))});
        } finally {
          controls.forEach(el => el.disabled = false);
          submit.textContent = idleLabel;
        }
        if (version !== current) return;
        animal = updated;
        animal.d = JSON.parse(animal.details);
        for (const post of state.posts) {
          if (post.adoption?.id !== id) continue;
          post.adoption.name = animal.name;
          post.adoption.status = animal.status;
          const button = document.querySelector('[data-post-card="'+post.id+'"] [data-listing]');
          if (button) button.outerHTML = tag(post);
        }
        detail();
        toast('Ficha actualizada.');
      } else if (action === 'prefs') {
        data.species = animal.species;
        if (!data.allowed || !data.space) throw Error('Necesitas permiso y espacio adecuado para adoptar.');
        await api(endpoint+'/profile',{method:'PUT',body:JSON.stringify(data)});
        if (version !== current) return;
        account.answers = JSON.stringify(data);
        prefs = data;
        if (ui.match(animal).blocked) detail();
        else confirmRequest();
      } else if (action === 'apply') {
        const pw = ui.paperworkPayload(data);
        const initialEmail = String(adopterProfile?.email ?? '').trim();
        const includePaperwork = ui.hasPaperworkValues(pw) || ui.hasPaperworkValues(adopterProfile) || pw.email !== initialEmail;
        const payload = { adult: Boolean(data.adult), message: data.message };
        if (includePaperwork) payload.adopterData = pw;
        const idleLabel = submit.textContent;
        submit.textContent = 'Guardando…';
        try {
          await api(endpoint+'/'+id+'/request',{method:'POST',body:JSON.stringify(payload)});
        } finally {
          submit.textContent = idleLabel;
        }
        for (const post of state.posts) {
          if (post.adoption?.id !== id) continue;
          post.adoption.requested = true;
          const button = document.querySelector('[data-post-card="'+post.id+'"] [data-listing]');
          if (button) button.outerHTML = tag(post);
        }
        if (version === current) modal.close();
        toast('Solicitud enviada. Puedes consultarla en Adoptar.');
      }
    } catch (err) {
      if (current === version) {
        error.textContent = err.message;
        error.scrollIntoView({block:'nearest'});
      }
    } finally { submit.disabled = false; }
  };
  return {prepare, tag, identity, publish};
}
