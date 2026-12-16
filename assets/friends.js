'use strict';
// Dancing friends on every page, plus the falling sparkles of princess mode. Purely decorative.
(() => {
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const KINDS = ['chiikawa', 'hachiware', 'usagi'];
  const pick = list => list[Math.floor(Math.random() * list.length)];

  function friend(kind, place = '', note = false) {
    const el = document.createElement('span');
    el.className = `friend friend-${kind} ${place}`;
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<span class="friend-body"></span>' + (note ? '<span class="friend-note">♪</span>' : '');
    return el;
  }
  function row(place, kinds) {
    const el = document.createElement('div');
    el.className = `friend-row ${place}`;
    el.setAttribute('aria-hidden', 'true');
    kinds.forEach((kind, i) => el.append(friend(kind, '', i !== 1)));
    return el;
  }
  const put = (selector, el) => document.querySelector(selector)?.append(el);

  if (document.getElementById('scene')) {
    put('.hero', friend('hachiware', 'friend-by-name', true));
    put('.hero', row('friends-by-tree', ['chiikawa', 'usagi']));
    put('.selected-work', friend('usagi', 'friend-on-work', true));
    put('.footer', row('friends-in-footer', ['hachiware', 'chiikawa', 'usagi']));
    // Timeline rows leave one side empty; a friend dances there and folds away with its row.
    const log = (href, el) => document.querySelector(`.timeline-list a[href$="${href}"]`)?.closest('li').append(el);
    log('work/noxglobal/', friend('chiikawa', 'friend-in-log at-top', true));
    log('projects/foxtrot/', row('friends-in-log', ['hachiware', 'chiikawa', 'usagi']));
    log('opentelemetry-kotlin/pull/1542', friend('usagi', 'friend-in-log', true));
    log('php-sdk-contrib/pull/226', friend('hachiware', 'friend-in-log', true));
    log('opentelemetry-go/pull/9515', friend('chiikawa', 'friend-in-log', true));
  } else {
    put('.wrap > .hero', friend(pick(KINDS), 'friend-by-title', true));
  }

  // The home page's pause button also stops the dancing.
  const motion = document.getElementById('motion');
  const paused = () => reduced.matches || motion?.getAttribute('aria-pressed') === 'true';
  const syncPause = () => root.classList.toggle('friends-paused', paused());
  if (motion) new MutationObserver(syncPause).observe(motion, {attributes: true, attributeFilter: ['aria-pressed']});
  reduced.addEventListener('change', syncPause);
  syncPause();

  function burst(x, y, className, marks, spread) {
    const el = document.createElement('span');
    el.className = className;
    el.setAttribute('aria-hidden', 'true');
    el.textContent = pick(marks);
    el.style.cssText = `left:${x}px;top:${y}px;color:${pick(['#ff7fb0', '#ffb84d', '#c08bff'])};--dx:${(Math.random() - .5) * spread}px;--dy:${-Math.random() * spread * .8}px`;
    el.addEventListener('animationend', () => el.remove());
    document.body.append(el);
  }
  // Tap a friend: it hops and throws hearts.
  document.addEventListener('click', event => {
    const el = event.target.closest('.friend');
    if (!el || reduced.matches) return;
    el.classList.remove('is-hopping'); void el.offsetWidth; el.classList.add('is-hopping');
    const box = el.getBoundingClientRect();
    for (let i = 0; i < 9; i++) burst(box.left + box.width / 2, box.top + box.height / 3, 'friend-burst', ['♥', '♡', '✦', '♪'], 170);
  });

  // Now and then someone pops up from the bottom edge, dances and leaves.
  function peek() {
    const next = () => setTimeout(peek, 12000 + Math.random() * 9000);
    if (document.hidden || paused()) return next();
    const el = friend(pick(KINDS), 'friend-peek', true);
    el.style[pick(['left', 'right'])] = 2 + Math.random() * 14 + '%';
    document.body.append(el);
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('is-up')));
    setTimeout(() => el.classList.remove('is-up'), 5500);
    setTimeout(() => { el.remove(); next(); }, 6400);
  }
  setTimeout(peek, 5000);

  // Princess mode: hearts and sparkles drift down, and the pointer leaves a small trail.
  let layer = null, lastTrail = 0;
  function syncSparkles() {
    const on = 'princess' in root.dataset && !reduced.matches;
    if (on && !layer) {
      layer = document.createElement('div');
      layer.className = 'sparkles';
      layer.setAttribute('aria-hidden', 'true');
      const count = innerWidth < 700 ? 12 : 24;
      for (let i = 0; i < count; i++) {
        const s = document.createElement('span'), d = 11 + Math.random() * 12;
        s.className = 'sparkle';
        s.textContent = pick(['✦', '✧', '♡', '♥', '❀']);
        s.style.cssText = `--x:${Math.random() * 100}%;--s:${10 + Math.random() * 14}px;--d:${d}s;--w:${-Math.random() * d}s;--c:${pick(['#ff9cc4', '#ffb3d1', '#d9b3ff', '#ffd27a'])}`;
        layer.append(s);
      }
      document.body.append(layer);
    } else if (!on && layer) { layer.remove(); layer = null; }
  }
  addEventListener('pointermove', event => {
    if (!layer || event.pointerType === 'touch' || paused() || event.timeStamp - lastTrail < 70) return;
    lastTrail = event.timeStamp;
    burst(event.clientX, event.clientY, 'trail', ['✦', '✧', '♡'], 46);
  }, {passive: true});
  new MutationObserver(syncSparkles).observe(root, {attributes: true, attributeFilter: ['data-princess']});
  reduced.addEventListener('change', syncSparkles);
  syncSparkles();
})();
