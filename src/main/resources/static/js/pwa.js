(() => {
  if (!window.isSecureContext || !('serviceWorker' in navigator)) return;
  let promptEvent;
  const standalone = matchMedia('(display-mode: standalone)');
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  function sync() {
    document.documentElement.classList.toggle('can-install', !standalone.matches &&
      !navigator.standalone && Boolean(promptEvent || ios));
  }
  standalone.addEventListener('change', sync);
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    promptEvent = event;
    sync();
  });
  window.addEventListener('appinstalled', () => {
    promptEvent = null;
    document.documentElement.classList.remove('can-install');
  });

  document.addEventListener('click', async event => {
    if (!event.target.closest('[data-install]')) return;
    if (promptEvent) {
      const current = promptEvent;
      promptEvent = null;
      sync();
      try {
        await current.prompt();
      } catch {
        window.alert('Abre el menú del navegador y elige Instalar Mimo.');
      }
    } else if (ios) {
      const help = document.createElement('dialog');
      help.className = 'install-help';
      help.setAttribute('aria-labelledby','install-title');
      help.innerHTML = '<h2 id="install-title">Instalar Mimo</h2><p>En Safari, pulsa Compartir y elige «Añadir a pantalla de inicio». Si aparece «Abrir como app web», actívalo y pulsa Añadir.</p><form method="dialog"><button class="m3-btn-filled">Entendido</button></form>';
      document.body.appendChild(help);
      help.addEventListener('close', () => help.remove(), {once:true});
      help.showModal();
    }
  });

  navigator.serviceWorker.register('/sw.js', {scope:'/',updateViaCache:'none'})
    .then(sync).catch(error => console.warn('Mimo no pudo activar el modo sin conexión.',error));
})();