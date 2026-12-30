(async () => {
  const db = (globalThis.browser || chrome).storage.local;
  const get = (id) => document.getElementById(id);
  const { source, wall } = await db.get({ source: null, wall: '' });
  const editing = !!get('save');
  let current,
    serial = 0;
  async function read(src) {
    if (src.url) return src.url;
    const parts = [];
    for (const key of src.keys) {
      const data = (await db.get(key))[key];
      parts.push(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)));
    }
    return new Blob(parts, { type: src.type });
  }
  async function show(value) {
    const n = ++serial;
    if (editing) {
      get('save').disabled = true;
      get('info').textContent = 'Загрузка…';
    }
    try {
      value = await value;
      if (n !== serial) return;
      const url = typeof value === 'string' ? value : URL.createObjectURL(value);
      for (const tag of ['img', 'video']) {
        const el = document.createElement(tag);
        if (tag === 'video') {
          el.muted = true;
          el.autoplay = true;
          el.loop = true;
          el.playsInline = true;
        }
        const ok = await new Promise((resolve) => {
          el.onload = el.onloadeddata = () => resolve(true);
          el.onerror = () => resolve(false);
          el.src = url;
        });
        if (n !== serial || !ok) continue;
        get('preview').replaceChildren(el);
        if (tag === 'video') el.play().catch(() => {});
        if (editing) {
          current = value;
          get('save').disabled = false;
          get('info').textContent = 'Предпросмотр готов. В CRM фон будет немного темнее.';
        }
        break;
      }
      if (url.startsWith('blob:')) URL.revokeObjectURL(url);
      if (editing && n === serial && get('save').disabled) throw Error();
    } catch {
      if (editing && n === serial)
        get('info').textContent = 'Не удалось открыть фон. Проверьте ссылку или выберите другой файл.';
    }
  }
  if (!editing) {
    if (wall === 'custom' && source) show(read(source));
    return;
  }
  if (source) {
    get('url').value = source.url || '';
    show(read(source));
  }
  function reset() {
    serial++;
    get('save').disabled = true;
    get('info').textContent = '';
    get('preview').replaceChildren();
    current = null;
  }
  get('url').oninput = reset;
  get('check').onclick = () => {
    reset();
    try {
      const u = new URL(get('url').value);
      if (u.protocol !== 'https:' || u.username || u.password) throw Error();
      show(u.href);
    } catch {
      get('info').textContent = 'Нужна прямая HTTPS-ссылка без логина и пароля.';
    }
  };
  get('file').onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    reset();
    get('url').value = '';
    e.target.value = '';
    if (file.size > 64 * 1024 * 1024) {
      get('info').textContent = 'Выберите файл до 64 МБ.';
      return;
    }
    show(file);
  };
  async function update(value) {
    const controls = document.querySelectorAll('input,button');
    controls.forEach((c) => (c.disabled = true));
    const keys = [],
      id = crypto.randomUUID();
    try {
      const old = await db.get(['source', 'wall']);
      if (value instanceof Blob) {
        get('info').textContent = 'Сохранение…';
        for (let i = 0; i < value.size; i += 1048576) {
          const key = 'media-' + id + '-' + i;
          const data = await new Promise((ok, no) => {
            const reader = new FileReader();
            reader.onload = () => ok(reader.result.split(',')[1]);
            reader.onerror = no;
            reader.readAsDataURL(value.slice(i, i + 1048576));
          });
          await db.set({ [key]: data });
          keys.push(key);
        }
      }
      const source = !value
        ? null
        : typeof value === 'string'
          ? { id, url: value }
          : { id, keys, type: value.type };
      await db.set({
        source,
        wall: value ? 'custom' : old.wall === 'custom' ? '' : old.wall || '',
      });
      if (old.source?.keys) await db.remove(old.source.keys).catch(() => {});
      if (!value) {
        reset();
        get('url').value = '';
      }
      get('info').textContent = value ? 'Фон установлен. Можно закрыть вкладку.' : 'Фон удалён.';
    } catch {
      await db.remove(keys);
      get('info').textContent = 'Не удалось сохранить фон. Проверьте свободное место.';
    } finally {
      controls.forEach((c) => (c.disabled = false));
      get('save').disabled = !current;
    }
  }
  get('save').onclick = () => update(current);
  get('clear').onclick = () => update(null);
})();
