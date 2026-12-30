(() => {
  const sidebar = document.querySelector('.mimo-sidebar');
  const icon = name => '<span class="material-symbols-rounded" aria-hidden="true">' + name + '</span>';
  function control(attributes, content) {
    return `<button type="button" ${attributes}>${content}</button>`;
  }
  function tab(section, symbol, label, badge = '') {
    return control(`class="m3-drawer-item nav-btn" data-nav="${section}"`,
      `<span>${icon(symbol)}${label}</span>${badge}`);
  }
  sidebar.innerHTML = `
    <div class="sidebar-layout">
      <div>
        ${control('id="btn-brand-home"', '<img class="mimo-logo" src="/brand/mimo.svg" width="104" height="32" alt="Mimo">')}
        ${control('class="m3-fab" id="btn-desktop-new-post"',icon('add')+'Publicar foto')}
        <nav aria-label="Navegación principal">
          ${tab('feed','home','Inicio')}
          ${tab('favorites','favorite','Mis favoritos','<span id="nav-favorites-badge"></span>')}
          ${tab('adopt','volunteer_activism','Adoptar')}
          ${control('class="m3-drawer-item" data-inbox',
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
