const root = document.documentElement;
const route = '/orders/quality-reports';
let enabled = false;
let scheduled = false;

function styleReports() {
  scheduled = false;
  hideOrderNotes();
  const path = location.pathname.replace(/\/$/, '');
  const reportsRoute = enabled && path === route;
  const clientRoute = enabled && /^\/clients\/[^/]+$/.test(path);
  if (reportsRoute || clientRoute) {
    root.setAttribute('data-crm-classic', extensionApi.runtime.getManifest().version);
  } else {
    root.removeAttribute('data-crm-classic');
  }
  root.toggleAttribute('data-crm-classic-client', clientRoute);
  root.toggleAttribute('data-crm-classic-reports-page', reportsRoute);
  if (clientRoute) styleClientCard();
  if (clientRoute || reportsRoute) styleChats();
  if (reportsRoute || clientRoute) highlightAds();
  if (!reportsRoute) return;

  for (const table of document.querySelectorAll('table, [role="table"], [role="grid"]')) {
    const headings = [...table.querySelectorAll('th, [role="columnheader"]')].map((cell) =>
      cell.textContent.trim(),
    );
    const reports = headings.includes('Заявка') && headings.includes('Оператор');
    const summary = headings.includes('Найдено') && headings.includes('Не заполнен');
    table.toggleAttribute('data-crm-classic-table', reports || summary);
    table.toggleAttribute('data-crm-classic-reports', reports);
    if (reports) {
      hideWarranty(table, headings.indexOf('Гарантия'));
      markReportColumns(table, headings);
      addRowActions(table);
    }
  }
}

function markReportColumns(table, headings) {
  const keys = headings.map(
    (name) =>
      ({ Реклама: 'ad', Мастер: 'master', Отдел: 'department', Группа: 'group', Оператор: 'operator' })[name],
  );
  for (const row of table.rows || []) {
    for (const cell of row.cells) {
      const key = keys[cell.cellIndex];
      if (key && cell.dataset.ccCompact !== key) cell.dataset.ccCompact = key;
      if (!key && cell.hasAttribute('data-cc-compact')) delete cell.dataset.ccCompact;
    }
  }
}

document.addEventListener(
  'mouseover',
  (event) => {
    const cell = event.target.closest?.('td[data-cc-compact]');
    if (!cell || !root.hasAttribute('data-crm-classic-reports-page')) return;
    if (cell.title && !cell.hasAttribute('data-cc-full-text')) return;
    if (cell.querySelector('[data-cc-report-action]')) {
      if (cell.hasAttribute('data-cc-full-text')) {
        cell.removeAttribute('title');
        cell.removeAttribute('data-cc-full-text');
      }
      return;
    }
    cell.title = cell.textContent.trim();
    cell.toggleAttribute('data-cc-full-text', true);
  },
  true,
);

function hideWarranty(table, index) {
  const stale = new Set(table.querySelectorAll('[data-cc-warranty]'));
  function mark(cell) {
    if (!cell) return;
    stale.delete(cell);
    cell.toggleAttribute('data-cc-warranty', true);
  }
  if (index >= 0) {
    mark(table.querySelectorAll(':scope > colgroup > col')[index]);
    for (const row of table.querySelectorAll('tr, [role="row"]')) {
      const cells =
        row.cells ||
        row.querySelectorAll(':scope > :is([role="columnheader"],[role="cell"],[role="gridcell"])');
      if (cells[index] && !row.querySelector(':scope > [colspan]:not([colspan="1"])')) mark(cells[index]);
    }
  }
  for (const cell of stale) cell.removeAttribute('data-cc-warranty');
}

