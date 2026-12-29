(() => {
  const sidebar = document.querySelector('.mimo-sidebar');
  const adoption = document.body.classList.contains('adoption-page');
  const icon = name => '<span class="material-symbols-rounded" aria-hidden="true">' + name + '</span>';
  function control(section, attributes, content) {
    if (adoption) return `<a href="/?section=${section}" ${attributes}>${content}</a>`;
    return `<button type="button" ${attributes}>${content}</button>`;
  }
  function tab(section, symbol, label, badge = '') {
    return control(section, `class="m3-drawer-item nav-btn" data-nav="${section}"`,
      `<span>${icon(symbol)}${label}</span>${badge}`);
  }
  sidebar.innerHTML = `
    <div class="sidebar-layout">
      <div>
        ${control('feed','id="btn-brand-home"', '<img class="mimo-logo" src="/brand/mimo.svg" width="104" height="32" alt="Mimo">')}
        ${control('publish','class="m3-fab" id="btn-desktop-new-post"',icon('add')+'Publicar foto')}
        <nav aria-label="Navegación principal">
          ${tab('feed','home','Inicio')}
          ${tab('favorites','favorite','Mis favoritos','<span id="nav-favorites-badge"></span>')}
          <a href="/adoptar.html" class="m3-drawer-item${adoption ? ' is-active' : ''}" ${adoption ? 'aria-current="page"' : ''}>
            <span>${icon('volunteer_activism')}Adoptar</span>
          </a>
          ${control('messages','class="m3-drawer-item" data-inbox',
            '<span>'+icon('chat_bubble')+'Mensajes</span><span class="dm-count" hidden></span>')}
          ${tab('my-profile','person','Mi mascota')}
        </nav>
      </div>
      <div class="sidebar-footer">
        <button type="button" class="install-mimo" data-install>${icon('install_mobile')}Instalar Mimo</button>
        <div class="account-direct"></div>
      </div>
    </div>`;
})();
