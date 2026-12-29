(() => {
  const bar = document.querySelector('.mobile-nav-bar');
  const root = document.querySelector('#view-app') || document.body;
  const panel = root.querySelector('#main-content, main:not(#dm)');
  const mobile = matchMedia('(max-width: 767.98px)');
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  // Publicar abre un diálogo y no es un destino del gesto lateral.
  const items = [...bar.querySelectorAll('.m3-navbar-item:not(.nav-publish)')];
  const index = () => items.findIndex(item => item.classList.contains('is-active'));
  let start, previous = index(), animation;

  function enter(from, to) {
    if (!mobile.matches || !motion.matches || from < 0 || to < 0 || from === to) return;
    animation?.cancel();
    const timing = {duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)'};
    animation = panel.animate([
      {transform: 'translateX(' + Math.sign(to-from)*44 + 'px)', opacity: .48},
      {transform: 'none', opacity: 1}
    ], timing);
    const pill = items[to].querySelector('.m3-navbar-pill');
    const distance = items[from].offsetLeft - items[to].offsetLeft;
    pill.animate([{transform:'translateX('+distance+'px)'},{transform:'none'}],timing);
    pill.firstElementChild.animate([{transform:'translateX('+(-distance)+'px)'},{transform:'none'}],timing);
  }

  // The adoption page has its own document. Carry only the source tab across.
  const source = sessionStorage.getItem('mimo.navFrom');
  sessionStorage.removeItem('mimo.navFrom');
  if (source !== null && items[Number(source)]) {
    previous = Number(source);
    if (index() >= 0) { enter(previous,index()); previous=index(); }
  }
  new MutationObserver(() => {
    const next = index();
    if (next === previous) return;
    enter(previous,next);
    previous=next;
  }).observe(bar,{subtree:true,attributes:true,attributeFilter:['aria-current']});

  bar.addEventListener('click', e => {
    if (e.target.closest('a') && mobile.matches && index() >= 0) {
      sessionStorage.setItem('mimo.navFrom',String(index()));
    }
  });

  function cancel() {
    start=null;
    panel.style.translate='';
  }
  root.addEventListener('touchstart', e => {
    cancel();
    if (!mobile.matches || e.touches.length!==1 || index()<0 ||
        e.target.closest('input,textarea,select,video,dialog,[contenteditable],#favorites-pets-strip,.photo,main nav,[role="dialog"]')) return;
    const t=e.touches[0];
    if (t.clientX<22 || t.clientX>innerWidth-22) return;
    start={x:t.clientX,y:t.clientY,tab:index()};
  },{passive:true});
  root.addEventListener('touchmove', e => {
    if (!start) return;
    const t=e.touches[0], dx=t.clientX-start.x, dy=t.clientY-start.y;
    if (e.touches.length!==1 || (Math.abs(dy)>10 && Math.abs(dy)*1.4>Math.abs(dx))) return cancel();
    if (motion.matches && Math.abs(dx)>10) panel.style.translate=Math.max(-36,Math.min(36,dx*.24))+'px';
  },{passive:true});
  root.addEventListener('touchcancel',cancel);
  root.addEventListener('touchend', e => {
    if (!start) return;
    const t=e.changedTouches[0], dx=t.clientX-start.x, dy=t.clientY-start.y;
    const target=items[start.tab-Math.sign(dx)];
    const go=target && start.tab===index() && Math.abs(dx)>Math.max(52,innerWidth*.14) && Math.abs(dx)>Math.abs(dy)*1.5;
    const offset=panel.style.translate;
    cancel();
    if (go) target.click();
    else if (offset && motion.matches) panel.animate([{translate:offset},{translate:'0px'}],{duration:160,easing:'ease-out'});
  },{passive:true});
})();
