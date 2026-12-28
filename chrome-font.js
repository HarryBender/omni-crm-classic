{
  const face = new FontFace('Tiny5', 'url("' + chrome.runtime.getURL('Tiny5.ttf') + '")');
  document.fonts.add(face);
  face.load().catch(() => console.warn('Tiny5 font unavailable'));
}
(() => {
  const html = document.documentElement;
  const key = 'minecraftFont';
  function paint(on) {
    html.toggleAttribute('data-cc-pixel', on);
    document
      .querySelectorAll('[data-cc-minecraft]')
      .forEach((b) => b.setAttribute('aria-pressed', String(on)));
  }
  function select(on) {
    paint(on);
    chrome.storage.local.set({ [key]: on });
  }
  function mount() {
    const options = 'button,[role=button],[role=radio],label';
    const name = (b) => b.textContent.trim().toLowerCase();
    for (const arial of document.querySelectorAll(options)) {
      if (name(arial) !== 'arial') continue;
      let grid = arial.parentElement;
      for (let i = 0; i < 4 && grid && grid !== document.body; i++, grid = grid.parentElement) {
        const choices = [...grid.querySelectorAll(options)].filter((b) =>
          /^(arial|verdana|системный|узкий|с засечками|моноширинный)$/.test(name(b)),
        );
        if (!choices.some((b) => name(b) === 'verdana')) continue;
        for (const el of choices) el.dataset.ccFontChoice = '';
        if (grid.querySelector('[data-cc-minecraft]')) break;
        const next = document.createElement('button');
        next.className = (
          choices.find(
            (b) => !b.matches('[aria-pressed=true],[aria-checked=true],.active') && name(b) !== 'arial',
          ) || arial
        ).className;
        next.type = 'button';
        next.dataset.ccMinecraft = '';
        next.textContent = 'Tiny5';
        next.setAttribute('aria-pressed', String(html.hasAttribute('data-cc-pixel')));
        next.onclick = (e) => {
          e.stopPropagation();
          select(!html.hasAttribute('data-cc-pixel'));
        };
        grid.append(next);
        break;
      }
    }
  }
  let pending;
  function schedule() {
    if (!pending)
      pending = setTimeout(() => {
        pending = null;
        mount();
      }, 100);
  }
  document.addEventListener(
    'click',
    (e) => {
      if (e.target.closest('[data-cc-font-choice]')) select(false);
      schedule();
    },
    true,
  );
  new MutationObserver((changes) => {
    if (
      changes.some((c) =>
        [...c.addedNodes].some((n) => n.nodeType === 1 && /arial/i.test(n.textContent)),
      )
    )
      schedule();
  }).observe(document.body, { childList: true, subtree: true });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[key]) paint(!!changes[key].newValue);
  });
  chrome.storage.local.get(key).then((data) => {
    paint(!!data[key]);
    mount();
  });
})();
