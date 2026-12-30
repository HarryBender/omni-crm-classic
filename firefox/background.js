function formatNotice(r) {
  return [
    '🔔 Новая заявка №' + r.id,
    r.type,
    'Город — ' + r.city,
    'Акк — ' + (r.yellow ? '🟡 ' : '') + r.ad,
    'Мастер — ' + r.master,
    'Время — ' + r.time,
  ].join('\n');
}

const db = browser.storage.local;
let queue = Promise.resolve();
function enqueue(job) {
  queue = queue.then(job).catch(async (e) => {
    const tgStatus = e.message.startsWith('Telegram ')
      ? e.message
      : 'Telegram недоступен. Проверьте соединение и доступ к API.';
    await db.set({ tgStatus });
    return tgStatus;
  });
  return queue;
}
async function api(token, method, payload) {
  const { optional } =
    browser.runtime.getManifest().browser_specific_settings.gecko.data_collection_permissions;
  if (!(await browser.permissions.contains({ data_collection: optional }))) {
    throw Error('Telegram · разрешите передачу данных в настройках расширения');
  }
  const res = await fetch('https://api.telegram.org/bot' + token + '/' + method, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    redirect: 'error',
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(14000),
  });
  const data = await res.json();
  if (!data.ok) {
    if (
      (method === 'sendMessage' && data.error_code === 403) ||
      (method === 'getChat' && [400, 403].includes(data.error_code))
    )
      return false;
    throw Error(
      'Telegram ' +
        data.error_code +
        (data.error_code === 409
          ? ' · бот занят другим приложением или webhook'
          : ' · проверьте настройки бота'),
    );
  }
  return data.result;
}
async function current(config) {
  const { telegram: c } = await db.get('telegram');
  return c?.broadcast && c.token === config.token && c.active && c.revision === config.revision;
}
async function sync(c) {
  const bot = c.token.split(':')[0];
  let { subscribers: s } = await db.get('subscribers');
  if (s?.bot !== bot || !s.bindings) s = { bot, ids: [], bindings: {}, offset: 0 };
  const allowed = new Set(c.tags);
  s.ids = s.ids.filter((id) => [...allowed].some((tag) => s.bindings[tag] === id));
  const ids = new Set(s.ids);
  for (let page = 0; page < 10; page++) {
    const updates = await api(c.token, 'getUpdates', {
      offset: s.offset,
      timeout: 0,
      limit: 100,
      allowed_updates: ['message', 'my_chat_member'],
    });
    for (const u of updates) {
      s.offset = u.update_id + 1;
      const m = u.message,
        chat = m?.chat || u.my_chat_member?.chat;
      if (chat?.type !== 'private') continue;
      const command = m?.text?.split(/[\s@]/)[0].toLowerCase();
      if (command === '/start' && m.from?.id === chat.id && !m.from.is_bot) {
        const tag = '@' + (m.from.username || '').toLowerCase();
        if (allowed.has(tag) && (!s.bindings[tag] || s.bindings[tag] === chat.id)) {
          s.bindings[tag] = chat.id;
          ids.add(chat.id);
        }
      }
      if (command === '/stop' || u.my_chat_member?.new_chat_member.status === 'kicked') ids.delete(chat.id);
    }
    if (!(await current(c))) throw Error('Telegram выключен или токен изменился');
    s.ids = [...ids];
    await db.set({ subscribers: s });
    if (updates.length < 100) return s;
  }
  throw Error('Telegram · продолжается обработка подписок');
}
async function broadcast(rows, test = false) {
  const { telegram: c, tgSeen = [], progress = {} } = await db.get(['telegram', 'tgSeen', 'progress']);
  if (!c?.active || !c.broadcast || !c.token || !c.tags?.length || !c.revision)
    return test ? 'Включите рассылку и сохраните настройки' : [];
  const s = await sync(c);
  if (!rows) return;
  if (test && !s.ids.length) return 'Нет подписчиков. Нажмите Старт в личке бота.';
  const seen = new Set(tgSeen),
    done = [];
  for (const row of rows) {
    if (!test && (seen.has(row.id) || (c.mode === 'take' && !row.take))) {
      done.push(row.id);
      continue;
    }
    const text = test ? '✅ Omni CRM · тест уведомлений' : formatNotice(row);
    const key = s.bot + '-' + row.id;
    const sent = new Set(test ? [] : progress[key]);
    for (const id of [...s.ids]) {
      if (sent.has(id)) continue;
      if (!(await current(c))) return test ? 'Остановлено' : done;
      const chat = await api(c.token, 'getChat', { chat_id: id });
      const tag = '@' + (chat.username || '').toLowerCase();
      if (chat.type !== 'private' || chat.id !== id || !c.tags.includes(tag) || s.bindings[tag] !== id) {
        s.ids = s.ids.filter((x) => x !== id);
        await db.set({ subscribers: s });
        continue;
      }
      if (!(await current(c))) return test ? 'Остановлено' : done;
      const ok = await api(c.token, 'sendMessage', {
        chat_id: id,
        text,
        link_preview_options: { is_disabled: true },
      });
      if (!ok) {
        s.ids = s.ids.filter((x) => x !== id);
        await db.set({ subscribers: s });
        continue;
      }
      sent.add(id);
      if (!test) {
        progress[key] = [...sent];
        await db.set({ progress });
      }
      if (s.ids.length > 1) await new Promise((r) => setTimeout(r, 60));
    }
    if (test) return 'Тестовых сообщений отправлено: ' + sent.size;
    delete progress[key];
    seen.add(row.id);
    done.push(row.id);
    await db.set({
      progress,
      tgSeen: [...seen].slice(-3000),
      tgStatus: sent.size
        ? 'Заявка №' + row.id + ' · доставлено: ' + sent.size
        : 'Нет подписчиков · нажмите Старт у бота',
    });
    if (rows.length > 1 && sent.size) await new Promise((r) => setTimeout(r, 1100));
  }
  return done;
}
browser.runtime.onMessage.addListener((msg, sender) => {
  if (msg?.testBot && sender.url === browser.runtime.getURL('popup.html'))
    return enqueue(() => broadcast([{ id: 'test' }], true));
  if (
    Array.isArray(msg?.orders) &&
    sender.tab &&
    /^https:\/\/crm\.asy\.dev\/orders\/quality-reports\/?(?:[?#]|$)/.test(sender.url)
  )
    return enqueue(() => broadcast(msg.orders)).then((x) => (Array.isArray(x) ? x : []));
});
function poll() {
  enqueue(() => broadcast(null));
}
browser.alarms.onAlarm.addListener((a) => {
  if (a.name === 'subscriptions') poll();
});
browser.storage.onChanged.addListener((ch) => {
  if (ch.telegram) poll();
});
browser.runtime.onStartup.addListener(poll);
browser.alarms.create('subscriptions', { periodInMinutes: 1 });

(() => {
  const api = globalThis.browser || chrome;
  api.runtime.onMessage.addListener((message, sender) => {
    if (sender.id === api.runtime.id && message?.type === 'ccDesignTab') {
      api.tabs.create({ url: api.runtime.getURL('design.html') });
    }
  });
})();
