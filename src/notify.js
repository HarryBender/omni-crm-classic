(() => {
  let config = {},
    seen = null,
    busy = false,
    next = 0,
    retry = 0,
    latest = '',
    lastUrl = '';
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  function green(color) {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    return a > 10 && g > 48 && g - r > 22 && g - b > 9;
  }
  function nativeGreen(cell) {
    return [cell, ...cell.querySelectorAll('*')].some((el) => {
      if (!el.textContent.trim() || !el.getClientRects().length) return false;
      const s = getComputedStyle(el);
      return green(s.color) || green(s.backgroundColor);
    });
  }
  const clean = (el) => el?.textContent.replace(/\s+/g, ' ').trim().slice(0, 350) || '';
  function stamp(time) {
    const m = time.match(/(\d\d)\.(\d\d)(?:\.(\d{2,4}))?\s+(\d\d):(\d\d)/);
    if (!m) return '';
    const now = new Date();
    const year = m[3]
      ? Number(m[3].slice(-2)) + 2000
      : now.getFullYear() - (Number(m[2]) > now.getMonth() + 2 ? 1 : 0);
    return year + m[2] + m[1] + m[4] + m[5];
  }
  function scan() {
    for (const table of document.querySelectorAll('table')) {
      if (!table.getClientRects().length) continue;
      const labels = [...table.querySelectorAll('thead th')].map(clean);
      if (!['Заявка', 'Реклама', 'Оператор', 'Создан'].every((x) => labels.includes(x))) continue;
      return [...table.querySelectorAll('tbody tr')].flatMap((tr) => {
        const cell = (k) => tr.cells[labels.indexOf(k)];
        const id = clean(cell('Заявка')).replace(/^#\s*/, '');
        const ad = clean(cell('Реклама')),
          time = clean(cell('Создан'));
        if (!/^\d+$/.test(id) || !time || !cell('Реклама')) return [];
        const take = [...tr.querySelectorAll('button,[role=button]')].some(
          (b) => controlLabel(b) === 'Взять',
        );
        return [
          {
            id,
            ad: ad || '—',
            time,
            take,
            stamp: stamp(time),
            cell: cell('Реклама'),
            city: (clean(cell('Город')) || clean(cell('Отдел'))).replace(/\s*\([^()]*\)\s*$/, '') || '—',
            master: clean(cell('Мастер')) || '—',
          },
        ];
      });
    }
    return document.querySelector('#qr-start-qf') && /Найдено\s*:\s*0\b/.test(document.body.innerText)
      ? []
      : null;
  }
  async function check() {
    if (!config.active || !config.broadcast || busy || !adsReady) return;
    if (lastUrl !== location.href) {
      seen = null;
      latest = '';
      lastUrl = location.href;
    }
    if (location.pathname.replace(/\/$/, '') !== route) return;
    if (document.querySelector('dialog[open],[aria-modal=true],[role=dialog]:not([hidden])')) return;
    if (config.interval && Date.now() >= next) {
      next = Date.now() + config.interval * 1000;
      const button = reportApply();
      if (
        button &&
        !button.disabled &&
        !document.activeElement?.matches('input,textarea,select,[contenteditable=true]')
      )
        button.click();
    }
    const rows = scan();
    if (!rows) return;
    if (!seen) {
      seen = new Set(rows.map((r) => r.id));
      latest =
        rows
          .map((r) => r.stamp)
          .sort()
          .pop() || '';
      return;
    }
    if (Date.now() < retry) return;
    const fresh = rows.filter(
      (r) => !seen.has(r.id) && (!r.stamp || r.stamp >= latest) && (config.mode !== 'take' || r.take),
    );
    if (!fresh.length) return;
    const theme = root.getAttribute('data-crm-classic');
    try {
      root.removeAttribute('data-crm-classic');
      for (const row of fresh) {
        const name = ' ' + normalizeAd(row.ad) + ' ';
        row.yellow = [...special].some((n) => name.includes(' ' + n + ' '));
        row.type = !/(?:^|[^\p{L}])авито(?!\p{L})/iu.test(row.ad)
          ? 'Наклейка'
          : nativeGreen(row.cell)
            ? '🟢Авито'
            : 'Авито';
        delete row.cell;
      }
    } finally {
      if (theme !== null) root.setAttribute('data-crm-classic', theme);
    }
    busy = true;
    const current = seen;
    try {
      const done = await extensionApi.runtime.sendMessage({ orders: fresh.reverse() });
      done.forEach((id) => current.add(id));
      if (done.length < fresh.length) retry = Date.now() + 60000;
    } catch {
      retry = Date.now() + 60000;
    } finally {
      busy = false;
    }
  }
  function setup(c) {
    config = c || {};
    seen = null;
    retry = 0;
    next = Date.now() + config.interval * 1000;
    if (config.active) setTimeout(check, 700);
  }
  extensionApi.storage.local.get('telegram').then((x) => setup(x.telegram));
  extensionApi.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.telegram) setup(changes.telegram.newValue);
  });
  setInterval(check, 2000);
})();