function styleClientCard() {
  const main = document.querySelector('main > div');
  const header = main?.firstElementChild;
  const identity = header?.querySelector('h1')?.parentElement;
  const tabs = main?.querySelector('[role="tablist"]');
  if (!identity || !tabs) return;

  header.setAttribute('data-classic-client-header', '');
  identity.setAttribute('data-classic-client-identity', '');
  tabs.parentElement.setAttribute('data-classic-client-tabs', '');

  for (const button of header.querySelectorAll('button')) {
    if (button.textContent.trim() === 'Поиск клиента') {
      button.setAttribute('data-classic-client-search', '');
    }
  }

  for (const tab of tabs.querySelectorAll('[role="tab"]')) {
    const name = tab.textContent.trim();
    if (/^(Обращения|Заявки)/.test(name)) tab.dataset.kind = name.startsWith('Заявки') ? 'orders' : 'calls';
  }
  const selected = tabs.querySelector('[role="tab"][aria-selected="true"]');
  const title = selected?.textContent.trim().match(/^(Обращения|Заявки)/)?.[1];
  const panel = tabs.parentElement.parentElement.querySelector('section');
  const existing = main.querySelector('[data-classic-client-section-title]');
  if (!title || !panel) {
    existing?.remove();
    return;
  }
  compactCard(main, header, tabs, panel, title);
  layoutClientRows(panel, title);
  const heading = existing ?? document.createElement('h2');
  if (!existing) heading.setAttribute('data-classic-client-section-title', '');
  if (heading.textContent !== title + ':') heading.textContent = title + ':';
  if (heading.nextElementSibling !== panel) panel.before(heading);

  for (const button of panel.querySelectorAll('table :is(button, a)')) {
    const label = button.textContent.trim();
    if (label === 'Вложения' || label === 'Изменить') {
      button.setAttribute('data-classic-client-action', label);
    }
  }
}

const normalizeAd = (value) =>
  value
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(/[()\s]+/g, ' ')
    .trim();
const special = new Set();
let adsReady = false;
function setAds(names = []) {
  special.clear();
  for (const n of names) if (normalizeAd(n)) special.add(normalizeAd(n));
  adsReady = true;
  scheduleRefresh();
}
extensionApi.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.ads) setAds(changes.ads.newValue);
});
extensionApi.storage.local.get('ads').then(({ ads }) => setAds(ads));

function highlightAds() {
  const marked = new Set(document.querySelectorAll('[data-cc-ad]'));
  for (const table of document.querySelectorAll('table,[role=grid],[role=table]')) {
    const headers = [...table.querySelectorAll('th,[role=columnheader]')];
    const head = headers.find((h) => normalizeAd(h.textContent) === 'реклама');
    if (!head) continue;
    const index = head.cellIndex ?? headers.indexOf(head);
    for (const row of table.querySelectorAll('tbody tr,[role=row]')) {
      const cell = (row.cells ?? row.querySelectorAll('[role=gridcell],[role=cell]'))[index];
      if (!cell || cell.matches('th,[role=columnheader]')) continue;
      const ad = normalizeAd(cell.textContent);

      const priority = [...special].some((name) => (' ' + ad + ' ').includes(' ' + name + ' '));
      if (priority) {
        cell.dataset.ccAd = 'bright';
        marked.delete(cell);
      }
    }
  }
  for (const cell of marked) delete cell.dataset.ccAd;
}
const reportActions = new Map([
  ['Взять', 'take'],
  ['Изменить', 'edit'],
  ['Клиент', 'client'],
]);

function addRowActions(table) {
  const stale = new Set(table.querySelectorAll('[data-cc-report-action]'));
  for (const el of table.querySelectorAll(
    'tbody :is(button,a,[role="button"]), [role="row"] :is(button,a,[role="button"])',
  )) {
    if (el.closest('.crm-classic-shortcuts, [role="menu"], .radial-item, th, [role="columnheader"]'))
      continue;
    const action = reportActions.get(controlLabel(el));
    if (!action) continue;
    stale.delete(el);
    if (el.dataset.ccReportAction !== action) el.dataset.ccReportAction = action;
  }
  for (const el of stale) delete el.dataset.ccReportAction;
  for (const group of table.querySelectorAll('.crm-classic-shortcuts')) {
    const original = group.previousElementSibling;
    if (
      !original?.querySelector('button[aria-haspopup="menu"][title="Действия"]') ||
      group.closest('tr')?.querySelector('[data-cc-report-action="edit"],[data-cc-report-action="client"]')
    ) {
      original?.classList.remove('classic-original');
      group.remove();
    }
  }
  for (const trigger of table.querySelectorAll('tbody button[aria-haspopup="menu"][title="Действия"]')) {
    if (
      trigger.closest('tr')?.querySelector('[data-cc-report-action="edit"],[data-cc-report-action="client"]')
    )
      continue;
    const container = trigger.parentElement;
    container.classList.add('classic-original');
    if (container.nextElementSibling?.classList.contains('crm-classic-shortcuts')) continue;

    const shortcuts = document.createElement('span');
    shortcuts.className = 'crm-classic-shortcuts';

    for (const label of ['Изменить', 'Клиент']) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.addEventListener('click', () => {
        setTimeout(() => runRowAction(trigger, label), 0);
      });
      shortcuts.append(button);
    }

    container.after(shortcuts);
  }
}

