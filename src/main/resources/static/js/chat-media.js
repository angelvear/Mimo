function createChatMedia(el, request, changed) {
  const picker = el('file'), preview = el('preview'), attach = el('attach');
  const remove = preview.querySelector('button'), viewer = el('viewer');
  const status = el('upload'), urls = new Set();
  let file = null, previewUrl, controller = new AbortController();

  function clear() {
    file = null;
    picker.value = '';
    preview.hidden = true;
    preview.firstElementChild.replaceChildren();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = null;
    status.textContent = '';
    changed();
  }

  function busy(value) {
    attach.disabled = remove.disabled = value;
    if (value) status.textContent = 'Enviando archivo…';
  }

  function player(url, video) {
    const node = document.createElement(video ? 'video' : 'img');
    if (video) {
      node.playsInline = node.controls = true;
      node.setAttribute('aria-label','Vídeo del chat');
    } else {
      node.alt = 'Foto del chat';
    }
    node.src = url;
    return node;
  }

  attach.onclick = () => picker.click();
  remove.onclick = () => { clear(); attach.focus(); };
  picker.onchange = () => {
    const selected = picker.files[0];
    if (!selected) return;
    clear();
    const video = selected.type.startsWith('video/');
    if (!picker.accept.split(',').includes(selected.type) || !selected.size) {
      status.textContent = 'Elige una foto JPG, PNG o WebP o un vídeo MP4 o WebM.';
      return;
    }
    if (selected.size > (video ? 50 : 10) * 1024 * 1024) {
      status.textContent = video ? 'El vídeo supera los 50 MB.' : 'La foto supera los 10 MB.';
      return;
    }
    file = selected;
    previewUrl = URL.createObjectURL(file);
    preview.firstElementChild.append(player(previewUrl,video));
    preview.hidden = false;
    changed();
  };

  viewer.querySelector('button').onclick = () => viewer.close();
  viewer.onclose = () => viewer.querySelector('img').removeAttribute('src');

  async function load(button) {
    const {signal} = controller;
    const video = button.dataset.kind === 'video';
    button.disabled = true;
    button.textContent = 'Cargando…';
    try {
      const blob = await request('/media/' + button.dataset.media, {
        signal, headers:{Accept:'image/*,video/*'}, cache:'no-store'
      });
      if (signal.aborted) return;
      const url = URL.createObjectURL(blob);
      urls.add(url);
      const node = player(url,video);
      node.onerror = () => {
        button.replaceChildren('No se puede mostrar este archivo.');
        button.disabled = true;
      };
      if (video) {
        const container = document.createElement('div');
        container.className = 'dm-media';
        container.append(node);
        button.replaceWith(container);
        node.onerror = () => container.replaceChildren('Este navegador no puede reproducir el vídeo.');
        node.play().catch(() => {});
      } else {
        button.replaceChildren(node);
        button.disabled = false;
        button.setAttribute('aria-label','Ampliar foto');
        button.onclick = () => {
          viewer.querySelector('img').src = url;
          viewer.showModal();
        };
      }
    } catch (e) {
      if (signal.aborted) return;
      button.disabled = false;
      button.textContent = 'Reintentar descarga';
    }
  }

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting || !entry.target.isConnected) continue;
      observer.unobserve(entry.target);
      if (!entry.target.disabled && !entry.target.firstElementChild) load(entry.target);
    }
  }, {root:el('history'), rootMargin:'120px'});

  function render(item, message) {
    const video = message.media_type.startsWith('video/');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'dm-media';
    button.dataset.kind = video ? 'video' : 'image';
    button.dataset.media = message.id;
    button.textContent = video ? '▶  Reproducir vídeo' : 'Ver foto';
    button.onclick = () => load(button);
    item.prepend(button);
    if (!video) observer.observe(button);
  }

  function reset() {
    observer.disconnect();
    controller.abort();
    controller = new AbortController();
    viewer.close();
    for (const url of urls) URL.revokeObjectURL(url);
    urls.clear();
    busy(false);
    clear();
  }
  return {get file() { return file; }, clear, busy, render, reset};
}
