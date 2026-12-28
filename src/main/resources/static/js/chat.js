function createDirectChat(api, avatar, escape) {
  const el = id => document.getElementById('dm-' + id);
  const dialog = document.getElementById('dm');
  const list = el('list'), log = el('log'), history = el('history');
  const search = el('search').querySelector('input');
  const form = el('compose'), input = form.querySelector('textarea'), send = form.querySelector('button');
  const request = (path, options) => api('/api/chat' + path, options);
  let active = false, pet, generation = 0, timer, blocked, sending, lastRead, loading;
  const stamp = date => new Date(date).toLocaleString('es-ES', {
    day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'
  });

  function badges(count) {
    for (const badge of document.querySelectorAll('.dm-count')) {
      badge.hidden = !count;
      badge.textContent = count > 99 ? '99+' : count;
      badge.parentElement.setAttribute('aria-label', count ? 'Mensajes sin leer: ' + count : 'Mensajes');
    }
  }

  function reset() {
    generation++;
    clearTimeout(timer);
    pet = null;
    lastRead = 0;
    loading = sending = false;
    list.replaceChildren();
    delete list.dataset.html;
    log.replaceChildren();
    el('avatar').replaceChildren();
    el('title').textContent = 'Mensajes';
    el('status').textContent = search.value = input.value = '';
    input.style.height = '';
    el('older').hidden = el('block').hidden = form.hidden = true;
    send.disabled = true;
  }

  function show(id = null) {
    reset();
    pet = id;
    list.hidden = el('search').hidden = !!id;
    history.hidden = el('back').hidden = !id;
    if (!dialog.open) dialog.showModal();
    (id ? el('back') : el('close')).focus();
    el('status').textContent = 'Cargando…';
    refresh();
  }

  function renderList(rows, term) {
    const html = rows.map(r => `
      <button class="dm-person" data-message="${r.id}">
        ${avatar(r.avatar_url,r.name)}
        <span><strong>${escape(r.name)}</strong>
          <small>${r.mine ? 'Tú: ' : ''}${escape(r.body || '@' + r.handle)}</small>
        </span>
        ${r.unread ? '<span class="dm-count">' + r.unread + '</span>' : ''}
      </button>`).join('') || `<div class="dm-empty"><span class="material-symbols-rounded" aria-hidden="true">forum</span>
      <strong>${term ? 'Sin resultados' : 'Tu primera conversación'}</strong>
      ${term ? 'Prueba con otro nombre o usuario.' : 'Busca un perfil arriba para enviarle un mensaje.'}</div>`;
    if (list.dataset.html !== html || !list.childElementCount) {
      list.innerHTML = html;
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
      if (!dialog.open) {
        const count = await request('/unread');
        if (epoch === generation) badges(count);
      } else if (!pet) {
        const term = search.value.trim();
        const rows = await request('?q=' + encodeURIComponent(term));
        if (epoch !== generation) return;
        el('status').textContent = '';
        renderList(rows, term);
        if (!term) badges(rows.reduce((n,r) => n + r.unread, 0));
      } else {
        const data = await request('/' + pet);
        if (epoch !== generation) return;
        const p = data.profile;
        el('title').textContent = p.name;
        if (!el('avatar').childElementCount) el('avatar').innerHTML = avatar(p.avatar_url,p.name);
        blocked = data.blocked;
        const label = blocked ? 'Desbloquear mensajes' : 'Bloquear mensajes';
        el('block').hidden = false;
        el('block').title = label;
        el('block').setAttribute('aria-label',label);
        form.hidden = blocked || data.unavailable;
        el('status').textContent = blocked ? 'Has bloqueado los mensajes de este perfil.' :
          data.unavailable ? 'Esta conversación no admite mensajes.' : '';
        append(data.messages);
        const newest = data.messages.find(m => !m.mine)?.id;
        if (newest && newest > lastRead && !document.hidden) {
          await request('/' + pet + '/read?through=' + newest, {method:'POST'});
          if (epoch === generation) lastRead = newest;
        }
      }
    } catch (e) {
      if (epoch === generation && dialog.open) el('status').textContent = e.message;
    } finally {
      if (epoch === generation) {
        loading = false;
        timer = setTimeout(refresh, dialog.open ? (pet ? 3500 : 8000) : 30000);
      }
    }
  }

  document.addEventListener('click', e => {
    const target = e.target.closest('[data-inbox],[data-message]');
    if (active && target) show(target.dataset.message);
  });
  document.addEventListener('visibilitychange', refresh);
  dialog.addEventListener('close', () => { reset(); refresh(); });
  el('close').onclick = () => dialog.close();
  el('back').onclick = () => show();
  search.oninput = () => {
    generation++;
    loading = false;
    clearTimeout(timer);
    list.replaceChildren();
    timer = setTimeout(refresh,250);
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
      if (epoch === generation) show(pet);
    } catch (e) {
      if (epoch === generation) el('status').textContent = e.message;
    }
  };
  input.oninput = () => {
    send.disabled = sending || !input.value.trim();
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
    const body = input.value, epoch = generation;
    if (!body.trim() || sending || form.hidden) return;
    sending = send.disabled = true;
    try {
      const message = await request('/' + pet,{method:'POST',body:JSON.stringify({body})});
      if (epoch !== generation) return;
      if (input.value === body) input.value = '';
      append([message]);
      input.focus();
    } catch (err) {
      if (epoch === generation) el('status').textContent = err.message;
    } finally {
      if (epoch === generation) { sending = false; input.oninput(); }
    }
  };
  return {
    start() { active = true; refresh(); },
    stop() {
      active = false;
      dialog.close();
      reset();
      badges(0);
    }
  };
}