function runRowAction(trigger, label) {
  if (!root.hasAttribute('data-crm-classic') || !trigger.isConnected) return;

  const selector = '[role="menu"]:has(.radial-item[role="menuitem"])';
  const alreadyOpen = trigger.getAttribute('aria-expanded') === 'true';
  const existingMenus = new Set(document.querySelectorAll(selector));

  function dispatch() {
    if (
      !root.hasAttribute('data-crm-classic') ||
      !trigger.isConnected ||
      trigger.getAttribute('aria-expanded') !== 'true'
    )
      return;

    const menus = [...document.querySelectorAll(selector)];
    const candidates = alreadyOpen ? menus : menus.filter((menu) => !existingMenus.has(menu));
    if (candidates.length !== 1) return;
    const items = [...candidates[0].querySelectorAll('.radial-item[role="menuitem"]')];
    const item = items.find((action) =>
      [action.textContent.trim(), action.title, action.getAttribute('aria-label')].includes(label),
    );
    if (!item || item.disabled || item.getAttribute('aria-disabled') === 'true') return;

    observer.disconnect();
    clearTimeout(expiry);
    if (label === 'Клиент' && item instanceof HTMLAnchorElement) {
      item.target = '_blank';
      item.relList.add('noopener');
    }

    trigger.removeAttribute('data-crm-classic-fallback');
    item.click();
  }

  const observer = new MutationObserver(dispatch);
  const expiry = setTimeout(() => {
    observer.disconnect();
    if (trigger.isConnected) trigger.setAttribute('data-crm-classic-fallback', '');
  }, 750);
  observer.observe(document.body, { childList: true, subtree: true });
  observer.observe(trigger, { attributes: true, attributeFilter: ['aria-expanded'] });
  if (!alreadyOpen) trigger.click();
  dispatch();
}

function scheduleRefresh() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(styleReports);
}

extensionApi.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes.enabled) return;
  enabled = changes.enabled.newValue ?? true;
  scheduleRefresh();
});

extensionApi.storage.local
  .get({ enabled: true })
  .then((setting) => {
    enabled = setting.enabled;
    scheduleRefresh();
  })
  .catch(() => {});

new MutationObserver(scheduleRefresh).observe(document.body, {
  childList: true,
  characterData: true,
  attributes: true,
  attributeFilter: ['aria-selected'],
  subtree: true,
});
window.addEventListener('popstate', scheduleRefresh);
window.navigation?.addEventListener('currententrychange', scheduleRefresh);

