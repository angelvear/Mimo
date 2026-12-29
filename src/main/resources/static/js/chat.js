function createDirectChat(api, avatar, escape) {
  const el = id => document.getElementById('dm-' + id);
  const page = document.getElementById('dm');
  const list = el('list'), log = el('log'), history = el('history');
  const search = el('search').querySelector('input');
  const form = el('compose'), input = form.querySelector('textarea'), send = form.querySelector('[type=submit]');
  const request = (path, options) => api('/api/chat' + path, options);
  const media = createChatMedia(el, request, () => input.oninput());
  let active = false, pet, generation = 0, timer, blocked, sending, lastRead, loading;
  const stamp = date => new Date(date).toLocaleString('es-ES', {
    day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'
  });

  function badges(count) {
    for (const badge of document.querySelectorAll('[data-inbox] .dm-count')) {
      badge.hidden = !count;
      badge.textContent = count > 99 ? '99+' : count;
      badge.parentElement.setAttribute('aria-label', count ? 'Mensajes sin leer: ' + count : 'Mensajes');
    }
  }

  let listVersion = 0, listTimer;
  const drafts = new Map();

  function resetThread() {
    generation++;
    clearTimeout(timer);
    if (pet) {
      if (input.value) drafts.set(pet, input.value);
      else drafts.delete(pet);
    }
    pet = null;
    lastRead = 0;
    loading = sending = false;
    media.reset();
    log.replaceChildren();
    el('avatar').replaceChildren();
    el('title').textContent = 'Cargando…';
    el('handle').textContent = el('status').textContent = input.value = '';
    input.style.height = '';
    el('older').hidden = el('block').hidden = form.hidden = true;
    send.disabled = true;
  }

  function show(id = null) {
    if (!page.hidden && pet === id) return;
    resetThread();
    pet = id;
    page.hidden = false;
    page.classList.toggle('has-thread', !!pet);
    el('welcome').hidden = !!pet;
    el('head').hidden = history.hidden = !pet;
    if (pet) {
      input.value = drafts.get(pet) || '';
      search.value = '';
    }
    (pet ? el('title') : el('heading')).focus({preventScroll:true});
    highlight();
    updateList();
    refresh();
  }

  function leave() {
    if (page.hidden) return;
    resetThread();
    page.hidden = true;
    page.classList.remove('has-thread');
    listVersion++;
    clearTimeout(listTimer);
    list.replaceChildren();
    delete list.dataset.html;
    search.value = el('list-status').textContent = '';
    refresh();
  }

  function highlight() {
    for (const row of list.children) {
      if (row.dataset.message === pet) row.setAttribute('aria-current','true');
      else row.removeAttribute('aria-current');
    }
  }

  async function updateList() {
    clearTimeout(listTimer);
    if (page.hidden || document.hidden || !active) return;
    const version = ++listVersion;
    const term = search.value.trim();
    try {
      const rows = await request('?q=' + encodeURIComponent(term));
      if (version !== listVersion) return;
      el('list-status').textContent = '';
      renderList(rows, term);
      highlight();
      if (!term) badges(rows.reduce((n,r) => n + r.unread, 0));
    } catch (e) {
      if (version === listVersion) el('list-status').textContent = e.message;
    } finally {
      if (version === listVersion && !term) listTimer = setTimeout(updateList, 8000);
    }
  }

  function renderList(rows, term) {
    const html = rows.map(r => `
      <button class="dm-person" data-message="${r.id}">
        ${avatar(r.avatar_url,r.name)}
        <span><strong>${escape(r.name)}</strong>
          <small>${r.mine ? 'Tú: ' : ''}${escape(r.body || (r.media_type ? (r.media_type.startsWith('video/') ? 'Vídeo' : 'Foto') : '@' + r.handle))}</small>
        </span>
        ${r.unread ? '<span class="dm-count">' + r.unread + '</span>' : ''}
      </button>`).join('') || `<div class="dm-empty"><span class="material-symbols-rounded" aria-hidden="true">forum</span>
      <strong>${term ? 'Sin resultados' : 'Tu primera conversación'}</strong>
      ${term ? 'Prueba con otro nombre o usuario.' : 'Busca un perfil arriba para enviarle un mensaje.'}</div>`;
    if (list.dataset.html !== html || !list.childElementCount) {
      const focused = list.contains(document.activeElement) && document.activeElement.dataset.message;
      list.innerHTML = html;
      if (focused) list.querySelector('[data-message="' + focused + '"]')?.focus({preventScroll:true});
      list.dataset.html = html;
    }
  }

  function append(messages, older = false) {
    const nearBottom = history.scrollHeight - history.scrollTop - history.clientHeight < 72;
    const initial = !log.querySelector("[data-id]");
    const height = history.scrollHeight;
    if (initial || older) el('older').hidden = messages.length < 40;
    const fresh = messages.filter(m => !log.querySelector('[data-id="' + m.id + '"]'));
    if (!fresh.length && !initial) return;
    if (initial && !messages.length && log.childElementCount) return;
    if (initial) log.replaceChildren();
    if (!messages.length && initial) {
      log.innerHTML = '<p class="dm-empty">Escribe el primer mensaje para empezar la conversación.</p>';
    }
    const fragment = document.createDocumentFragment();
    for (const m of fresh.reverse()) {
      const item = document.createElement('div');
      item.className = 'dm-bubble' + (m.mine ? ' mine' : '');
      item.dataset.id = m.id;
      item.innerHTML = '<span>' + escape(m.body) + '</span><time>' + stamp(m.sent_at) + '</time>';
      if (m.media_type) media.render(item, m);
      fragment.append(item);
    }
    if (older) {
      log.prepend(fragment);
      history.scrollTop += history.scrollHeight - height;
    } else {
      // A reply may have arrived while our own message was being sent.
      const last = Number(log.lastElementChild?.dataset.id || 0);
      if (fresh[0]?.id < last) {
        for (const item of [...fragment.children]) {
          const next = [...log.children].find(node => Number(node.dataset.id) > Number(item.dataset.id));
          log.insertBefore(item, next || null);
        }
      } else {
        log.append(fragment);
      }
      if (initial || nearBottom || fresh.at(-1)?.mine) history.scrollTop = history.scrollHeight;
    }
  }

  async function refresh() {
    clearTimeout(timer);
    if (!active || document.hidden || loading) return;
    const epoch = generation;
    loading = true;
    try {
      if (page.hidden) {
        const count = await request('/unread');
        if (epoch === generation) badges(count);
      } else if (pet) {
        const data = await request('/' + pet);
        if (epoch !== generation) return;
        const p = data.profile;
        el('title').textContent = p.name;
        el('handle').textContent = '@' + p.handle;
        if (!el('avatar').childElementCount) el('avatar').innerHTML = avatar(p.avatar_url,p.name);
        blocked = data.blocked;
        const label = blocked ? 'Desbloquear mensajes' : 'Bloquear mensajes';
        el('block').hidden = false;
        el('block').title = label;
        el('block').setAttribute('aria-label',label);
        const wasHidden = form.hidden;
        form.hidden = blocked || data.unavailable;
        if (wasHidden && !form.hidden) input.oninput();
        if (form.hidden && media.file) media.clear();
        el('status').textContent = blocked ? 'Has bloqueado los mensajes de este perfil.' :
          data.unavailable ? 'Esta conversación no admite mensajes.' : '';
        append(data.messages);
        const newest = data.messages.find(m => !m.mine)?.id;
        if (newest && newest > lastRead && !document.hidden) {
          await request('/' + pet + '/read?through=' + newest, {method:'POST'});
          if (epoch === generation) { lastRead = newest; updateList(); }
        }
      }
    } catch (e) {
      if (epoch === generation && !page.hidden) el('status').textContent = e.message;
    } finally {
      if (epoch === generation) {
        loading = false;
        if (page.hidden || pet) timer = setTimeout(refresh, pet ? 3500 : 30000);
      }
    }
  }

  document.addEventListener('visibilitychange', () => { refresh(); updateList(); });
  el('welcome').querySelector('button').onclick = () => search.focus();
  el('back').onclick = () => show();
  search.oninput = () => {
    listVersion++;
    clearTimeout(listTimer);
    list.replaceChildren();
    listTimer = setTimeout(updateList,250);
  };
  el('older').onclick = async () => {
    const epoch = generation;
    el('older').disabled = true;
    try {
      const data = await request('/' + pet + '?before=' + log.firstElementChild.dataset.id);
      if (epoch === generation) append(data.messages,true);
    } catch (e) {
      if (epoch === generation) el('status').textContent = e.message;
    } finally { el('older').disabled = false; }
  };
  el('block').onclick = async () => {
    if (!blocked && !confirm('¿Bloquear los mensajes de este perfil? Ninguno podrá escribir al otro hasta que lo desbloquees.')) return;
    const epoch = generation;
    try {
      await request('/' + pet + '/block?enabled=' + !blocked,{method:'PUT'});
      if (epoch === generation) refresh();
    } catch (e) {
      if (epoch === generation) el('status').textContent = e.message;
    }
  };
  input.oninput = () => {
    send.disabled = sending || (!media.file && !input.value.trim());
    input.style.height = 'auto';
    input.style.height = input.scrollHeight + 'px';
  };
  input.onkeydown = e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !matchMedia('(pointer:coarse)').matches) {
      e.preventDefault();
      form.requestSubmit();
    }
  };
  form.onsubmit = async e => {
    e.preventDefault();
    const body = input.value, epoch = generation, recipient = pet;
    const file = media.file;
    if ((!body.trim() && !file) || sending || form.hidden) return;
    el('upload').textContent = '';
    sending = send.disabled = true;
    try {
      let message;
      if (file) {
        const data = new FormData();
        data.append('file',file);
        data.append('caption',body);
        media.busy(true);
        message = await request('/' + pet + '/media',{method:'POST',body:data});
      } else {
        message = await request('/' + pet,{method:'POST',body:JSON.stringify({body})});
      }
      if (epoch !== generation) {
        if (drafts.get(recipient) === body) drafts.delete(recipient);
        return;
      }
      if (input.value === body) input.value = '';
      if (file) media.clear();
      append([message]);
      updateList();
      input.focus();
    } catch (err) {
      if (epoch === generation) el('upload').textContent = err.message;
    } finally {
      if (epoch === generation) { sending = false; media.busy(false); input.oninput(); }
    }
  };
  return {
    show, leave,
    start() { active = true; refresh(); },
    stop() {
      active = false;
      leave();
      clearTimeout(timer);
      drafts.clear();
      badges(0);
    }
  };
}
