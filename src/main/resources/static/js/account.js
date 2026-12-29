function setupAccountMenu(api, logout) {
  const box = document.createElement('dialog');
  box.id = 'account-dialog';
  box.setAttribute('aria-labelledby', 'account-title');
  const icon = name => '<span class="material-symbols-rounded" aria-hidden="true">' + name + '</span>';
  box.innerHTML = `
    <div class="account-heading">
      <button type="button" class="account-toggle" aria-label="Volver al menú" hidden>${icon('arrow_back')}</button>
      <h2 id="account-title">Mi cuenta</h2>
      <button type="button" class="account-toggle" aria-label="Cerrar menú">${icon('close')}</button>
    </div>
    <div class="account-links">
      <button type="button">${icon('settings')}Configuración ${icon('chevron_right')}</button>
      <button type="button">${icon('logout')}Cerrar sesión</button>
    </div>
    <form>
      <fieldset>
        <legend>¿Quién puede enviarte mensajes?</legend>
        <label><input type="radio" name="audience" value="everyone">Todos</label>
        <label><input type="radio" name="audience" value="followers">Solo mis seguidores</label>
        <label><input type="radio" name="audience" value="mutual">Solo quienes me siguen y a quienes sigo</label>
        <label><input type="radio" name="audience" value="nobody">Nadie</label>
      </fieldset>
      <p>Se aplica también a los chats abiertos. El historial se conserva y los bloqueos siguen activos.</p>
      <div role="status"></div>
      <button type="submit" class="m3-btn-filled">Guardar cambios</button>
    </form>`;
  const [back, close, settings, exit, save] = box.querySelectorAll('button');
  const title = box.querySelector('h2'), links = box.querySelector('.account-links');
  const form = box.querySelector('form'), fields = form.querySelector('fieldset');
  const status = box.querySelector('[role=status]');
  let version = 0;
  function menu() {
    version++;
    form.hidden = back.hidden = true;
    links.hidden = false;
    title.textContent = 'Mi cuenta';
    if (!box.open) box.showModal();
    settings.focus();
  }
  for (const button of document.querySelectorAll('.account-toggle')) button.onclick = menu;
  document.body.append(box);
  back.onclick = menu;
  close.onclick = () => box.close();
  box.onclose = () => { version++; };
  box.onclick = e => {
    if (e.target !== box) return;
    const rect = box.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) box.close();
  };
  exit.onclick = () => { box.close(); logout(); };
  for (const group of document.querySelectorAll('.account-direct')) {
    group.innerHTML = `
      <button type="button" aria-haspopup="dialog">${icon('settings')}Configuración</button>
      <button type="button">${icon('logout')}Cerrar sesión</button>`;
    group.firstElementChild.onclick = () => openSettings(false);
    group.lastElementChild.onclick = () => logout();
  }
  settings.onclick = () => openSettings(true);
  async function openSettings(fromMenu) {
    const current = ++version;
    links.hidden = true;
    back.hidden = !fromMenu;
    form.hidden = false;
    title.textContent = 'Configuración';
    if (!box.open) box.showModal();
    (fromMenu ? back : close).focus();
    form.reset();
    fields.disabled = save.disabled = true;
    status.textContent = 'Cargando privacidad…';
    try {
      const result = await api('/api/chat/privacy');
      if (current !== version) return;
      form.elements.audience.value = result.audience;
      fields.disabled = save.disabled = false;
      status.textContent = '';
    } catch (e) {
      if (current === version) status.textContent = e.message;
    }
  }
  form.onchange = () => { status.textContent = ''; };
  form.onsubmit = async e => {
    e.preventDefault();
    if (save.disabled) return;
    const current = version;
    const audience = form.elements.audience.value;
    fields.disabled = save.disabled = true;
    status.textContent = 'Guardando…';
    try {
      await api('/api/chat/privacy',{method:'PUT',body:JSON.stringify({audience})});
      if (current === version) status.textContent = 'Privacidad guardada.';
    } catch (err) {
      if (current === version) status.textContent = err.message;
    } finally {
      if (current === version) fields.disabled = save.disabled = false;
    }
  };
}