const bindings = new WeakMap();
function layoutClientRows(panel, title) {
  const orders = title === 'Заявки';
  panel.dataset.classicView = orders ? 'orders' : 'calls';
  for (const table of panel.querySelectorAll('table')) {
    const headers = [...table.querySelectorAll('thead tr:last-child th:not(.cc-files)')];
    const status = headers.findIndex((h) => h.textContent.trim() === 'Статус');
    table.classList.toggle(
      'cc-orders',
      orders && status === 1 && headers.length === 14 && headers[0].textContent.trim() === 'ID',
    );
    const triggers = table.querySelectorAll('tbody button[aria-haspopup="menu"][title="Действия"]');
    if (!triggers.length) continue;
    if (status >= 0 && !headers[status].nextElementSibling?.classList.contains('cc-files')) {
      const th = document.createElement('th');
      th.className = 'cc-files';
      th.setAttribute('aria-label', 'Вложения');
      headers[status].after(th);
    }
    for (const trigger of triggers) {
      const row = trigger.closest('tr');
      const cell = trigger.closest('td');
      if (!cell) continue;
      const previous = bindings.get(row);
      if (
        previous?.trigger === trigger &&
        previous.title === title &&
        previous.group.isConnected &&
        previous.files.isConnected
      )
        continue;
      row.querySelectorAll('.cc-group,.cc-files').forEach((el) => el.remove());
      const group = document.createElement('span');
      group.className = 'cc-group';
      const files = document.createElement(status >= 0 ? 'td' : 'span');
      files.className = 'cc-files';
      const make = (label) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        b.dataset.cc = label;
        b.addEventListener('click', (event) => {
          event.stopPropagation();
          if (orders && label === 'Изменить' && openOrderEditor(row)) return;
          setTimeout(() => runRowAction(trigger, label), 0);
        });
        return b;
      };
      files.append(make('Вложения'));
      if (status >= 0 && row.cells[status]) row.cells[status].after(files);
      else group.append(files);
      for (const label of orders ? ['Отказ', 'Изменить', 'Отчёт', 'Логи'] : ['Изменить'])
        group.append(make(label));
      cell.prepend(group);
      trigger.classList.add('cc-more');
      bindings.set(row, { trigger, title, group, files });
    }
  }
}

function compactCard(main, header, tabs, panel, title) {
  main.classList.add('cc-card');
  const search = header.querySelector('[data-classic-client-search]');
  if (search) {
    for (let n = search.parentElement; n && n !== header; n = n.parentElement) n.classList.add('cc-path');
  }
  if (!header.querySelector('.cc-tools')) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cc-tools';
    button.textContent = '⚙';
    button.title = 'Панель CRM, профиль и дополнительные действия';
    button.setAttribute('aria-expanded', 'false');
    button.onclick = () => button.setAttribute('aria-expanded', String(main.classList.toggle('cc-open')));
    header.append(button);
  }
  for (const t of panel.querySelectorAll('table')) {
    for (let n = t.parentElement; n && n !== panel; n = n.parentElement) n.classList.add('cc-wrap');
  }
}

let pendingApply;
const controlLabel = (el) =>
  (el.textContent.trim() || el.getAttribute('aria-label') || el.title || '').trim();
function reportApply() {
  const start = document.getElementById('qr-start-qf');
  for (
    let box = start?.parentElement || document.querySelector('main') || document.body;
    box;
    box = box.parentElement
  ) {
    const matches = [...box.querySelectorAll('button,[role="button"]')].filter(
      (el) =>
        controlLabel(el) === 'Применить' &&
        el.getClientRects().length &&
        !el.closest('dialog,[role="dialog"],[role="menu"],table,[role="grid"]'),
    );
    if (matches.length) return matches.length === 1 ? matches[0] : null;
    if (box.matches('main,body')) break;
  }
}
document.addEventListener(
  'click',
  (event) => {
    const button = event.target.closest?.('button,a,[role="button"]');
    if (!button || !enabled || location.pathname.replace(/\/$/, '') !== route) return;
    if (controlLabel(button) === 'Применить') {
      clearTimeout(pendingApply);
      return;
    }
    if (!button.closest('[data-crm-classic-reports]') || controlLabel(button) !== 'Взять') return;
    clearTimeout(pendingApply);
    const url = location.href;
    const started = performance.now();
    function refresh() {
      const elapsed = performance.now() - started;
      if (!enabled || location.href !== url || elapsed > 8000) return;
      if (document.querySelector('dialog[open],[role="dialog"][aria-modal="true"]')) return;
      const apply = reportApply();
      const busy = ':disabled,[aria-disabled="true"],[aria-busy="true"]';
      if (
        (button.isConnected &&
          (button.matches(busy) || (controlLabel(button) === 'Взять' && elapsed < 600))) ||
        !apply ||
        apply.matches(busy)
      ) {
        pendingApply = setTimeout(refresh, 75);
        return;
      }
      apply.click();
    }
    pendingApply = setTimeout(refresh, 50);
  },
  true,
);

