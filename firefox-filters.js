(() => {
  const key = 'qualityReportFilters';
  const here = () => location.pathname.replace(/\/$/, '') === route;
  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const text = (e) => clean(e?.textContent);
  const combo = 'select,[role=combobox],button[aria-haspopup=listbox]';
  const check = 'input[type=checkbox],[role=checkbox],[role=switch]';
  function find(name, selector) {
    const scope = document.querySelector('main') || document.body;
    const identified =
      name === 'Статус'
        ? scope.querySelector('#qr-status-qf,#qr-status')
        : scope.querySelector('#qr-not-in-work-qf,#qr-not-in-work');
    if (identified?.matches(selector)) return identified;
    for (const node of scope.querySelectorAll('label,span,div,p')) {
      if (node.closest('table,dialog,[role=dialog]') || node.childElementCount > 6) continue;
      if (text(node).replace(/:$/, '').toLowerCase() !== name.toLowerCase()) continue;
      if (node.control?.matches(selector)) return node.control;
      for (let p = node; p && p !== scope; p = p.parentElement) {
        const list = p.querySelectorAll(selector);
        if (list.length === 1) return list[0];
        if (list.length > 1) break;
      }
    }
    return [...scope.querySelectorAll(selector)].find(
      (el) => clean(el.getAttribute('aria-label')) === name,
    );
  }
  const fields = () => [find('Статус', combo), find('Не в работе', check)];
  const checked = (c) => (c.matches('input') ? c.checked : c.getAttribute('aria-checked') === 'true');
  const choice = (s) =>
    s.matches('select')
      ? { value: s.value, label: text(s.selectedOptions[0]) }
      : { label: clean(s.value) || text(s) };
  let active = false,
    ready = false,
    saved = {},
    lastS,
    lastC,
    own = false,
    opening = null,
    dirty = false,
    applyTimer,
    gen = 0;
  function save(s, c) {
    if (!here() || own) return;
    if (s) {
      saved.status = choice(s);
      lastS = s;
    }
    if (c) {
      saved.free = checked(c);
      lastC = c;
    }
    browser.storage.local.set({ [key]: saved });
  }
  function apply() {
    if (applyTimer) return;
    applyTimer = setTimeout(() => {
      applyTimer = null;
      if (!here() || !dirty) return;
      const b = reportApply();
      if (!b || b.disabled) return;
      dirty = false;
      b.click();
    }, 220);
  }
  function restore() {
    if (!here()) {
      if (active) {
        gen++;
        active = ready = dirty = false;
        opening = lastS = lastC = null;
        clearTimeout(applyTimer);
        applyTimer = null;
      }
      return;
    }
    if (!active) {
      active = true;
      const run = ++gen;
      browser.storage.local.get(key).then((data) => {
        if (run !== gen) return;
        saved = { ...(data[key] || {}), ...saved };
        ready = true;
        restore();
      });
      return;
    }
    if (!ready || own) return;
    if (
      !dirty &&
      !opening &&
      (!saved.status || lastS?.isConnected) &&
      (!('free' in saved) || lastC?.isConnected)
    )
      return;
    const [s, c] = fields();
    if (!s && !c) {
      lastS = lastC = null;
      return;
    }
    own = true;
    try {
      if (s && s !== lastS && !s.disabled && saved.status) {
        const wanted = saved.status;
        if (s.matches('select')) {
          const option =
            [...s.options].find((o) => o.value === wanted.value && text(o) === wanted.label) ||
            [...s.options].find((o) => text(o) === wanted.label);
          if (option && !option.disabled) {
            lastS = s;
            if (s.selectedIndex !== option.index) {
              s.selectedIndex = option.index;
              for (const type of ['input', 'change'])
                s.dispatchEvent(new Event(type, { bubbles: true }));
              dirty = true;
            }
          }
        } else if (choice(s).label === wanted.label) {
          lastS = s;
          opening = null;
        } else if (!opening) {
          opening = Date.now();
          if (s.getAttribute('aria-expanded') !== 'true') s.click();
        } else {
          const list =
            document.getElementById(s.getAttribute('aria-controls') || '') ||
            document.querySelector('[role=listbox]');
          const option =
            list && [...list.querySelectorAll('[role=option]')].find((o) => text(o) === wanted.label);
          if (option) {
            lastS = s;
            opening = null;
            option.click();
            dirty = true;
          } else if (Date.now() - opening > 2500) {
            lastS = s;
            opening = null;
            if (s.getAttribute('aria-expanded') === 'true') s.click();
          }
        }
      }
      if (c && c.isConnected && c !== lastC && !c.disabled && typeof saved.free === 'boolean') {
        lastC = c;
        if (checked(c) !== saved.free) {
          c.click();
          dirty = true;
        }
      }
      if (
        dirty &&
        !opening &&
        (!saved.status || lastS) &&
        (!('free' in saved) || lastC) &&
        reportApply()
      )
        apply();
    } finally {
      own = false;
    }
  }
  function change(e) {
    if (!here() || own) return;
    const [s, c] = fields();
    if (e.target === s) save(s, null);
    if (e.target === c) save(null, c);
  }
  document.addEventListener('change', change, true);
  document.addEventListener(
    'click',
    (e) => {
      if (!here() || own) return;
      const target = e.target.closest(
        'button,[role=button],[role=option],[role=checkbox],[role=switch]',
      );
      if (!target) return;
      const [s, c] = fields();
      if (target === s) {
        lastS = s;
        opening = null;
      }
      if (
        target.matches('[role=option]') &&
        s &&
        !s.matches('select') &&
        (s.getAttribute('aria-expanded') === 'true' ||
          target.closest('[role=listbox]')?.id === s.getAttribute('aria-controls'))
      ) {
        lastS = s;
        opening = null;
        saved.status = { label: text(target) };
        browser.storage.local.set({ [key]: saved });
      }
      if (target === c) setTimeout(() => save(null, c), 0);
      if (controlLabel(target) === 'Сбросить' && !target.closest('dialog,[role=dialog]')) {
        dirty = false;
        opening = null;
        lastS = s;
        lastC = c;
        setTimeout(() => save(...fields()), 100);
      }
      if (target === reportApply() && e.isTrusted) {
        dirty = false;
        save(s, c);
      }
    },
    true,
  );
  let delayed;
  new MutationObserver(() => {
    if (!delayed)
      delayed = setTimeout(() => {
        delayed = null;
        restore();
      }, 80);
  }).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('pageshow', restore);
  window.addEventListener('popstate', restore);
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[key]) saved = changes[key].newValue || {};
  });
  setInterval(restore, 1100);
  restore();
})();
