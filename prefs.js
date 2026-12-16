'use strict';
// Language (KOR/ENG), colour theme and princess mode switches shared by every page. Choices persist per visitor.
(() => {
  const root = document.documentElement;
  const save = (key, value) => { try { localStorage.setItem(key, value); } catch (e) { /* private mode: keep for this page only */ } };
  let theme = 'dark'; // the visitor's own theme, restored when princess mode ends
  try { if (localStorage.getItem('theme') === 'light') theme = 'light'; } catch (e) { /* private mode */ }
  function sync() {
    for (const button of document.querySelectorAll('[data-set-lang]')) {
      button.setAttribute('aria-pressed', String(button.dataset.setLang === root.lang));
    }
    const light = root.dataset.theme === 'light';
    for (const button of document.querySelectorAll('[data-toggle-theme]')) {
      button.setAttribute('aria-pressed', String(!light));
      button.setAttribute('aria-label', root.lang === 'ko' ? (light ? '다크 모드 켜기' : '다크 모드 끄기') : (light ? 'Turn dark mode on' : 'Turn dark mode off'));
    }
    const princess = 'princess' in root.dataset;
    for (const button of document.querySelectorAll('[data-toggle-princess]')) {
      button.setAttribute('aria-pressed', String(princess));
      button.setAttribute('aria-label', root.lang === 'ko' ? '공주 모드' : 'Princess mode');
      button.title = button.getAttribute('aria-label');
    }
    for (const el of document.querySelectorAll('[data-aria-en]')) {
      el.setAttribute('aria-label', root.lang === 'ko' ? el.dataset.ariaKo : el.dataset.ariaEn);
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = princess ? '#ffe6f1' : light ? '#f7f2e7' : '#080d18';
  }
  document.addEventListener('click', event => {
    const lang = event.target.closest('[data-set-lang]');
    if (lang) { root.lang = lang.dataset.setLang; save('lang', root.lang); sync(); dispatchEvent(new Event('langchange')); dispatchEvent(new Event('resize')); return; }
    if (event.target.closest('[data-toggle-princess]')) {
      const on = !('princess' in root.dataset);
      // Princess mode is painted over the light theme.
      if (on) root.dataset.princess = ''; else delete root.dataset.princess;
      root.dataset.theme = on ? 'light' : theme;
      save('princess', on ? '1' : '0'); sync(); return;
    }
    if (event.target.closest('[data-toggle-theme]')) {
      theme = root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
      delete root.dataset.princess;
      save('princess', '0'); save('theme', theme); sync();
    }
  });
  sync();
})();