function styleChats() {
  const receipt =
    /^(?:(.{1,110}?)\s*\|\s*)?(\d{1,2}:\d{2}\s*\/\s*(?:не\s+)?прочитано(?:\s+в\s+\d{1,2}:\d{2})?)$/i;
  const modal =
    'dialog,[role="dialog"],[aria-modal="true"],.modal-content,.modal,[class*="fixed"][class*="inset"]';
  const compact = (el) => el.textContent.replace(/\s+/g, ' ').trim();
  const found = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    if (!/прочитано/i.test(walker.currentNode.data)) continue;
    let meta = walker.currentNode.parentElement;
    if (!meta || meta.closest('table,script,style,textarea,[contenteditable=true]')) continue;
    for (let i = 0; i < 4 && meta && !receipt.test(compact(meta)); i++) meta = meta.parentElement;
    if (!meta || !receipt.test(compact(meta))) continue;
    while (
      meta.parentElement &&
      !compact(meta).includes('|') &&
      receipt.test(compact(meta.parentElement)) &&
      (compact(meta.parentElement) === compact(meta) || compact(meta.parentElement).includes('|'))
    )
      meta = meta.parentElement;
    if (found.has(meta)) continue;
    const match = compact(meta).match(receipt);
    let box = meta.parentElement;
    if (!box || box === document.body) continue;
    const dialog = box.closest(modal);
    let scroll = null;
    for (let p = box.parentElement; p && p !== document.body; p = p.parentElement) {
      if (/auto|scroll/.test(getComputedStyle(p).overflowY)) {
        scroll = p;
        break;
      }
      if (p === dialog) break;
    }
    if (!dialog && !scroll) continue;
    for (
      let i = 0;
      i < 3 && box.parentElement && box.parentElement !== scroll && box.parentElement !== dialog;
      i++
    ) {
      const s = getComputedStyle(box);
      if (
        parseFloat(s.borderRadius) > 0 ||
        s.backgroundColor !== 'rgba(0, 0, 0, 0)' ||
        box.parentElement.children.length > 1
      )
        break;
      box = box.parentElement;
    }
    if (box === dialog || box === scroll || (compact(box).match(/прочитано/gi) || []).length !== 1) continue;
    found.add(meta);
    const system = /\[Системное сообщение\]/i.test(box.textContent);
    const outgoing =
      !!match[1] || /justify-end|self-end|items-end/.test(box.className + ' ' + box.parentElement.className);
    box.dataset.ccBubble = system ? 'system' : outgoing ? 'out' : 'in';
    const name = match[1]?.trim() || '';
    const words = name.split(/\s+/);
    meta.dataset.ccSender =
      words.length === 3 && words.every((w) => /^[а-яё-]+$/i.test(w))
        ? words[0] + ' ' + words[1][0] + '. ' + words[2][0] + '.'
        : name;
    meta.dataset.ccReceipt = match[2];
    if (scroll) scroll.dataset.ccThread = '';
    if (dialog) {
      let card = scroll || box;
      while (card.parentElement && card !== dialog && card.parentElement !== dialog) {
        card = card.parentElement;
        if (
          parseFloat(getComputedStyle(card).borderRadius) > 0 &&
          card.getBoundingClientRect().width > 300 &&
          card.children.length > 1
        )
          break;
      }
      if (
        dialog.matches('dialog,.modal-content') ||
        (card.parentElement === dialog &&
          dialog.children.length > 1 &&
          getComputedStyle(dialog).position !== 'fixed')
      )
        card = dialog;
      if (card !== box && card !== document.body) card.dataset.ccChat = '';
    }
  }
  for (const meta of document.querySelectorAll('[data-cc-receipt]')) {
    if (!found.has(meta)) {
      const bubble = meta.closest('[data-cc-bubble]');
      if (bubble) delete bubble.dataset.ccBubble;
      delete meta.dataset.ccSender;
      delete meta.dataset.ccReceipt;
    }
  }
}

