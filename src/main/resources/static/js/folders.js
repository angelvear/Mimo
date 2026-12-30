function createPhotoFolders(state, api, escape, render) {
  const $ = id => document.getElementById(id);
  const endpoint = '/api/posts/folders';
  const dialog = $('folder-dialog'), form = dialog.querySelector('form');
  const upload = $('upload-folder-id');
  const selected = new Set();
  let profileId, manager = false;
  let bar, list = [], filter = 'all', selecting = false, uploadVersion = 0;

  const options = rows => rows.map(f => `<option value="${f.id}">${escape(f.name)}</option>`).join('');
  const active = () => list.find(f => f.id === filter);
  function visible() {
    if (!bar?.isConnected || $('profile-section').classList.contains('hidden')) return state.posts;
    if (filter === 'all') {
      if (selecting) return state.posts;
      const grouped = new Set(list.map(f => f.id));
      return state.posts.filter(p => !grouped.has(p.folderId));
    }
    return state.posts.filter(p => (p.folderId || '') === filter);
  }

  function feedback(message) {
    const status = document.createElement('p');
    status.setAttribute('role','status');
    bar.append(status);
    status.textContent = message;
  }

  function promptFolder(title, fields, action, save) {
    $('folder-title').textContent = title;
    $('folder-body').innerHTML = fields;
    const submit = form.querySelector('[type=submit]');
    const error = form.querySelector('[role=alert]');
    submit.textContent = action;
    error.textContent = '';
    submit.disabled = false;
    const cancel = form.querySelector('[type=button]');
    cancel.disabled = false;
    cancel.onclick = () => dialog.close();
    dialog.oncancel = event => { if (submit.disabled) event.preventDefault(); };
    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled) return;
      cancel.disabled = submit.disabled = true;
      const session = state.token;
      try {
        const done = await save(new FormData(form));
        if (state.token === session && dialog.open) {
          dialog.close();
          done();
        }
      } catch (err) {
        error.textContent = err.message;
      } finally {
        cancel.disabled = submit.disabled = false;
      }
    };
    dialog.showModal();
    form.querySelector('input,select')?.focus();
  }

  function edit(folder, forUpload = false) {
    promptFolder(folder ? 'Renombrar carpeta' : 'Nueva carpeta',
      `<label>Nombre del animal<input class="m3-field" name="name" maxlength="60" required placeholder="Por ejemplo, Luna" value="${escape(folder?.name || '')}"></label>`,
      folder ? 'Guardar' : 'Crear carpeta', async data => {
        const name = data.get('name').trim();
        if (!name) throw Error('Escribe el nombre del animal.');
        const saved = await api(endpoint + (folder ? '/' + folder.id : ''), {
          method:folder ? 'PUT' : 'POST', body:JSON.stringify({name})
        });
        return () => {
          if (manager && bar?.isConnected) {
            list = list.filter(f => f.id !== saved.id).concat(saved).sort((a,b) => a.name.localeCompare(b.name,'es'));
          }
          if (forUpload) {
            upload.add(new Option(saved.name,saved.id));
            upload.value = saved.id;
            if (manager && bar?.isConnected && !selecting) paint();
          } else {
            filter = folder ? saved.id : 'all';
            refresh();
            feedback(folder ? 'Nombre actualizado.' : 'Carpeta creada.' + (state.posts.length ? ' Usa «Seleccionar» para añadir fotos.' : ''));
          }
        };
      });
  }

  function remove() {
    const folder = active();
    promptFolder('¿Eliminar «' + folder.name + '»?', 'Las fotos seguirán publicadas y aparecerán en «Sin carpeta».',
      'Eliminar carpeta', async () => {
        await api(endpoint + '/' + folder.id, {method:'DELETE'});
        return () => {
          list = list.filter(f => f.id !== folder.id);
          state.posts.forEach(p => { if (p.folderId === folder.id) p.folderId = null; });
          filter = 'all';
          refresh();
          feedback('Carpeta eliminada. Se han conservado las fotos.');
        };
      });
  }

  function move() {
    const posts = [...selected];
    const destinations = list.filter(f => f.id !== filter);
    promptFolder(posts.length === 1 ? 'Mover una foto' : 'Mover ' + posts.length + ' fotos',
      `<label>Destino<select name="folder" class="m3-field">${options(destinations)}${filter === '' ? '' : '<option value="">Sin carpeta</option>'}</select></label>`,
      'Mover', async data => {
        const folderId = data.get('folder') || null;
        await api(endpoint + '/move', {method:'PUT',body:JSON.stringify({folderId,posts})});
        return () => {
          state.posts.forEach(p => { if (selected.has(p.id)) p.folderId = folderId; });
          filter = folderId || 'all';
          refresh();
          feedback('Fotos organizadas.');
        };
      });
  }

  function markSelection() {
    for (const tile of document.querySelectorAll('#posts-stream [data-thumbnail]')) {
      if (selecting) {
        tile.removeAttribute('aria-haspopup');
        tile.setAttribute('aria-pressed',String(selected.has(tile.dataset.thumbnail)));
      } else {
        tile.removeAttribute('aria-pressed');
        tile.setAttribute('aria-haspopup','dialog');
      }
    }
  }

  function toggle(id) {
    if (!selecting) return false;
    if (selected.has(id)) selected.delete(id); else selected.add(id);
    const button = $('folder-move');
    button.disabled = !selected.size;
    button.textContent = 'Mover (' + selected.size + ')';
    markSelection();
    return true;
  }

  function paint() {
    const covers = new Map();
    const counts = new Map();
    for (const post of state.posts) {
      const id = post.folderId || '';
      if (id && !covers.has(id)) covers.set(id,post);
      counts.set(id,(counts.get(id) || 0)+1);
    }
    if (!manager) {
      bar.innerHTML = '';
      paintAlbums(counts, covers);
      return;
    }
    const rows = [{id:'',name:'Sin carpeta'}, ...list].map(f => ({id:f.id,name:f.name+' ('+(counts.get(f.id)||0)+')'}));
    bar.innerHTML = selecting
      ? `<div class="folder-row"><button type="button" class="m3-btn-text" id="folder-cancel">Cancelar</button>
          <button type="button" class="m3-btn-filled" id="folder-move" disabled>Mover (0)</button></div>
          <p>Selecciona las fotos que quieras mover.</p>`
      : `<div class="folder-row">
          <span class="material-symbols-rounded" aria-hidden="true">folder</span>
          <select id="folder-filter" class="m3-field" aria-label="Filtrar por carpeta">
            <option value="all">Perfil (${state.posts.length})</option>${options(rows)}
          </select>
          <button type="button" class="m3-btn-tonal" id="folder-new">Nueva carpeta</button>
        </div>
        <div class="folder-row">
          ${active() ? '<button type="button" class="m3-btn-text" id="folder-rename">Renombrar</button><button type="button" class="m3-btn-text" id="folder-delete">Eliminar</button>' : '<p>Las carpetas con fotos son públicas.</p>'}
          ${list.length && (filter === 'all' ? state.posts.length : visible().length) ? '<button type="button" class="m3-btn-outlined" id="folder-select">Seleccionar</button>' : ''}
        </div>`;
    if (selecting) {
      $('folder-cancel').onclick = cancelSelection;
      $('folder-move').onclick = move;
    } else {
      $('folder-filter').value = filter;
      $('folder-filter').onchange = e => { filter = e.target.value; refresh(); $('folder-filter').focus({preventScroll:true}); };
      $('folder-new').onclick = () => edit(null);
      if (active()) {
        $('folder-rename').onclick = () => edit(active());
        $('folder-delete').onclick = remove;
      }
      if ($('folder-select')) $('folder-select').onclick = () => {
        selecting = true;
        paint();
        render();
        document.querySelector('#posts-stream [data-thumbnail]')?.focus({preventScroll:true});
      };
      paintAlbums(counts, covers);
    }
  }

  function paintAlbums(counts, covers) {
    if (filter !== 'all') {
      bar.insertAdjacentHTML('beforeend', `<div class="folder-heading">
        <button type="button" class="m3-btn-text" data-back-folders>
          <span aria-hidden="true" class="material-symbols-rounded">arrow_back</span>Volver
        </button>
        <h3>${escape(active()?.name || 'Sin carpeta')}</h3>
      </div>`);
      bar.querySelector('[data-back-folders]').onclick = () => {
        const previous = filter;
        filter = 'all';
        refresh();
        (bar.querySelector('[data-folder="' + previous + '"]') || $('folder-filter'))?.focus({preventScroll:true});
      };
      return;
    }
    if (!covers.size) return;
    const cards = list.filter(f => covers.has(f.id)).map(f => {
      const count = counts.get(f.id);
      return `<button type="button" class="folder-card" data-folder="${f.id}">
        <img loading="lazy" src="${escape(covers.get(f.id).imageUrl)}" alt="">
        <span aria-hidden="true" class="material-symbols-rounded">folder</span>
        <strong>${escape(f.name)}</strong>
        <small>${count} ${count === 1 ? 'foto' : 'fotos'}</small>
      </button>`;
    });
    bar.insertAdjacentHTML('beforeend', `<div class="profile-album folder-grid">${cards.join('')}</div>
      ${visible().length ? '<h3 class="loose-heading">Otras fotos</h3>' : ''}`);
    bar.querySelectorAll('[data-folder]').forEach(button => {
      button.onclick = () => {
        filter = button.dataset.folder;
        refresh();
        bar.querySelector('[data-back-folders]').focus();
      };
    });
  }

  function leaveProfile() {
    if (!bar?.isConnected || $('profile-section').classList.contains('hidden')) return;
    if (selecting || filter !== 'all') {
      filter = 'all';
      refresh();
    }
  }

  function cancelSelection() {
    if (!selecting) return;
    selecting = false;
    selected.clear();
    if (bar?.isConnected) { paint(); render(); }
  }

  function refresh() {
    selecting = false;
    selected.clear();
    paint();
    render();
  }

  function mount(section, detail) {
    bar = null;
    selecting = false;
    selected.clear();
    manager = detail.pet.canManageFolders;
    if (profileId !== detail.pet.id) filter = 'all';
    profileId = detail.pet.id;
    list = detail.folders || [];
    if (!manager && !list.length) return;
    if (filter && !active()) filter = 'all';
    bar = document.createElement('div');
    bar.className = 'folder-tools';
    section.append(bar);
    paint();
  }

  $('upload-add-folder').onclick = () => edit(null,true);
  async function prepareUpload() {
    const version = ++uploadVersion;
    const box = $('upload-folder');
    box.hidden = !state.myPet?.canManageFolders;
    upload.replaceChildren(new Option('Sin carpeta',''));
    if (box.hidden) return;
    const status = box.querySelector('[role=status]');
    status.textContent = 'Cargando carpetas…';
    $('upload-add-folder').disabled = upload.disabled = true;
    try {
      const rows = await api(endpoint);
      if (version !== uploadVersion) return;
      upload.insertAdjacentHTML('beforeend',options(rows));
      if (state.activeTab === 'my-profile' && active()) upload.value = filter;
      status.textContent = '';
    } catch (err) {
      if (version === uploadVersion) status.textContent = err.message;
    } finally {
      if (version === uploadVersion) $('upload-add-folder').disabled = upload.disabled = false;
    }
  }

  function reset() {
    ++uploadVersion;
    dialog.close();
    $('folder-body').replaceChildren();
    filter = 'all';
    manager = false;
    profileId = null;
    list = [];
    bar = null;
    cancelSelection();
    upload.replaceChildren();
  }
  return {mount,visible,overview:() => filter === 'all',markSelection,toggle,leaveProfile,reset,prepareUpload,
    uploadId:() => state.myPet?.canManageFolders ? upload.value : ''};
}
