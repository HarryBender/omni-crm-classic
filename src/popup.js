const toggle = document.querySelector('#enabled');
const status = document.querySelector('#status');

async function loadSetting() {
  try {
    const { enabled } = await extensionApi.storage.local.get({ enabled: true });
    toggle.checked = enabled;
    toggle.disabled = false;
  } catch {
    status.textContent = 'Не удалось прочитать настройку';
  }
}

toggle.addEventListener('change', async () => {
  toggle.disabled = true;
  try {
    await extensionApi.storage.local.set({ enabled: toggle.checked });
    status.textContent = 'Отчёты ОКК и клиенты';
  } catch {
    toggle.checked = !toggle.checked;
    status.textContent = 'Не удалось сохранить настройку';
  } finally {
    toggle.disabled = false;
  }
});

loadSetting();
const field = (id) => document.getElementById(id);
async function readForm() {
  const { telegram: c = {}, tgStatus = '' } = await extensionApi.storage.local.get(['telegram', 'tgStatus']);
  field('active').checked = !!c.active && !!c.broadcast && !!c.tags?.length;
  field('tags').value = (c.tags || []).join(', ');
  field('ads').value = ((await extensionApi.storage.local.get('ads')).ads || []).join('\n');
  showCount();
  field('token').value = '';
  field('token').placeholder = c.token ? 'Токен сохранён · введите для замены' : 'Токен бота';
  field('mode').value = c.mode || 'all';
  field('interval').value = c.interval || 0;
  field('result').textContent = tgStatus;
}
async function submitSettings(test) {
  const { telegram: old = {} } = await extensionApi.storage.local.get('telegram');
  const tags = [
    ...new Set(
      field('tags')
        .value.toLowerCase()
        .split(/[\s,;]+/)
        .filter(Boolean)
        .map((t) => '@' + t.replace(/^@/, '')),
    ),
  ];
  if (tags.some((t) => !/^@[a-z0-9_]{1,32}$/.test(t)) || (!tags.length && field('active').checked)) {
    field('result').textContent = 'Укажите разрешённые @теги через запятую';
    return;
  }
  const ads = [
    ...new Set(
      field('ads')
        .value.split(/\r?\n/)
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  ];
  const c = {
    tags,
    revision: crypto.randomUUID(),
    active: field('active').checked,
    broadcast: true,
    token: field('token').value.trim() || old.token,
    mode: field('mode').value,
    interval: Number(field('interval').value),
  };
  if ((test || c.active) && !/^\d+:[\w-]{15,}$/.test(c.token || '')) {
    field('result').textContent = 'Проверьте токен';
    return;
  }
  if (test) {
    if (
      c.token !== old.token ||
      !old.active ||
      !c.active ||
      tags.join() !== old.tags?.join() ||
      !old.broadcast
    ) {
      field('result').textContent = 'Сначала сохраните настройки';
      return;
    }
    field('result').textContent = 'Отправка…';
    field('result').textContent = await extensionApi.runtime.sendMessage({ testBot: c });
  } else {
    await extensionApi.storage.local.set({
      telegram: c,
      ads,
      tgStatus: c.active ? 'Включено · отсчёт с текущего списка' : 'Уведомления выключены',
    });
    await readForm();
  }
}
field('settings').onsubmit = (e) => {
  e.preventDefault();
  saveWithConsent().catch(() => {
    field('result').textContent = 'Не удалось сохранить настройки. Проверьте разрешения.';
  });
};
field('test').onclick = () => submitSettings(true);
field('clear').onclick = async () => {
  await extensionApi.storage.local.remove(['telegram', 'tgStatus', 'tgSeen', 'subscribers', 'progress']);
  await readForm();
};
readForm();
for (const key of ['snow', 'fest']) {
  extensionApi.storage.local.get(key).then((x) => (field(key).checked = !!x[key]));
  const label = field(key).parentElement;
  label.prepend(seasonalIcon(key));
  label.append(field(key));
  label.style.cssText = 'display:flex;align-items:center;gap:7px;height:30px';
  field(key).style.marginLeft = 'auto';
  field(key).onchange = () => extensionApi.storage.local.set({ [key]: field(key).checked });
}

async function showCount() {
  const { telegram: c, subscribers: s } = await extensionApi.storage.local.get(['telegram', 'subscribers']);
  field('count').textContent =
    'Подписчиков: ' +
    (s?.bindings && s.bot === c?.token?.split(':')[0]
      ? s.ids.filter((id) => c.tags?.some((t) => s.bindings[t] === id)).length
      : 0);
}
extensionApi.storage.onChanged.addListener((ch) => {
  if (ch.subscribers) showCount();
  if (ch.tgStatus) field('result').textContent = ch.tgStatus.newValue || '';
});

async function saveWithConsent() {
  const policy =
    extensionApi.runtime.getManifest().browser_specific_settings?.gecko?.data_collection_permissions;
  if (policy && field('active').checked) {
    const allowed = await extensionApi.permissions.request({ data_collection: policy.optional });
    if (!allowed) {
      field('result').textContent = 'Без разрешения Firefox отправка в Telegram недоступна.';
      return;
    }
  }
  await submitSettings(false);
}