const editorEvents = new WeakSet();
function openOrderEditor(row) {
  const table = row.closest('table');
  if (!table || !row.isConnected) return false;
  const header = [...(table.tHead?.rows[table.tHead.rows.length - 1]?.cells || [])].find((h) =>
    /^(ID|#|№|Заявка|Номер заявки)$/i.test(h.textContent.trim()),
  );
  const number = row.cells[header?.cellIndex ?? 0];
  if (!number || !/^\s*#?\s*\d+\s*$/.test(number.textContent)) return false;
  const target =
    [...number.querySelectorAll('*')].reverse().find((el) => /\d/.test(el.textContent)) || number;
  const gesture = new MouseEvent('dblclick', {
    view: window,
    bubbles: true,
    cancelable: true,
    composed: true,
    detail: 2,
    button: 0,
  });
  editorEvents.add(gesture);
  target.dispatchEvent(gesture);
  return true;
}

function selectOrderNumber(event) {
  if (
    editorEvents.has(event) ||
    event.button !== 0 ||
    (event.detail < 2 && event.type !== 'dblclick') ||
    !root.hasAttribute('data-crm-classic')
  )
    return;
  const cell = event.target.closest?.('tbody td');
  if (!cell || !/^\s*#?\s*\d+\s*$/.test(cell.textContent)) return;
  const table = cell.closest('table');
  if (!table || !table.matches('.cc-orders,[data-crm-classic-reports],[data-classic-view="orders"] table'))
    return;
  const header = table.tHead?.rows[table.tHead.rows.length - 1]?.cells[cell.cellIndex];
  if (
    !/^(ID|#|№|Заявка|Номер заявки)$/i.test(header?.textContent.trim() || '') &&
    !(cell.cellIndex === 0 && table.matches('.cc-orders'))
  )
    return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let first = true;
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const digits = node.data.match(/\d+/);
    if (!digits) continue;
    if (first) range.setStart(node, digits.index);
    range.setEnd(node, digits.index + digits[0].length);
    first = false;
  }
  if (!first) {
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }
}
for (const type of ['click', 'dblclick']) window.addEventListener(type, selectOrderNumber, true);

function hideOrderNotes() {
  const hidden = new Set(document.querySelectorAll('[data-cc-note-copy]'));
  function hide(el) {
    hidden.delete(el);
    el.setAttribute('data-cc-note-copy', '');
  }
  if (enabled) {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      if (!/^\s*Заметка\s*:?\s*$/i.test(walker.currentNode.data)) continue;
      const title = walker.currentNode.parentElement;
      if (!title || title.closest('table,textarea,button,script,[data-cc-bubble],[contenteditable=true]'))
        continue;
      let scope = title.parentElement;
      while (scope && scope !== document.body) {
        const content = scope.textContent;
        if (
          /Примечание/i.test(content) &&
          /Дата назначения|Сохранить заявку|Редактирование заявки|Первая дата|Заявка\s*№/i.test(content)
        )
          break;
        if (scope.matches('dialog,[role=dialog],main')) {
          scope = null;
          break;
        }
        scope = scope.parentElement;
      }
      if (!scope || scope === document.body) continue;
      const controls = 'button,a,input,select,textarea:not([readonly]),[contenteditable=true],[role=button]';
      const safe = (el) =>
        el &&
        el !== scope &&
        !el.matches(controls) &&
        !el.querySelector(controls) &&
        !/Примечание|Дата назначения|Редактирование|Сохранить заявку/i.test(el.textContent);
      let label = title;
      while (
        label.parentElement !== scope &&
        label.parentElement.children.length === 1 &&
        label.parentElement.textContent.trim() === label.textContent.trim()
      )
        label = label.parentElement;
      const box = label.parentElement;
      if (safe(box) && box.firstElementChild === label && box.children.length <= 2) {
        hide(box);
      } else if (safe(label)) {
        const value = label.nextElementSibling;
        if (safe(value) && !value.matches('hr,h1,h2,h3,h4,legend,label')) hide(value);
        hide(label);
      }
    }
  }
  for (const old of hidden) old.removeAttribute('data-cc-note-copy');
}
