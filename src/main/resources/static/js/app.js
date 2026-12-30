(() => {
  const TOKEN_KEY = 'petgram_jwt';

  // Perfiles reales precargados en DemoDataSeeder.java para la vista previa de presentación
  const LANDING_PETS = {
    bruno: {
      name: 'Bruno',
      handle: 'bruno_golden',
      animalType: 'Perro',
      breed: 'Golden Retriever',
      age: '3 años',
      story: 'Adoptado de cachorro en Asturias. Experto en robar calcetines y buscar piñas en el parque todas las mañanas.',
      caption: 'Tarde perfecta de carreras por el césped. Hoy batió su récord trayendo la pelota 14 veces seguidas.',
      commentAuthor: 'Mishi',
      commentText: 'Ese collar azul te queda genial, Bruno.',
      photoUrl: '/seed/bruno.jpg',
      alt: 'Bruno, Golden Retriever sentado en el césped'
    },
    mishi: {
      name: 'Mishi',
      handle: 'mishi_sol',
      animalType: 'Gato',
      breed: 'Común Europeo Naranja',
      age: '2 años',
      story: 'Catador oficial de rayos de sol junto a las macetas. Duerme dieciséis horas y corre a las tres de la madrugada.',
      caption: 'Control de calidad de la ventana del salón superado. Las plantas siguen intactas… por ahora.',
      commentAuthor: 'Kiwi',
      commentText: 'Cuidado con esa maceta que nos conocemos.',
      photoUrl: '/seed/mishi.jpg',
      alt: 'Mishi, gato naranja tumbado al sol junto a la ventana'
    },
    copito: {
      name: 'Copito',
      handle: 'copito_belier',
      animalType: 'Conejo',
      breed: 'Belier Holandés',
      age: '8 meses',
      story: 'Pequeño pero con mucha energía. Si escucha abrir la nevera aparece dando saltos en menos de tres segundos.',
      caption: 'Hora de la merienda crujiente. Nada supera las hojas frescas de zanahoria después de la siesta.',
      commentAuthor: 'Bruno',
      commentText: '¡Guárdame un trocito de zanahoria!',
      photoUrl: '/seed/copito.jpg',
      alt: 'Copito, conejo Belier Holandés comiendo zanahoria'
    },
    kiwi: {
      name: 'Kiwi',
      handle: 'kiwi_plumas',
      animalType: 'Ave',
      breed: 'Cotorra de mejillas verdes',
      age: '4 años',
      story: 'Supervisor de teletrabajo a tiempo completo. Sabe silbar dos canciones y picotear las teclas cuando quiere mimos.',
      caption: 'Ayudando con el café de la mañana antes de empezar la primera reunión del día.',
      commentAuthor: 'Copito',
      commentText: 'El mejor compañero de escritorio.',
      photoUrl: '/seed/kiwi.jpg',
      alt: 'Kiwi, cotorra de mejillas verdes junto a una taza de café'
    }
  };

  const state = {
    token: localStorage.getItem(TOKEN_KEY) || null,
    user: null,
    myPet: null,
    authMode: 'login', // 'login' | 'register'
    activeTab: 'feed', // 'feed' | 'favorites' | 'my-profile' | 'pet-profile'
    viewedPetId: null,
    favoriteFilterPetId: null,
    posts: [],
    followingPets: [],
    discoverPets: [],
    authConfig: { googleClientId: '', demoAccountEnabled: false },
    activeDialogId: null,
    lastFocusedTrigger: null,
    pendingDelete: null // { type: 'post' | 'comment', postId, commentId }
  };

  // Utilidades DOM y formato
  const $ = (id) => document.getElementById(id);

  function escapeHtml(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function timeAgo(isoString) {
    if (!isoString) return 'Ahora';
    const diffSec = Math.max(1, Math.floor((Date.now() - new Date(isoString).getTime()) / 1000));
    if (diffSec < 60) return 'Hace un momento';
    const min = Math.floor(diffSec / 60);
    if (min < 60) return `Hace ${min} min`;
    const hours = Math.floor(min / 60);
    if (hours < 24) return `Hace ${hours} h`;
    const days = Math.floor(hours / 24);
    if (days === 1) return 'Ayer';
    if (days < 30) return `Hace ${days} días`;
    return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' }).format(new Date(isoString));
  }

  function renderAvatarHtml(avatarUrl, name, sizeClasses = 'w-10 h-10 text-sm') {
    if (avatarUrl) {
      return `<img src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(name)}" class="${sizeClasses} rounded-full object-cover shrink-0 bg-surface-container m3-media-frame" />`;
    }
    const initial = (name || '?').trim().charAt(0).toUpperCase();
    return `<div aria-hidden="true" class="${sizeClasses} rounded-full m3-avatar-fallback font-display font-medium flex items-center justify-center shrink-0">${escapeHtml(initial)}</div>`;
  }

  function showToast(message, type = 'success') {
    const container = $('toast-container');
    const el = document.createElement('div');
    const isError = type === 'error';
    el.className = `pointer-events-auto m3-snackbar ${isError ? 'is-error flex items-center gap-3' : ''} px-4 py-3 font-normal transition-opacity duration-200 max-w-[92vw] sm:max-w-sm text-center md:text-start`;

    const msgSpan = document.createElement('span');
    msgSpan.textContent = message;
    el.appendChild(msgSpan);

    if (isError) {
      // Los avisos de error permanecen visibles hasta que la persona los cierre
      el.setAttribute('role', 'alert');
      const dismissBtn = document.createElement('button');
      dismissBtn.type = 'button';
      dismissBtn.className = 'shrink-0 px-2 py-1 rounded-full text-[0.8125rem] font-medium underline underline-offset-2 text-on-error';
      dismissBtn.textContent = 'Cerrar';
      dismissBtn.addEventListener('click', () => el.remove());
      el.appendChild(dismissBtn);
      container.appendChild(el);
      return;
    }

    container.appendChild(el);
    setTimeout(() => {
      el.classList.add('opacity-0');
      setTimeout(() => el.remove(), 220);
    }, 3400);
  }

  function setButtonLoading(btn, isLoading, loadingLabel, idleLabel, labelEl = null) {
    if (!btn) return;
    btn.disabled = isLoading;
    const target = labelEl || btn;
    target.textContent = isLoading ? loadingLabel : idleLabel;
  }

  function setFieldInvalid(inputId, invalid) {
    const el = $(inputId);
    if (!el) return;
    if (invalid) {
      el.setAttribute('aria-invalid', 'true');
    } else {
      el.removeAttribute('aria-invalid');
    }
  }

  function focusViewHeading(headingId) {
    const h = $(headingId);
    if (h) {
      requestAnimationFrame(() => h.focus({ preventScroll: true }));
    }
  }

  // Gestión accesible de diálogos (inert de fondo, trampa de foco, retorno al disparador)

  function getRootViews() {
    return [$('view-landing'), $('view-auth'), $('view-onboarding'), $('view-app')].filter(Boolean);
  }

  function getFocusableElements(container) {
    return Array.from(
      container.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
    ).filter((el) => {
      const style = window.getComputedStyle(el);
      return style.display !== 'none' && style.visibility !== 'hidden';
    });
  }

  function openDialog(dialogId, initialFocusEl = null) {
    const modal = $(dialogId);
    if (!modal) return;
    state.lastFocusedTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    state.activeDialogId = dialogId;

    getRootViews().forEach((v) => {
      v.setAttribute('inert', '');
    });

    modal.classList.remove('hidden');
    const panel = modal.querySelector('.m3-dialog');
    if (panel) {
      panel.classList.remove('m3-dialog-open');
      void panel.offsetWidth;
      panel.classList.add('m3-dialog-open');
    }

    const focusTarget = initialFocusEl || getFocusableElements(modal)[0];
    if (focusTarget) {
      requestAnimationFrame(() => focusTarget.focus());
    }
  }

  function closeDialog(dialogId) {
    const modal = $(dialogId);
    if (!modal) return;
    modal.classList.add('hidden');
    const panel = modal.querySelector('.m3-dialog');
    if (panel) panel.classList.remove('m3-dialog-open');

    if (state.activeDialogId === dialogId) {
      state.activeDialogId = null;
      getRootViews().forEach((v) => {
        v.removeAttribute('inert');
      });
      const trigger = state.lastFocusedTrigger;
      state.lastFocusedTrigger = null;
      if (trigger && trigger.isConnected) {
        requestAnimationFrame(() => trigger.focus());
      }
    }
  }

  function trapFocusInActiveDialog(e) {
    if (!state.activeDialogId || e.key !== 'Tab') return;
    const modal = $(state.activeDialogId);
    if (!modal || modal.classList.contains('hidden')) return;

    const focusables = getFocusableElements(modal);
    if (!focusables.length) return;

    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    if (e.shiftKey) {
      if (document.activeElement === first || !modal.contains(document.activeElement)) {
        e.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last || !modal.contains(document.activeElement)) {
      e.preventDefault();
      first.focus();
    }
  }

  // Navegación por flechas para grupos ARIA tablist
  function wireTablistArrowKeys(container, tabSelector) {
    if (!container) return;
    container.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return;
      const tabs = Array.from(container.querySelectorAll(tabSelector));
      const idx = tabs.indexOf(document.activeElement);
      if (idx === -1 || !tabs.length) return;

      e.preventDefault();
      let nextIdx = idx;
      if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
      if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
      if (e.key === 'Home') nextIdx = 0;
      if (e.key === 'End') nextIdx = tabs.length - 1;

      tabs[nextIdx].focus();
      tabs[nextIdx].click();
    });
  }

  // Solo las lecturas de Inicio, Favoritos y el último perfil se reutilizan.
  const recent = new Map();
  let renderedSection = null;

  function invalidatePosts() {
    recent.clear();
    renderedSection = null;
  }

  function sectionRequest(key, url) {
    const cached = recent.get(key);
    if (cached?.url === url && Date.now() - cached.time < 30000) return cached;
    const entry = {url, time: Date.now()};
    entry.result = apiFetch(url).catch(error => {
      if (recent.get(key) === entry) recent.delete(key);
      throw error;
    });
    recent.set(key, entry);
    return entry;
  }

  // Cliente HTTP con JWT
  async function apiFetch(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (state.token) {
      headers['Authorization'] = `Bearer ${state.token}`;
    }
    if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    const response = await fetch(path, { ...options, headers });
    if (response.ok && options.method && options.method !== 'GET' &&
        /^\/api\/(posts|pets|adoptions)(?:\/|$)/.test(path)) {
      invalidatePosts();
      if (path.startsWith('/api/adoptions')) adoptions.invalidate();
    }
    if (response.status === 204) return null;
    if (response.ok && headers.Accept === 'image/*,video/*') return response.blob();

    let payload = null;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      payload = await response.json();
    }

    if (!response.ok) {
      if (response.status === 401 && state.token && !path.startsWith('/api/auth/login')) {
        clearSession();
        showLandingView();
      }
      const errMsg = (payload && payload.error)
        ? payload.error
        : 'No se pudo completar la solicitud. Comprueba tu conexión e inténtalo de nuevo.';
      throw new Error(errMsg);
    }
    return payload;
  }

  function saveSession(sessionResponse) {
    state.token = sessionResponse.token;
    localStorage.setItem(TOKEN_KEY, sessionResponse.token);
    state.user = sessionResponse.user;
    state.myPet = sessionResponse.pet || null;
  }

  function clearSession() {
    $('modal-confirm-delete').close();
    album.close();
    chat.stop();
    folders.reset();
    adoptions.reset();
    invalidatePosts();
    ++streamVersion;
    history.replaceState(null, '', '/');
    $('adoption-view').hidden = true;
    $('posts-stream').replaceChildren();
    $('profile-section').replaceChildren();
    $('nav-favorites-badge').textContent = '';
    $('account-dialog')?.close();
    state.token = null;
    state.user = null;
    state.myPet = null;
    state.posts = [];
    state.followingPets = [];
    state.discoverPets = [];
    state.favoriteFilterPetId = null;
    localStorage.removeItem(TOKEN_KEY);
  }

  // Conmutación de vistas principales
  function hideAllRootViews() {
    $('view-landing').classList.add('hidden');
    $('view-auth').classList.add('hidden');
    $('view-onboarding').classList.add('hidden');
    $('view-app').classList.add('hidden');
  }

  function showLandingView() {
    hideAllRootViews();
    $('view-landing').classList.remove('hidden');
    document.title = 'Mimo · Su mundo, tus recuerdos';
    window.scrollTo({ top: 0, behavior: 'auto' });
    focusViewHeading('landing-heading');
  }

  function showAuthView(mode = null) {
    if (mode === 'login' || mode === 'register') {
      state.authMode = mode;
    }
    hideAllRootViews();
    $('view-auth').classList.remove('hidden');
    updateAuthModeUI();
    window.scrollTo({ top: 0, behavior: 'auto' });
    document.title = state.authMode === 'login' ? 'Iniciar sesión | Mimo' : 'Crear cuenta | Mimo';
    requestAnimationFrame(() => {
      const emailInput = $('auth-email');
      if (emailInput) emailInput.focus({ preventScroll: true });
    });
  }

  function showOnboardingView() {
    hideAllRootViews();
    $('view-onboarding').classList.remove('hidden');
    document.title = 'Presenta a tu mascota | Mimo';
    window.scrollTo({ top: 0, behavior: 'auto' });
    focusViewHeading('onboarding-heading');
  }

  let streamVersion = 0;

  async function showMainAppView(initialTab = 'feed') {
    hideAllRootViews();
    $('view-app').classList.remove('hidden');
    if (state.myPet) chat.start();
    window.scrollTo({ top: 0, behavior: 'auto' });
    const version = ++streamVersion;
    if (state.myPet) await refreshSidebarData();
    if (version === streamVersion) await switchTab(initialTab, routePet(), false);
  }

  // =========================================================
  // LANDING PAGE INTERACTIVA (MUESTRAS REALES DE DemoDataSeeder)
  // =========================================================
  function selectLandingPet(petKey) {
    const pet = LANDING_PETS[petKey];
    if (!pet) return;

    document.querySelectorAll('[data-landing-pet]').forEach((chip) => {
      const selected = chip.getAttribute('data-landing-pet') === petKey;
      chip.classList.toggle('is-selected', selected);
      chip.setAttribute('aria-selected', String(selected));
    });

    const panel = $('landing-pet-preview');
    if (panel) {
      panel.classList.remove('landing-preview-swap');
      void panel.offsetWidth;
      panel.classList.add('landing-preview-swap');
    }

    $('landing-preview-img').src = pet.photoUrl;
    $('landing-preview-img').alt = pet.alt;
    $('landing-preview-avatar').src = pet.photoUrl;
    $('landing-preview-name').textContent = pet.name;
    $('landing-preview-handle').textContent = `@${pet.handle}`;
    $('landing-preview-meta').textContent = `${pet.animalType}, ${pet.breed}, ${pet.age}`;
    $('landing-preview-story').textContent = pet.story;
    $('landing-preview-caption').textContent = pet.caption;
    $('landing-preview-comment-author').textContent = pet.commentAuthor;
    $('landing-preview-comment-text').textContent = pet.commentText;
  }

  function setLandingFeedDemoMode(mode) {
    const onlyFavs = mode === 'favorites';
    const segAll = $('landing-seg-all');
    const segFav = $('landing-seg-fav');
    segAll.classList.toggle('is-active', !onlyFavs);
    segAll.setAttribute('aria-selected', String(!onlyFavs));
    segFav.classList.toggle('is-active', onlyFavs);
    segFav.setAttribute('aria-selected', String(onlyFavs));

    const followedInDemo = new Set(['bruno', 'mishi']);
    document.querySelectorAll('#landing-feed-demo-grid [data-demo-pet]').forEach((fig) => {
      const key = fig.getAttribute('data-demo-pet');
      const hidden = onlyFavs && !followedInDemo.has(key);
      fig.classList.toggle('hidden', hidden);
    });

    $('landing-seg-summary').textContent = onlyFavs
      ? 'Ejemplo de Mis favoritos: solo aparecen Bruno y Mishi, las cuentas que sigues.'
      : 'Mostrando las 4 cuentas de ejemplo publicadas en orden cronológico.';
  }

  // =========================================================
  // AUTENTICACIÓN (EMAIL + GOOGLE)
  // =========================================================
  function updateAuthModeUI() {
    const isLogin = state.authMode === 'login';
    const loginTab = $('tab-auth-login');
    const registerTab = $('tab-auth-register');

    loginTab.classList.toggle('is-active', isLogin);
    loginTab.setAttribute('aria-selected', String(isLogin));
    registerTab.classList.toggle('is-active', !isLogin);
    registerTab.setAttribute('aria-selected', String(!isLogin));

    $('auth-password').setAttribute('autocomplete', isLogin ? 'current-password' : 'new-password');
    $('auth-password-hint').classList.toggle('hidden', isLogin);
    $('btn-auth-submit').textContent = isLogin ? 'Iniciar sesión' : 'Crear cuenta';
    $('auth-error').classList.add('hidden');
    setFieldInvalid('auth-email', false);
    setFieldInvalid('auth-password', false);

    if (!$('view-auth').classList.contains('hidden')) {
      renderGoogleButton();
      document.title = isLogin ? 'Iniciar sesión | Mimo' : 'Crear cuenta | Mimo';
    }
  }

  let googleReady = false;
  function renderGoogleButton() {
    if (!googleReady || $('view-auth').classList.contains('hidden')) return;
    const container = $('google-real-container');
    container.classList.remove('hidden');
    container.classList.add('flex');
    container.replaceChildren();
    window.google.accounts.id.renderButton(container, {
      type: 'standard', theme: 'outline', size: 'large', shape: 'pill', locale: 'es',
      width: Math.min(380, container.clientWidth || 280),
      text: state.authMode === 'register' ? 'signup_with' : 'signin_with'
    });
    $('auth-divider').classList.remove('hidden');
  }

  async function loadAuthConfig() {
    const status = $('google-status');
    const unavailable = () => {
      status.textContent = 'No se pudo cargar Google. Puedes usar tu correo o recargar la página.';
      status.classList.remove('hidden');
    };
    try {
      const cfg = await apiFetch('/api/auth/config');
      state.authConfig = cfg;
      if (!cfg.demoAccountEnabled) {
        $('btn-hero-demo').parentElement.style.display = 'none';
        $('btn-quick-bruno').parentElement.style.display = 'none';
      }
      if (!cfg.googleClientId) return;
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client?hl=es';
      script.async = true;
      script.onerror = unavailable;
      script.onload = () => {
        if (!window.google?.accounts?.id) return unavailable();
        window.google.accounts.id.initialize({
          client_id: cfg.googleClientId,
          callback: async ({credential}) => {
            try {
              const session = await apiFetch('/api/auth/google', {
                method: 'POST', body: JSON.stringify({credential})
              });
              await handlePostLogin(session);
            } catch (err) {
              showAuthError(err.message);
            }
          }
        });
        googleReady = true;
        renderGoogleButton();
      };
      document.head.appendChild(script);
    } catch (_) {
      unavailable();
    }
  }

  function showAuthError(msg) {
    const box = $('auth-error');
    box.textContent = msg;
    box.classList.remove('hidden');
    setFieldInvalid('auth-email', true);
    setFieldInvalid('auth-password', true);
  }

  async function handlePostLogin(session) {
    saveSession(session);
    if (isAdoptionRoute()) return showMainAppView('adopt');
    if (!session.hasPetProfile) {
      showOnboardingView();
      showToast('Cuenta creada. Completa la ficha de tu mascota.');
    } else {
      await showMainAppView(routeTab());
    }
  }

  async function loginAsBrunoDemo(triggerBtn, idleLabel, labelEl = null) {
    setButtonLoading(triggerBtn, true, 'Entrando…', idleLabel, labelEl);
    try {
      const session = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: 'bruno@petgram.local', password: 'petgram123' })
      });
      await handlePostLogin(session);
    } catch (err) {
      if (!$('view-auth').classList.contains('hidden')) {
        showAuthError(err.message);
      } else {
        showToast(err.message, 'error');
      }
    } finally {
      setButtonLoading(triggerBtn, false, 'Entrando…', idleLabel, labelEl);
    }
  }

  // =========================================================
  // SIDEBAR Y NAVEGACIÓN M3
  // =========================================================
  async function refreshSidebarData() {
    try {
      const [following, discover, meSession] = await Promise.all([
        apiFetch('/api/pets/following'),
        apiFetch('/api/pets/discover'),
        apiFetch('/api/auth/me')
      ]);
      state.followingPets = following;
      state.discoverPets = discover;
      state.myPet = meSession.pet;
      const link = document.querySelector('.mimo-sidebar [data-nav="my-profile"] span');
      if (link) link.lastChild.textContent = state.myPet?.shelter ? 'Mi protectora' : 'Mi mascota';

      $('nav-favorites-badge').textContent = String(following.length);
      renderSidebarMyPet();
      renderSidebarDiscover();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function renderSidebarMyPet() {
    const pet = state.myPet;
    if (!pet) return;
    $('sidebar-my-pet').innerHTML = `
      <div class="flex items-center gap-3 px-2">
        <button type="button" data-open-pet="${pet.id}" class="shrink-0 rounded-full">
          ${renderAvatarHtml(pet.avatarUrl, pet.name, 'w-12 h-12 text-lg')}
        </button>
        <div class="min-w-0 flex-1">
          <button type="button" data-open-pet="${pet.id}" class="font-medium text-[1rem] leading-[1.35] text-on-surface hover:underline underline-offset-2 truncate block text-start">
            ${escapeHtml(pet.name)}
          </button>
          <p class="text-[0.75rem] leading-[1.33] text-on-surface-variant truncate">@${escapeHtml(pet.handle)}</p>
        </div>
      </div>
      <p class="mt-3 px-2 text-[0.75rem] leading-[1.5] text-on-surface-variant">
        ${shelters.identity(pet, pet.breed)}
      </p>
      <div class="mt-3 px-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.75rem] text-on-surface-variant tabular-nums">
        <span><strong class="font-medium text-on-surface">${pet.postsCount}</strong> ${pet.postsCount === 1 ? 'foto' : 'fotos'}</span>
        <span><strong class="font-medium text-on-surface">${pet.followersCount}</strong> ${pet.followersCount === 1 ? 'seguidor' : 'seguidores'}</span>
        <span><strong class="font-medium text-on-surface">${pet.followingCount}</strong> siguiendo</span>
      </div>
    `;
  }

  function renderSidebarDiscover() {
    const container = $('sidebar-discover-list');
    if (!state.discoverPets.length) {
      container.innerHTML = `<p class="px-2 py-2 text-[0.875rem] text-on-surface-variant">Aún no hay otras mascotas registradas.</p>`;
      return;
    }
    container.innerHTML = state.discoverPets.slice(0, 5).map((pet) => `
      <div class="min-h-[56px] px-2 py-2 flex items-center justify-between gap-2">
        <button type="button" data-open-pet="${pet.id}" class="flex items-center gap-3 min-w-0 text-start group rounded-lg">
          ${renderAvatarHtml(pet.avatarUrl, pet.name, 'w-10 h-10 text-sm')}
          <div class="min-w-0">
            <span class="text-[0.875rem] font-medium leading-[1.43] text-on-surface group-hover:underline underline-offset-2 truncate block">${escapeHtml(pet.name)}</span>
            <span class="text-[0.75rem] leading-[1.33] text-on-surface-variant truncate block">${shelters.identity(pet, pet.animalType)}</span>
          </div>
        </button>
        <button type="button" data-follow-pet="${pet.id}" class="m3-btn-text ${pet.followedByMe ? 'is-muted is-danger-hover' : ''} shrink-0 whitespace-nowrap px-3 min-h-[36px]">
          ${pet.followedByMe ? 'Siguiendo' : 'Seguir'}
        </button>
      </div>
    `).join('');
  }

  function updateNavHighlight() {
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      const target = btn.getAttribute('data-nav');
      const active = target === state.activeTab || (state.activeTab === 'pet-profile' && state.viewedPetId === state.myPet?.id && target === 'my-profile');
      btn.classList.toggle('is-active', active);
      if (active) {
        btn.setAttribute('aria-current', 'page');
      } else {
        btn.removeAttribute('aria-current');
      }
    });

    const isFav = state.activeTab === 'favorites';
    const feedTab = $('pill-tab-feed');
    const favTab = $('pill-tab-favorites');
    feedTab.classList.toggle('is-active', !isFav);
    feedTab.setAttribute('aria-selected', String(!isFav));
    favTab.classList.toggle('is-active', isFav);
    favTab.setAttribute('aria-selected', String(isFav));
  }

  function isAdoptionRoute() {
    return location.pathname === '/adoptar.html' || location.hash === '#adoptar';
  }

  function routePet() {
    const id = new URLSearchParams(location.search).get('pet');
    return /^[a-f0-9-]{36}$/i.test(id || '') ? id : null;
  }

  function routeTab() {
    if (isAdoptionRoute()) return 'adopt';
    const section = new URLSearchParams(location.search).get('section');
    if (section === 'pet-profile' && routePet()) return section;
    return ['favorites','my-profile','messages'].includes(section) ? section : 'feed';
  }

  async function switchTab(tab, optionalPetId = null, push = true) {
    const messages = tab === 'messages';
    const adopting = tab === 'adopt';
    const panel = adopting && optionalPetId === 'panel';
    if (push) {
      const url = adopting ? '/adoptar.html' + (panel ? '#panel' : '')
        : tab === 'feed' ? '/' : '/?section=' + tab + (tab === 'pet-profile' ? '&pet=' + encodeURIComponent(optionalPetId) : '');
      if (url !== location.pathname + location.search + location.hash) {
        history.pushState({petId:optionalPetId}, '', url);
      }
    }
    if (state.activeTab !== tab) window.scrollTo({top:0,behavior:'instant'});
    if (state.activeTab === 'messages' && !messages) chat.leave();
    if (state.activeTab === 'adopt') adoptions.leave();
    album.close();
    ++streamVersion;
    if (!state.myPet && !adopting) {
      showOnboardingView();
      return;
    }
    if (state.activeTab === 'my-profile' || state.activeTab === 'pet-profile') folders.leaveProfile();
    state.activeTab = tab;
    $('adoption-view').hidden = !adopting;
    $('social-page').classList.toggle('hidden', messages || adopting);
    document.querySelector('#view-app .skip-link').href = messages ? '#dm-heading' : adopting ? '#adoption-view' : '#main-content';
    document.querySelectorAll('[data-inbox]').forEach(button => {
      button.classList.toggle('is-active', messages);
      if (messages) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    if (adopting) {
      document.title = 'Encuentra a tu compañero | Mimo';
      updateNavHighlight();
      await adoptions.show(panel || location.hash === '#panel', new URLSearchParams(location.search).get('ficha'));
      return;
    }
    if (messages) {
      document.title = 'Mensajes | Mimo';
      updateNavHighlight();
      chat.show(optionalPetId);
      return;
    }
    if (tab !== 'favorites') {
      state.favoriteFilterPetId = null;
    }

    if (tab === 'my-profile') {
      state.viewedPetId = state.myPet.id;
      updateNavHighlight();
      await loadAndRenderPetProfile(state.myPet.id);
      return;
    }

    if (tab === 'pet-profile' && optionalPetId) {
      state.viewedPetId = optionalPetId;
      updateNavHighlight();
      await loadAndRenderPetProfile(optionalPetId);
      return;
    }

    // Mostrar feed ('feed' o 'favorites')
    $('profile-section').classList.add('hidden');
    $('feed-header-box').classList.remove('hidden');
    updateNavHighlight();

    if (tab === 'favorites') {
      $('feed-title').textContent = 'Mis favoritos';
      $('feed-subtitle').textContent = 'Publicaciones de las mascotas que sigues';
      document.title = 'Mis favoritos | Mimo';
      renderFavoritesStrip();
      await loadFeed('favorites', state.favoriteFilterPetId);
    } else {
      $('feed-title').textContent = 'Inicio';
      $('feed-subtitle').textContent = 'Últimas fotos publicadas por todas las mascotas';
      document.title = 'Inicio | Mimo';
      $('favorites-strip-container').classList.add('hidden');
      await loadFeed('all', null);
    }
  }

  function renderFavoritesStrip() {
    const box = $('favorites-strip-container');
    const strip = $('favorites-pets-strip');
    const clearBtn = $('btn-clear-fav-filter');

    if (!state.followingPets.length) {
      box.classList.add('hidden');
      return;
    }

    box.classList.remove('hidden');
    clearBtn.classList.toggle('hidden', !state.favoriteFilterPetId);

    strip.innerHTML = state.followingPets.map((pet) => {
      const selected = state.favoriteFilterPetId === pet.id;
      return `
        <button type="button" data-filter-fav-pet="${pet.id}" aria-pressed="${selected}" class="m3-chip ${selected ? 'is-selected' : ''}">
          ${renderAvatarHtml(pet.avatarUrl, pet.name, 'w-7 h-7 text-xs')}
          <span class="max-w-[96px] truncate">${escapeHtml(pet.name)}</span>
          ${selected ? `<span class="material-symbols-rounded ms-sm" aria-hidden="true">check</span>` : ''}
        </button>
      `;
    }).join('');
  }

  // =========================================================
  // CARGA Y RENDERIZADO DE POSTS (M3 OUTLINED PHOTO CARDS)
  // =========================================================
  async function loadFeed(feedType, petId) {
    const version = ++streamVersion;
    const stream = $('posts-stream');
    try {
      let url = `/api/posts?feed=${encodeURIComponent(feedType)}`;
      if (petId) {
        url += `&petId=${encodeURIComponent(petId)}`;
      }
      const entry = sectionRequest(feedType, url);
      if (renderedSection === entry) return;
      renderedSection = null;
      stream.innerHTML = '<div class="py-16 text-center text-on-surface-variant">Cargando fotografías…</div>';
      const posts = await entry.result;
      if (version !== streamVersion) return;
      state.posts = posts;
      renderPostsStream(feedType);
      renderedSection = entry;
    } catch (err) {
      if (version !== streamVersion) return;
      stream.innerHTML = `<div role="alert" class="m3-error-banner px-4 py-3">${escapeHtml(err.message)}</div>`;
    }
  }

  function renderPostsStream(contextType = 'all') {
    const stream = $('posts-stream');
    if (!state.posts.length) {
      if (contextType === 'favorites') {
        if (state.favoriteFilterPetId) {
          const pet = state.followingPets.find((p) => p.id === state.favoriteFilterPetId);
          const name = pet ? pet.name : 'Esta mascota';
          stream.innerHTML = `
            <div class="py-16 text-center space-y-4">
              <div class="space-y-1 max-w-sm mx-auto">
                <h2 class="font-display text-[1.375rem] leading-[1.28] font-medium text-on-surface">${escapeHtml(name)} aún no ha publicado fotos</h2>
                <p class="text-[0.875rem] leading-[1.45] text-on-surface-variant text-pretty">Cuando suba su primera fotografía aparecerá aquí.</p>
              </div>
              <button type="button" id="btn-empty-clear-fav" class="m3-btn-tonal">
                Ver todas las cuentas
              </button>
            </div>
          `;
          const btnClear = $('btn-empty-clear-fav');
          if (btnClear) {
            btnClear.addEventListener('click', async () => {
              state.favoriteFilterPetId = null;
              renderFavoritesStrip();
              await loadFeed('favorites', null);
            });
          }
        } else if (state.followingPets.length > 0) {
          stream.innerHTML = `
            <div class="py-16 text-center space-y-4">
              <div class="space-y-1 max-w-sm mx-auto">
                <h2 class="font-display text-[1.375rem] leading-[1.28] font-medium text-on-surface">Todavía no hay publicaciones en Mis favoritos</h2>
                <p class="text-[0.875rem] leading-[1.45] text-on-surface-variant text-pretty">Las cuentas que sigues aún no han compartido fotografías. Mientras tanto puedes explorar Inicio.</p>
              </div>
              <button type="button" id="btn-empty-go-feed" class="m3-btn-filled">
                Ver Inicio
              </button>
            </div>
          `;
          const btnGo = $('btn-empty-go-feed');
          if (btnGo) btnGo.addEventListener('click', () => switchTab('feed'));
        } else {
          stream.innerHTML = `
            <div class="py-16 text-center space-y-4">
              <div class="w-14 h-14 rounded-full bg-surface-container text-on-surface-variant flex items-center justify-center mx-auto">
                <span class="material-symbols-rounded ms-lg" aria-hidden="true">favorite</span>
              </div>
              <div class="space-y-1 max-w-sm mx-auto">
                <h2 class="font-display text-[1.375rem] leading-[1.28] font-medium text-on-surface">Aún no sigues ninguna cuenta</h2>
                <p class="text-[0.875rem] leading-[1.45] text-on-surface-variant text-pretty">Cuando sigas a otras mascotas desde Inicio, sus fotografías aparecerán aquí.</p>
              </div>
              <button type="button" id="btn-empty-go-feed" class="m3-btn-filled">
                Ver Inicio
              </button>
            </div>
          `;
          const btnGo = $('btn-empty-go-feed');
          if (btnGo) btnGo.addEventListener('click', () => switchTab('feed'));
        }
      } else {
        stream.innerHTML = `
          <div class="py-16 text-center space-y-2">
            <h2 class="font-display text-[1.375rem] leading-[1.28] font-medium text-on-surface">Todavía no hay fotos</h2>
            <p class="text-[0.875rem] text-on-surface-variant">Sube la primera fotografía para estrenar este álbum.</p>
          </div>
        `;
      }
      return;
    }

    if (contextType === 'profile') {
      album.render();
      return;
    }
    stream.innerHTML = state.posts.map(renderPostCardHtml).join('');
  }

  function renderPostCardHtml(post) {
    const a = post.author;
    const heartIconClass = post.likedByMe
      ? 'material-symbols-rounded ms-filled text-like'
      : 'material-symbols-rounded text-on-surface-variant hover:text-like';

    const followControl = a.mine
      ? `<button type="button" data-delete-post="${post.id}" class="m3-btn-text is-muted is-danger-hover min-h-[36px] px-3 text-[0.8125rem] shrink-0">Eliminar</button>`
      : `<button type="button" data-follow-pet="${a.petId}" class="${a.followedByMe
          ? 'm3-btn-outlined m3-btn-destructive-hover'
          : 'm3-btn-tonal'} min-h-[36px] px-4 text-[0.8125rem] shrink-0 whitespace-nowrap">
          ${a.followedByMe ? 'Siguiendo' : 'Seguir'}
        </button>`;

    const commentsHtml = (post.comments || []).map((c) => `
      <div class="flex items-baseline justify-between gap-3 text-[0.875rem] leading-[1.45]">
        <div class="min-w-0">
          <button type="button" data-open-pet="${c.author.petId}" class="font-medium text-on-surface hover:underline underline-offset-2 me-1.5">${escapeHtml(c.author.name)}</button>
          <span class="text-on-surface-variant break-words">${escapeHtml(c.content)}</span>
        </div>
        ${c.mine ? `<button type="button" data-delete-comment="${c.id}" data-comment-post="${post.id}" class="text-[0.75rem] font-medium text-on-surface-variant hover:text-error shrink-0 min-h-[28px] px-1">Eliminar</button>` : ''}
      </div>
    `).join('');

    return `
      <article data-post-card="${post.id}" class="m3-photo-card">
        <!-- Cabecera del autor -->
        <div class="px-4 py-3 flex items-center justify-between gap-3">
          <button type="button" data-open-pet="${a.petId}" class="flex items-center gap-3 min-w-0 text-start group rounded-full pe-2">
            ${renderAvatarHtml(a.avatarUrl, a.name, 'w-10 h-10 text-sm')}
            <div class="min-w-0">
              <span class="font-medium text-[0.875rem] leading-[1.4] text-on-surface group-hover:underline underline-offset-2 truncate block">${escapeHtml(a.name)}</span>
              <span class="text-[0.75rem] leading-[1.35] text-on-surface-variant truncate block">${post.shelter ? 'Protectora verificada' : shelters.identity(a,a.breed)}</span>
            </div>
          </button>
          ${followControl}
        </div>

        <!-- Fotografía protagonista completa sin recortar -->
        <div data-dblclick-like="${post.id}" class="relative bg-surface-container-low select-none cursor-pointer overflow-hidden flex items-center justify-center">
          <img src="${escapeHtml(post.imageUrl)}" alt="Foto publicada por ${escapeHtml(a.name)}" class="w-full h-auto max-h-[680px] object-contain block" loading="lazy" />
          ${shelters.tag(post)}
          <div id="heart-overlay-${post.id}" class="hidden pointer-events-none absolute inset-0 flex items-center justify-center">
            <span class="material-symbols-rounded ms-filled text-on-like-overlay heart-overlay-icon" aria-hidden="true">favorite</span>
          </div>
        </div>

        <!-- Acciones, pie de foto y comentarios -->
        <div class="post-discussion px-4 pt-2 pb-3 space-y-2">
          <div class="flex items-center justify-between gap-4">
            <div class="flex items-center gap-2 -ms-2">
              <button type="button" data-like-post="${post.id}" aria-pressed="${post.likedByMe}" aria-label="${post.likedByMe ? 'Quitar me gusta' : 'Me gusta'}" class="h-10 px-2.5 rounded-full inline-flex items-center gap-1.5 text-[0.875rem] font-medium transition-colors">
                <span id="like-icon-${post.id}" class="${heartIconClass}" aria-hidden="true">favorite</span>
                <span id="like-count-${post.id}" class="tabular-nums ${post.likedByMe ? 'text-like' : 'text-on-surface'}">${post.likesCount}</span>
              </button>

              <button type="button" data-focus-comment="${post.id}" aria-label="Comentar esta publicación" class="h-10 px-2.5 rounded-full inline-flex items-center gap-1.5 text-[0.875rem] font-medium text-on-surface-variant transition-colors">
                <span class="material-symbols-rounded ms-md" aria-hidden="true">chat_bubble</span>
                <span id="comment-count-${post.id}" class="tabular-nums text-on-surface">${post.commentsCount}</span>
              </button>
            </div>

            <time class="text-[0.75rem] text-on-surface-variant" datetime="${escapeHtml(post.createdAt || '')}">${timeAgo(post.createdAt)}</time>
          </div>

          ${post.caption ? `
            <p class="text-[0.875rem] leading-[1.45] text-on-surface max-w-[60ch] break-words text-pretty">
              <button type="button" data-open-pet="${a.petId}" class="font-medium text-on-surface hover:underline underline-offset-2 me-1.5">${escapeHtml(a.name)}</button>${escapeHtml(post.caption)}
            </p>
          ` : ''}

          ${(post.comments && post.comments.length) ? `
            <div id="comments-list-${post.id}" class="space-y-1.5 pt-1">
              ${commentsHtml}
            </div>
          ` : `<div id="comments-list-${post.id}" class="hidden"></div>`}
        </div>

        <!-- Nuevo comentario en línea -->
        <form data-comment-form="${post.id}" class="px-4 py-3 border-t border-outline-variant/60 flex items-center gap-2">
          <input id="comment-input-${post.id}" name="comment" type="text" maxlength="600" aria-label="Escribe un comentario" placeholder="Añade un comentario como ${escapeHtml(state.myPet?.name || 'tu mascota')}…" class="m3-comment-input flex-1 min-w-0 px-4 py-2" />
          <button type="submit" class="m3-btn-text min-h-[40px] px-3 shrink-0">
            Publicar
          </button>
        </form>
      </article>
    `;
  }

  // =========================================================
  // VISTA DE PERFIL DE MASCOTA (PROPIA O AJENA)
  // =========================================================
  async function loadAndRenderPetProfile(petId) {
    const version = ++streamVersion;
    $('feed-header-box').classList.add('hidden');
    $('favorites-strip-container').classList.add('hidden');
    const profileSection = $('profile-section');
    profileSection.classList.remove('hidden');
    const entry = sectionRequest('profile', `/api/pets/${petId}`);
    if (renderedSection === entry) {
      document.title = entry.title;
      return;
    }
    renderedSection = null;
    if (!$('profile-post').open) $('posts-stream').replaceChildren();
    profileSection.innerHTML = `<div class="py-12 text-center text-[0.875rem] text-on-surface-variant">Cargando perfil…</div>`;

    try {
      const detail = await entry.result;
      if (version !== streamVersion) return;
      const p = detail.pet;
      state.posts = detail.posts;
      document.title = `${p.name} | Mimo`;

      const actionBtn = p.mine
        ? `<div class="flex flex-wrap items-center gap-2">
             ${p.shelter ? '<a href="/adoptar.html#panel" class="m3-btn-tonal">Gestionar adopciones</a>' : ''}
             <button type="button" id="btn-open-edit-pet" class="m3-btn-outlined whitespace-nowrap">
               <span class="material-symbols-rounded ms-sm" aria-hidden="true">edit</span>
               <span>Editar perfil</span>
             </button>
             <button type="button" class="install-mimo install-mobile" data-install><span class="material-symbols-rounded" aria-hidden="true">install_mobile</span>Instalar Mimo</button>
           </div>`
        : `<button type="button" data-follow-pet="${p.id}" class="${p.followedByMe
            ? 'm3-btn-outlined m3-btn-destructive-hover'
            : 'm3-btn-filled'} whitespace-nowrap">
            ${p.followedByMe ? 'Siguiendo' : 'Seguir'}
          </button>`;

      profileSection.innerHTML = `
        <div class="pt-2 pb-6 border-b border-outline-variant">
          <div class="flex flex-col sm:flex-row sm:items-start gap-6">
            <div class="shrink-0">
              ${renderAvatarHtml(p.avatarUrl, p.name, 'w-24 h-24 sm:w-28 sm:h-28 text-4xl')}
            </div>

            <div class="flex-1 min-w-0 space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="min-w-0">
                  <h1 id="profile-heading" tabindex="-1" class="font-display text-[2rem] leading-[1.2] font-medium text-on-surface break-words">${escapeHtml(p.name)}</h1>
                  <p class="text-[0.875rem] text-on-surface-variant truncate">@${escapeHtml(p.handle)}</p>
                </div>
                <div class="flex flex-wrap gap-2">${actionBtn}
                  ${p.mine ? '' : `<button class="m3-btn-outlined" type="button" data-message="${p.id}"><span class="material-symbols-rounded ms-sm" aria-hidden="true">chat_bubble</span>Mensaje</button>`}
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-x-5 gap-y-1 text-[0.875rem] text-on-surface-variant tabular-nums">
                <span><strong class="font-medium text-on-surface">${p.postsCount}</strong> ${p.postsCount === 1 ? 'publicación' : 'publicaciones'}</span>
                <span><strong class="font-medium text-on-surface">${p.followersCount}</strong> ${p.followersCount === 1 ? 'seguidor' : 'seguidores'}</span>
                <span><strong class="font-medium text-on-surface">${p.followingCount}</strong> siguiendo</span>
              </div>

              <p class="text-[0.875rem] font-medium text-on-surface">
                ${shelters.identity(p, p.animalType + ', ' + p.breed)}
              </p>

              ${p.story
                ? `<p class="text-[0.875rem] leading-[1.55] text-on-surface-variant max-w-[56ch] break-words text-pretty">${escapeHtml(p.story)}</p>`
                : (p.mine ? `<p class="text-[0.8125rem] text-on-surface-variant">Puedes añadir una presentación desde Editar perfil.</p>` : '')}
            </div>
          </div>
        </div>
        <div class="pt-6 pb-3">
          <h2 class="text-[0.875rem] font-medium text-on-surface-variant">Publicaciones</h2>
        </div>
      `;

      const editBtn = $('btn-open-edit-pet');
      if (editBtn) {
        editBtn.addEventListener('click', openEditPetModal);
      }


      folders.mount(profileSection, detail);
      renderPostsStream('profile');
      entry.title = document.title;
      renderedSection = entry;
    } catch (err) {
      if (version !== streamVersion) return;
      profileSection.innerHTML = `<div role="alert" class="m3-error-banner px-4 py-3">${escapeHtml(err.message)}</div>`;
    }
  }

  // =========================================================
  // ACCIONES INTERACTIVAS: LIKE, COMENTAR, SEGUIR, ELIMINAR
  // =========================================================
  async function handleToggleLike(postId, forceLikeOnly = false) {
    const post = state.posts.find((p) => p.id === postId);
    if (!post) return;
    if (forceLikeOnly && post.likedByMe) {
      triggerHeartOverlay(postId);
      return;
    }

    try {
      const res = await apiFetch(`/api/posts/${postId}/like-toggle`, { method: 'POST' });
      post.likedByMe = res.likedByMe;
      post.likesCount = res.likesCount;
      album.updateStats(post);

      const countEl = $(`like-count-${postId}`);
      const iconEl = $(`like-icon-${postId}`);
      const btnEl = iconEl ? iconEl.closest('[data-like-post]') : null;
      if (countEl) {
        countEl.textContent = String(res.likesCount);
        countEl.className = `tabular-nums ${res.likedByMe ? 'text-like' : 'text-on-surface'}`;
      }
      if (iconEl) {
        iconEl.className = res.likedByMe
          ? 'material-symbols-rounded ms-filled text-like like-pulse'
          : 'material-symbols-rounded text-on-surface-variant hover:text-like';
      }
      if (btnEl) {
        btnEl.setAttribute('aria-pressed', String(res.likedByMe));
        btnEl.setAttribute('aria-label', res.likedByMe ? 'Quitar me gusta' : 'Me gusta');
      }
      if (forceLikeOnly && res.likedByMe) {
        triggerHeartOverlay(postId);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function triggerHeartOverlay(postId) {
    const overlay = $(`heart-overlay-${postId}`);
    if (!overlay) return;
    overlay.classList.remove('hidden', 'heart-burst');
    void overlay.offsetWidth;
    overlay.classList.add('heart-burst');
    setTimeout(() => overlay.classList.add('hidden'), 660);
  }

  async function handleAddComment(postId, inputEl) {
    const content = inputEl.value.trim();
    if (!content) return;
    inputEl.disabled = true;
    try {
      const created = await apiFetch(`/api/posts/${postId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ content })
      });
      inputEl.value = '';
      const post = state.posts.find((p) => p.id === postId);
      if (post) {
        post.comments.push(created);
        post.commentsCount = post.comments.length;
      }
      renderPostsStream(state.activeTab === 'favorites' ? 'favorites' : (state.activeTab === 'feed' ? 'all' : 'profile'));
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      inputEl.disabled = false;
    }
  }

  function openConfirmDeleteModal(target) {
    state.pendingDelete = target;
    const isPost = target.type === 'post';
    $('modal-confirm-delete-title').textContent = isPost ? 'Eliminar publicación' : 'Eliminar comentario';
    const linked = isPost && state.posts.some(p => p.id === target.postId && p.adoption);
    $('modal-confirm-delete-desc').textContent = linked
      ? 'Se eliminarán la publicación y sus comentarios. La ficha y las solicitudes seguirán en Adoptar hasta que retires la ficha.'
      : isPost
      ? 'Esta publicación y sus comentarios se eliminarán de forma permanente.'
      : 'Este comentario se eliminará de forma permanente.';
    $('btn-confirm-delete').textContent = isPost ? 'Eliminar publicación' : 'Eliminar comentario';
    $('confirm-delete-error').classList.add('hidden');
    $('modal-confirm-delete').showModal();
    $('btn-cancel-delete').focus();
  }

  function closeConfirmDeleteModal() {
    state.pendingDelete = null;
    $('modal-confirm-delete').close();
  }

  async function executePendingDelete() {
    const target = state.pendingDelete;
    if (!target) return;

    const btn = $('btn-confirm-delete');
    const isPost = target.type === 'post';
    const idleLabel = isPost ? 'Eliminar publicación' : 'Eliminar comentario';
    const errBox = $('confirm-delete-error');
    errBox.classList.add('hidden');
    setButtonLoading(btn, true, 'Eliminando…', idleLabel);

    try {
      if (isPost) {
        await apiFetch(`/api/posts/${target.postId}`, { method: 'DELETE' });
        album.close();
        state.posts = state.posts.filter((p) => p.id !== target.postId);
        renderPostsStream(state.activeTab === 'favorites' ? 'favorites' : (state.activeTab === 'feed' ? 'all' : 'profile'));
        await refreshSidebarData();
        if (state.activeTab === 'my-profile' || (state.activeTab === 'pet-profile' && state.viewedPetId === state.myPet?.id)) {
          await loadAndRenderPetProfile(state.myPet.id);
        }
        closeConfirmDeleteModal();
        showToast('Publicación eliminada.');
      } else {
        await apiFetch(`/api/posts/${target.postId}/comments/${target.commentId}`, { method: 'DELETE' });
        const post = state.posts.find((p) => p.id === target.postId);
        if (post) {
          post.comments = post.comments.filter((c) => c.id !== target.commentId);
          post.commentsCount = post.comments.length;
        }
        renderPostsStream(state.activeTab === 'favorites' ? 'favorites' : (state.activeTab === 'feed' ? 'all' : 'profile'));
        closeConfirmDeleteModal();
        showToast('Comentario eliminado.');
      }
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.remove('hidden');
    } finally {
      setButtonLoading(btn, false, 'Eliminando…', idleLabel);
    }
  }

  async function handleToggleFollow(petId) {
    try {
      const updatedPet = await apiFetch(`/api/pets/${petId}/follow-toggle`, { method: 'POST' });
      showToast(
        updatedPet.followedByMe
          ? `Sigues a ${updatedPet.name}. Sus fotos aparecerán en Mis favoritos.`
          : `Dejaste de seguir a ${updatedPet.name}.`
      );

      await refreshSidebarData();

      if (state.activeTab === 'favorites') {
        if (state.favoriteFilterPetId === petId && !updatedPet.followedByMe) {
          state.favoriteFilterPetId = null;
        }
        renderFavoritesStrip();
        await loadFeed('favorites', state.favoriteFilterPetId);
      } else if (state.activeTab === 'pet-profile' && state.viewedPetId === petId) {
        await loadAndRenderPetProfile(petId);
      } else {
        state.posts.forEach((p) => {
          if (p.author.petId === petId) {
            p.author.followedByMe = updatedPet.followedByMe;
          }
        });
        renderPostsStream('all');
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  // =========================================================
  // DIÁLOGOS M3: NUEVA PUBLICACIÓN Y EDITAR MASCOTA
  // =========================================================
  async function resizeImageKeepingFullFrame(file, maxDimension = 1600) {
    if (!file || !file.type.startsWith('image/') || file.type === 'image/gif') {
      return file;
    }
    return new Promise((resolve) => {
      const img = new Image();
      const objectUrl = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        const origW = img.naturalWidth || img.width;
        const origH = img.naturalHeight || img.height;
        if (!origW || !origH || (origW <= maxDimension && origH <= maxDimension)) {
          resolve(file);
          return;
        }
        const scale = Math.min(maxDimension / origW, maxDimension / origH);
        const targetW = Math.round(origW * scale);
        const targetH = Math.round(origH * scale);

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const outputType = file.type === 'image/png' ? 'image/png' : (file.type === 'image/webp' ? 'image/webp' : 'image/jpeg');
        canvas.toBlob((blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          const resizedFile = new File([blob], file.name, {
            type: outputType,
            lastModified: Date.now()
          });
          resolve(resizedFile);
        }, outputType, 0.9);
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      };
      img.src = objectUrl;
    });
  }

  function openNewPostModal() {
    if (!state.myPet) return switchTab('my-profile');
    $('form-new-post').reset();
    shelters.prepare(state.myPet);
    folders.prepareUpload();
    $('post-image-preview').classList.add('hidden');
    $('post-image-placeholder').classList.remove('hidden');
    $('new-post-error').classList.add('hidden');
    openDialog('modal-new-post', $('post-image-input'));
  }

  function closeNewPostModal() {
    closeDialog('modal-new-post');
  }

  function openEditPetModal() {
    const p = state.myPet;
    if (!p) return;
    $('edit-pet-name').value = p.name;
    const organization = p.shelter || p.animalType === 'Protectora';
    for (const id of ['edit-pet-type','edit-pet-breed','edit-pet-age','edit-pet-name']) {
      $(id).parentElement.hidden = organization;
      $(id).disabled = organization;
    }
    $('edit-pet-type').value = p.animalType;
    $('edit-pet-breed').value = p.breed;
    $('edit-pet-age').value = p.age;
    $('edit-pet-story').value = p.story || '';
    $('edit-pet-avatar').value = '';
    $('edit-pet-error').classList.add('hidden');
    $('edit-pet-avatar-preview').innerHTML = renderAvatarHtml(p.avatarUrl, p.name, 'w-16 h-16 text-xl');
    openDialog('modal-edit-pet', $(organization ? 'edit-pet-story' : 'edit-pet-name'));
  }

  function closeEditPetModal() {
    closeDialog('modal-edit-pet');
  }

  // =========================================================
  // REGISTRO DE EVENTOS
  // =========================================================
  function bindEvents() {
    // Landing page -> Login / Registro / Demo
    $('btn-landing-login').addEventListener('click', () => showAuthView('login'));
    $('btn-landing-register').addEventListener('click', () => showAuthView('register'));
    $('btn-hero-login').addEventListener('click', () => showAuthView('login'));
    $('btn-hero-register').addEventListener('click', () => showAuthView('register'));
    $('btn-preview-register').addEventListener('click', () => showAuthView('register'));
    $('btn-footer-login').addEventListener('click', () => showAuthView('login'));
    $('btn-footer-register').addEventListener('click', () => showAuthView('register'));
    $('btn-footer-text-login').addEventListener('click', () => showAuthView('login'));
    $('btn-footer-text-register').addEventListener('click', () => showAuthView('register'));
    $('btn-hero-demo').addEventListener('click', () => {
      loginAsBrunoDemo($('btn-hero-demo'), 'Explorar ahora con la cuenta de prueba de Bruno', $('btn-hero-demo-label'));
    });
    $('btn-back-to-landing').addEventListener('click', () => {
      if (isAdoptionRoute()) {
        history.replaceState(null, '', '/');
      }
      showLandingView();
    });

    // Selector interactivo de mascotas en Landing
    document.querySelectorAll('[data-landing-pet]').forEach((chip) => {
      chip.addEventListener('click', () => selectLandingPet(chip.getAttribute('data-landing-pet')));
    });

    // Demo interactivo de Todos / Mis favoritos en Landing
    $('landing-seg-all').addEventListener('click', () => setLandingFeedDemoMode('all'));
    $('landing-seg-fav').addEventListener('click', () => setLandingFeedDemoMode('favorites'));

    // Teclas de flecha en grupos tablist
    wireTablistArrowKeys($('tab-auth-login').parentElement, '[role="tab"]');
    wireTablistArrowKeys($('pill-tab-feed').parentElement, '[role="tab"]');
    wireTablistArrowKeys($('landing-seg-all').parentElement, '[role="tab"]');
    const landingChipList = document.querySelector('[data-landing-pet]')?.parentElement;
    wireTablistArrowKeys(landingChipList, '[data-landing-pet]');

    // Tabs Login / Registro
    $('tab-auth-login').addEventListener('click', () => {
      state.authMode = 'login';
      updateAuthModeUI();
    });
    $('tab-auth-register').addEventListener('click', () => {
      state.authMode = 'register';
      updateAuthModeUI();
    });

    // Limpiar indicador aria-invalid al corregir campos
    ['auth-email', 'auth-password'].forEach((id) => {
      $(id).addEventListener('input', () => setFieldInvalid(id, false));
    });

    // Submit Login / Registro por Email
    $('form-auth').addEventListener('submit', async (e) => {
      e.preventDefault();
      $('auth-error').classList.add('hidden');
      setFieldInvalid('auth-email', false);
      setFieldInvalid('auth-password', false);

      const email = $('auth-email').value.trim();
      const password = $('auth-password').value;
      const isLogin = state.authMode === 'login';
      const endpoint = isLogin ? '/api/auth/login' : '/api/auth/register';
      const btn = $('btn-auth-submit');
      const idleLabel = isLogin ? 'Iniciar sesión' : 'Crear cuenta';
      const loadingLabel = isLogin ? 'Entrando…' : 'Creando cuenta…';

      setButtonLoading(btn, true, loadingLabel, idleLabel);
      try {
        const session = await apiFetch(endpoint, {
          method: 'POST',
          body: JSON.stringify({ email, password })
        });
        await handlePostLogin(session);
      } catch (err) {
        showAuthError(err.message);
      } finally {
        setButtonLoading(btn, false, loadingLabel, idleLabel);
      }
    });

    // Acceso rápido con cuenta semilla Bruno
    $('btn-quick-bruno').addEventListener('click', () => {
      loginAsBrunoDemo($('btn-quick-bruno'), 'Entrar como Bruno');
    });

    // Onboarding: previsualización de foto
    $('onboarding-avatar').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      $('onboarding-avatar-preview').innerHTML = `<img src="${url}" alt="Avatar" class="w-full h-full object-cover" />`;
    });



    // Onboarding: guardar mascota
    $('form-onboarding').addEventListener('submit', async (e) => {
      e.preventDefault();
      $('onboarding-error').classList.add('hidden');
      const ageNum = $('onboarding-age-num').value.trim();
      const ageUnit = $('onboarding-age-unit').value;
      const ageText = `${ageNum} ${ageNum === '1' && ageUnit === 'años' ? 'año' : (ageNum === '1' && ageUnit === 'meses' ? 'mes' : ageUnit)}`;

      const fd = new FormData();
      fd.append('name', $('onboarding-name').value.trim());
      fd.append('animalType', $('onboarding-type').value);
      fd.append('breed', $('onboarding-breed').value.trim());
      fd.append('age', ageText);
      fd.append('story', $('onboarding-story').value.trim());
      const avatarFile = $('onboarding-avatar').files[0];
      if (avatarFile) {
        fd.append('avatar', avatarFile);
      }

      const btn = $('btn-onboarding-submit');
      setButtonLoading(btn, true, 'Guardando…', 'Guardar y entrar');
      try {
        const pet = await apiFetch('/api/pets/onboarding', {
          method: 'POST',
          body: fd
        });
        state.myPet = pet;
        showToast(`Perfil de ${pet.name} guardado.`);
        await showMainAppView('feed');
      } catch (err) {
        const box = $('onboarding-error');
        box.textContent = err.message;
        box.classList.remove('hidden');
      } finally {
        setButtonLoading(btn, false, 'Guardando…', 'Guardar y entrar');
      }
    });

    $('view-app').addEventListener('click', event => {
      const target = event.target.closest('[data-inbox], [data-message]');
      if (target) switchTab('messages', target.dataset.message || null);
    });

    // Los enlaces compartidos siguen funcionando como URL normales en una pestaña nueva.
    document.addEventListener('click', event => {
      const link = event.target.closest('a[href^="/adoptar.html"]');
      if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      $('feed-adoption').close();
      if (!state.token) {
        history.pushState(null, '', link.href);
        showAuthView('login');
      } else if ($('view-app').classList.contains('hidden')) {
        history.pushState(null, '', link.href);
        showMainAppView('adopt');
      } else switchTab('adopt', link.hash === '#panel' ? 'panel' : null);
    });
    window.addEventListener('popstate', event => {
      if (!state.token) return isAdoptionRoute() ? showAuthView('login') : showLandingView();
      if (!state.myPet && isAdoptionRoute()) return showMainAppView('adopt');
      const route = event.state;
      if (state.activeDialogId) closeDialog(state.activeDialogId);
      document.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
      switchTab(routeTab(), route?.petId || routePet(), false);
    });

    // Navegación lateral e inferior
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-nav');
        switchTab(target);
      });
    });

    $('btn-brand-home').addEventListener('click', () => switchTab('feed'));
    $('pill-tab-feed').addEventListener('click', () => switchTab('feed'));
    $('pill-tab-favorites').addEventListener('click', () => switchTab('favorites'));

    $('btn-clear-fav-filter').addEventListener('click', async () => {
      state.favoriteFilterPetId = null;
      renderFavoritesStrip();
      await loadFeed('favorites', null);
    });

    setupAccountMenu(apiFetch, () => {
      clearSession();
      showLandingView();
    });

    // Diálogo nueva publicación
    $('btn-desktop-new-post').addEventListener('click', openNewPostModal);
    $('btn-mobile-new-post').addEventListener('click', openNewPostModal);
    $('btn-close-new-post').addEventListener('click', closeNewPostModal);
    $('btn-cancel-new-post').addEventListener('click', closeNewPostModal);
    $('modal-new-post').addEventListener('click', (e) => {
      if (e.target === $('modal-new-post')) closeNewPostModal();
    });

    $('post-image-input').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const preview = $('post-image-preview');
      preview.src = URL.createObjectURL(file);
      preview.classList.remove('hidden');
      $('post-image-placeholder').classList.add('hidden');
    });

    $('form-new-post').addEventListener('submit', async (e) => {
      e.preventDefault();
      $('new-post-error').classList.add('hidden');
      const rawFile = $('post-image-input').files[0];
      if (!rawFile) {
        $('new-post-error').textContent = 'Selecciona una imagen para publicar.';
        $('new-post-error').classList.remove('hidden');
        return;
      }

      const btn = $('btn-submit-new-post');
      setButtonLoading(btn, true, 'Publicando…', 'Publicar');
      try {
        const resizedFile = await resizeImageKeepingFullFrame(rawFile, 1600);
        const fd = new FormData();
        fd.append('image', resizedFile);
        if (folders.uploadId()) fd.append('folderId', folders.uploadId());
        fd.append('caption', $('post-caption-input').value.trim());

        if ($('offer-adoption').checked && state.myPet.shelter) {
          await shelters.publish(e.target, resizedFile, null, folders.uploadId());
        } else {
          await apiFetch('/api/posts', { method: 'POST', body: fd });
        }
        closeNewPostModal();
        showToast('Publicada en Inicio.');
        await refreshSidebarData();
        await switchTab('feed');
      } catch (err) {
        $('new-post-error').textContent = err.message;
        $('new-post-error').classList.remove('hidden');
      } finally {
        setButtonLoading(btn, false, 'Publicando…', 'Publicar');
      }
    });

    // Diálogo editar mascota
    $('btn-close-edit-pet').addEventListener('click', closeEditPetModal);
    $('btn-cancel-edit-pet').addEventListener('click', closeEditPetModal);
    $('modal-edit-pet').addEventListener('click', (e) => {
      if (e.target === $('modal-edit-pet')) closeEditPetModal();
    });

    // Diálogo confirmar eliminación
    $('btn-cancel-delete').addEventListener('click', closeConfirmDeleteModal);
    $('btn-confirm-delete').addEventListener('click', executePendingDelete);
    $('modal-confirm-delete').addEventListener('cancel', () => { state.pendingDelete = null; });
    $('modal-confirm-delete').addEventListener('click', (e) => {
      if (e.target === $('modal-confirm-delete')) closeConfirmDeleteModal();
    });

    // Escape y Tab trap en diálogos activos
    document.addEventListener('keydown', (e) => {
      if ($('folder-dialog').open) return;
      trapFocusInActiveDialog(e);
      if (e.key === 'Escape') {
        if (!$('modal-new-post').classList.contains('hidden')) {
          closeNewPostModal();
        } else if (!$('modal-edit-pet').classList.contains('hidden')) {
          closeEditPetModal();
        }
      }
    });

    $('edit-pet-avatar').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      $('edit-pet-avatar-preview').innerHTML = `<img src="${url}" alt="Nuevo avatar" class="w-16 h-16 rounded-full object-cover" />`;
    });

    $('form-edit-pet').addEventListener('submit', async (e) => {
      e.preventDefault();
      $('edit-pet-error').classList.add('hidden');
      const fd = new FormData();
      fd.append('name', $('edit-pet-name').value.trim());
      fd.append('animalType', $('edit-pet-type').disabled ? state.myPet.animalType : $('edit-pet-type').value);
      fd.append('breed', $('edit-pet-breed').value.trim());
      fd.append('age', $('edit-pet-age').value.trim());
      fd.append('story', $('edit-pet-story').value.trim());
      const file = $('edit-pet-avatar').files[0];
      if (file) fd.append('avatar', file);

      const btn = $('btn-submit-edit-pet');
      setButtonLoading(btn, true, 'Guardando…', 'Guardar cambios');
      try {
        const updated = await apiFetch('/api/pets/me', { method: 'PUT', body: fd });
        state.myPet = updated;
        closeEditPetModal();
        showToast('Cambios guardados.');
        await refreshSidebarData();
        await loadAndRenderPetProfile(updated.id);
      } catch (err) {
        const errBox = $('edit-pet-error');
        errBox.textContent = err.message;
        errBox.classList.remove('hidden');
      } finally {
        setButtonLoading(btn, false, 'Guardando…', 'Guardar cambios');
      }
    });

    // Delegación global de eventos
    document.body.addEventListener('click', (e) => {
      const likeBtn = e.target.closest('[data-like-post]');
      if (likeBtn) {
        handleToggleLike(likeBtn.getAttribute('data-like-post'));
        return;
      }

      const focusCommentBtn = e.target.closest('[data-focus-comment]');
      if (focusCommentBtn) {
        const postId = focusCommentBtn.getAttribute('data-focus-comment');
        const input = $(`comment-input-${postId}`);
        if (input) input.focus();
        return;
      }

      const followBtn = e.target.closest('[data-follow-pet]');
      if (followBtn) {
        handleToggleFollow(followBtn.getAttribute('data-follow-pet'));
        return;
      }

      const openPetBtn = e.target.closest('[data-open-pet]');
      if (openPetBtn) {
        const petId = openPetBtn.getAttribute('data-open-pet');
        if (state.myPet && petId === state.myPet.id) {
          switchTab('my-profile');
        } else {
          switchTab('pet-profile', petId);
        }
        return;
      }

      const filterFavBtn = e.target.closest('[data-filter-fav-pet]');
      if (filterFavBtn) {
        const petId = filterFavBtn.getAttribute('data-filter-fav-pet');
        state.favoriteFilterPetId = state.favoriteFilterPetId === petId ? null : petId;
        renderFavoritesStrip();
        loadFeed('favorites', state.favoriteFilterPetId);
        return;
      }

      const deletePostBtn = e.target.closest('[data-delete-post]');
      if (deletePostBtn) {
        openConfirmDeleteModal({
          type: 'post',
          postId: deletePostBtn.getAttribute('data-delete-post')
        });
        return;
      }

      const deleteCommentBtn = e.target.closest('[data-delete-comment]');
      if (deleteCommentBtn) {
        openConfirmDeleteModal({
          type: 'comment',
          postId: deleteCommentBtn.getAttribute('data-comment-post'),
          commentId: deleteCommentBtn.getAttribute('data-delete-comment')
        });
      }
    });

    document.body.addEventListener('dblclick', (e) => {
      if (e.target.closest('[data-listing],[data-offer]')) return;
      const imgBox = e.target.closest('[data-dblclick-like]');
      if (imgBox) {
        handleToggleLike(imgBox.getAttribute('data-dblclick-like'), true);
      }
    });

    document.body.addEventListener('submit', (e) => {
      const commentForm = e.target.closest('[data-comment-form]');
      if (commentForm) {
        e.preventDefault();
        const postId = commentForm.getAttribute('data-comment-form');
        const input = $(`comment-input-${postId}`);
        if (input) handleAddComment(postId, input);
      }
    });
  }

  // =========================================================
  // ARRANQUE INICIAL
  // =========================================================
  async function bootstrap() {
    bindEvents();
    await loadAuthConfig();

    if (!state.token) {
      if (isAdoptionRoute()) showAuthView("login");
      else showLandingView();
      return;
    }

    try {
      const session = await apiFetch('/api/auth/me');
      state.user = session.user;
      state.myPet = session.pet;
      if (!session.hasPetProfile && !isAdoptionRoute()) {
        showOnboardingView();
      } else {
        const section = new URLSearchParams(location.search).get('section');
        await showMainAppView(routeTab());
        if (section === 'publish') openNewPostModal();
      }
    } catch (_) {
      // apiFetch elimina la sesión solo al recibir un 401.
      showLandingView();
      if (state.token) showToast('No se pudo recuperar tu sesión. Comprueba la conexión y recarga la página.', 'error');
    }
  }

  const shelters = createShelterFeed(apiFetch, escapeHtml, state, showToast, () => {
    clearSession();
    $('auth-email').value = $('auth-password').value = '';
    showAuthView('register');
  });
  const adoptions = createAdoptions(apiFetch);
  const folders = createPhotoFolders(state, apiFetch, escapeHtml, () => renderPostsStream('profile'));
  const album = createProfileAlbum(folders, renderPostCardHtml, escapeHtml);
  const chat = createDirectChat(apiFetch, renderAvatarHtml, escapeHtml);
  document.addEventListener('DOMContentLoaded', bootstrap);
})();
