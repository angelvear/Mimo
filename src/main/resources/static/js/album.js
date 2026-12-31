function createProfileAlbum(folders, renderCard, escape) {
  const stream = document.getElementById('posts-stream');
  const dialog = document.getElementById('profile-post');
  const content = document.getElementById('album-content');
  const prev = document.getElementById('album-prev');
  const next = document.getElementById('album-next');
  const closeButton = document.getElementById('album-close');
  const drafts = new Map();
  let selected = null;

  function label(post) {
    return [(post.caption || 'Foto de ' + post.author.name).slice(0,100),
      post.likesCount + ' me gusta', post.commentsCount + ' comentarios'].join(' · ');
  }

  function updateStats(post) {
    const tile = stream.querySelector('[data-thumbnail="' + post.id + '"]');
    if (!tile) return;
    tile.setAttribute('aria-label', label(post));
    tile.querySelector('.album-likes').textContent = post.likesCount;
    tile.querySelector('.album-comments').textContent = post.commentsCount;
    tile.classList.toggle('liked',post.likedByMe);
  }

  let posts = [];
  function render() {
    posts = folders.visible();
    if (!posts.length) {
      stream.innerHTML = folders.overview() ? '' : '<p class="text-sm text-center py-8">No hay fotos aquí. Vuelve al perfil y pulsa «Mover fotos» para organizar las fotos.</p>';
      return;
    }
    // Mantener los botones originales para devolver el foco al cerrar la publicación.
    const tiles = stream.querySelectorAll('[data-thumbnail]');
    if (tiles.length !== posts.length || posts.some((p,i) => tiles[i].dataset.thumbnail !== p.id)) {
      stream.innerHTML = '<div class="profile-album">' + posts.map(post => `
        <button type="button" class="album-tile${post.likedByMe ? ' liked' : ''}"
                data-thumbnail="${post.id}" aria-haspopup="dialog" aria-label="${escape(label(post))}">
          <img loading="lazy" decoding="async" src="${escape(post.imageUrl)}" alt="">
          ${post.adoption ? '<span class="album-adoption material-symbols-rounded" aria-hidden="true">volunteer_activism</span>' : ''}
          <span class="album-stats" aria-hidden="true">
            <span class="material-symbols-rounded">favorite</span><span class="album-likes">${post.likesCount}</span>
            <span class="material-symbols-rounded">chat_bubble</span><span class="album-comments">${post.commentsCount}</span>
          </span>
        </button>`).join('') + '</div>';
    } else {
      posts.forEach(updateStats);
    }
    folders.markSelection();
    if (dialog.open) display(selected);
  }

  function display(id) {
    const index = posts.findIndex(post => post.id === id);
    if (index < 0) return;
    const input = content.querySelector('input');
    const focused = input && document.activeElement === input;
    if (input) drafts.set(selected, input.value);
    const same = selected === id;
    selected = id;
    const post = posts[index];
    const current = content.querySelector('.post-discussion');
    if (same && current) {
      // Conservar la imagen y el formulario al actualizar los comentarios.
      const template = document.createElement('template');
      template.innerHTML = renderCard(post);
      current.replaceChildren(...template.content.querySelector('.post-discussion').childNodes);
      const scroller = content.scrollHeight > content.clientHeight ? content : current;
      scroller.scrollTop = scroller.scrollHeight;
      const follow = content.querySelector('[data-follow-pet]');
      if (follow) follow.replaceWith(template.content.querySelector('[data-follow-pet]'));
      if (focused) input.focus({preventScroll:true});
      return;
    }
    content.innerHTML = renderCard(post);
    const field = content.querySelector('input');
    if (field) {
      field.placeholder = 'Añade un comentario…';
      field.value = drafts.get(id) || '';
    }
    document.getElementById('album-position').textContent = 'Publicación ' + (index + 1) + ' de ' + posts.length;
    prev.disabled = index === 0;
    next.disabled = index === posts.length - 1;
    prev.hidden = next.hidden = posts.length === 1;
    if (!dialog.open) dialog.showModal();
    content.scrollTop = 0;
  }

  function move(direction) {
    const i = posts.findIndex(p => p.id === selected);
    const post = posts[i + direction];
    if (post) display(post.id);
  }

  function close() {
    if (dialog.open) dialog.close();
    content.replaceChildren();
    selected = null;
    drafts.clear();
  }

  stream.addEventListener('click', event => {
    const tile = event.target.closest('[data-thumbnail]');
    if (tile && !folders.toggle(tile.dataset.thumbnail)) display(tile.dataset.thumbnail);
  });
  prev.onclick = () => move(-1);
  next.onclick = () => move(1);
  closeButton.onclick = close;
  dialog.oncancel = event => { event.preventDefault(); close(); };
  dialog.addEventListener('click', event => {
    if (event.target === dialog) close();
  });
  dialog.addEventListener('keydown', event => {
    if (event.target.matches('input,textarea')) return;
    if (event.key === 'ArrowLeft') move(-1);
    if (event.key === 'ArrowRight') move(1);
  });
  return {render, updateStats, close};
}
