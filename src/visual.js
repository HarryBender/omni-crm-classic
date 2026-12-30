(() => {
  const api = globalThis.browser || chrome,
    store = api.storage.local;
  const popup = document.getElementById('visuals') && location.protocol.endsWith('-extension:');
  const root = document.documentElement;
  const defaults = {
    rgbButtons: false,
    rgbFrame: false,
    glass: false,
    wall: '',
    source: null,
  };
  let state = {},
    frame,
    group,
    revision;
  const options = [
    ['rgbButtons', 'игровые RGB кнопки с подсветкой', 'M3 6H21V18H3Z M7 12H17'],
    ['rgbFrame', 'игровое RGB оформление с подсветкой', 'M12 2L22 12L12 22L2 12Z M12 7L17 12L12 17L7 12Z'],
    ['glass', 'Liquid Glass', 'M12 2C10 6 4 11 4 15a8 8 0 0 0 16 0C20 11 14 6 12 2Z M8 15q0 3 3 4'],
    ['custom', 'Свой фон', 'M2 4H22V20H2Z M3 17L10 10L15 15L18 12L22 16 M16 8H18'],
  ];
  function settings() {
    api.runtime.sendMessage({ type: 'ccDesignTab' });
  }
  function render() {
    if (group) {
      for (const el of group.querySelectorAll('[data-visual]')) {
        const k = el.dataset.visual;
        el.checked = k in defaults ? !!state[k] : state.wall === k;
      }
    }
    if (popup) return;
    for (const k of ['rgbButtons', 'rgbFrame', 'glass'])
      root.toggleAttribute('data-' + k.toLowerCase(), !!state[k]);
    const key = state.wall + (state.wall === 'custom' ? state.source?.id : '');
    if (revision === key) return;
    revision = key;
    frame?.remove();
    root.toggleAttribute('data-cc-wall', !!state.wall);
    root.toggleAttribute('data-cc-custom', state.wall === 'custom');
    if (!state.wall) return;
    frame = document.createElement('iframe');
    frame.id = 'cc-wallpaper';
    frame.tabIndex = -1;
    frame.setAttribute('aria-hidden', 'true');
    frame.allow = 'autoplay';
    frame.src = api.runtime.getURL('wall.html');
    document.body.prepend(frame);
  }
  globalThis.mountVisuals = (target) => {
    group = target;
    for (const [key, text, d] of options) {
      const label = document.createElement('label'),
        box = document.createElement('input');
      label.style.cssText =
        group.querySelector('label')?.style.cssText ||
        'display:flex;align-items:center;gap:7px;min-height:28px;cursor:pointer';
      box.type = 'checkbox';
      box.dataset.visual = key;
      box.style.cssText = 'margin:0 0 0 auto;width:14px;height:14px;cursor:pointer';
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
        path = document.createElementNS(icon.namespaceURI, 'path');
      icon.setAttribute('viewBox', '0 0 24 24');
      icon.style.cssText =
        'width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linejoin:round';
      path.setAttribute('d', d);
      icon.append(path);
      if (key === 'rgbButtons' || key === 'rgbFrame') {
        label.style.minHeight = label.style.height || '28px';
        label.style.height = 'auto';
        label.style.whiteSpace = 'normal';
        label.style.lineHeight = '1.3';
        label.style.paddingBlock = '4px';
        label.style.boxSizing = 'border-box';
        box.style.flexShrink = icon.style.flexShrink = '0';
      }
      label.append(icon, text, box);
      box.onchange = () => {
        if (key === 'custom' && box.checked && !state.source) {
          box.checked = false;
          settings();
          return;
        }
        store.set(key in defaults ? { [key]: box.checked } : { wall: box.checked ? key : '' });
      };
      group.append(label);
    }
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.textContent = 'Выбрать файл или ссылку ↗';
    edit.style.cssText =
      'display:block;width:100%;font-size:12px;padding:6px;border:1px solid #8794aa66;border-radius:6px;background:#8195b51a;color:inherit;cursor:pointer';
    edit.onclick = settings;
    group.append(edit);
    render();
  };
  if (popup) globalThis.mountVisuals(document.getElementById('visuals'));
  store.get(defaults).then((data) => {
    if (data.wall && data.wall !== 'custom') {
      data.wall = '';
      store.remove('wall');
    }
    state = data;
    render();
  });
  api.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    for (const k in defaults) if (changes[k]) state[k] = changes[k].newValue ?? defaults[k];
    render();
  });
})();
