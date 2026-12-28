(() => {
  const opts = { snow: false, fest: false },
    canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText =
    'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483646;background:transparent';
  const ctx = canvas.getContext('2d'),
    lights = ['#ff5265', '#ffd353', '#51e4a4', '#70bcff', '#f493ff'];
  let w,
    h,
    flakes = [],
    frame,
    prev = 0;
  function resize() {
    w = innerWidth;
    h = innerHeight;
    const scale = Math.min(devicePixelRatio, 1.5);
    canvas.width = w * scale;
    canvas.height = h * scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    flakes = Array.from({ length: Math.min(140, Math.ceil((w * h) / 19000)) }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 2 + Math.random() * 4,
      v: 13 + Math.random() * 23,
      a: Math.random() * 6.28,
    }));
  }
  function lamp(x, y, r, color, t) {
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowBlur = 9;
    ctx.shadowColor = color;
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.83 + 0.17 * Math.sin(t * 2 + x);
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 1.25, 0, 0, 7);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff9';
    ctx.beginPath();
    ctx.arc(-r * 0.22, -r * 0.4, r * 0.3, 0, 7);
    ctx.fill();
    ctx.restore();
  }
  function festive(t) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, 12);
    ctx.clip();
    ctx.scale(1, 0.45);
    const spans = Math.max(2, Math.round(w / 212)),
      step = w / spans;
    ctx.strokeStyle = '#184336';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let i = 0; i < spans; i++) ctx.quadraticCurveTo((i + 0.5) * step, 29, (i + 1) * step, 0);
    ctx.stroke();
    for (let i = 0; i < spans * 8; i++) {
      const u = ((i % 8) + 0.5) / 8,
        x = ((i + 0.5) * step) / 8,
        y = 58 * u * (1 - u);
      ctx.fillStyle = '#173c32';
      ctx.fillRect(x - 2, y, 4, 5);
      lamp(x, y + 7, 3.2, lights[i % 5], t);
    }
    ctx.save();
    ctx.restore();
    ctx.translate(8, h - 8);
    const s = Math.min(1, (w * 0.046) / 106, (h * 0.2) / 152);
    ctx.scale(s, s);
    ctx.translate(53, -150);
    ctx.fillStyle = '#885034';
    ctx.fillRect(-8, 121, 16, 28);
    for (let j = 3; j >= 0; j--) {
      const top = 12 + j * 23,
        b = top + 47 + j * 3,
        r = 22 + j * 10;
      ctx.beginPath();
      ctx.moveTo(0, top);
      ctx.quadraticCurveTo(-r * 0.45, b - 14, -r, b);
      for (let i = 0; i < 6; i++)
        ctx.quadraticCurveTo(-r + ((i + 0.5) * r) / 3, b + 9, -r + ((i + 1) * r) / 3, b);
      ctx.quadraticCurveTo(r * 0.45, b - 14, 0, top);
      const g = ctx.createLinearGradient(-r, 0, r, 0);
      g.addColorStop(0, '#13634e');
      g.addColorStop(0.45, '#21a46b');
      g.addColorStop(1, '#064c43');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = '#c1f5df';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    for (let j = 0; j < 4; j++) {
      const r = 11 + j * 9,
        y = 37 + 27 * j;
      ctx.beginPath();
      ctx.moveTo(-r, y);
      ctx.quadraticCurveTo(0, y + 18, r, y - 3);
      ctx.strokeStyle = '#ffdc78';
      ctx.stroke();
      for (let k = 0; k <= j + 2; k++) {
        const a = k / (j + 2);
        lamp((2 * a - 1) * r, y + 36 * a * (1 - a) - 3 * a * a, 3.1, lights[(j + k) % 5], t);
      }
    }
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      let a = (i * Math.PI) / 5,
        r = i % 2 ? 5 : 12;
      ctx.lineTo(Math.sin(a) * r, 11 - Math.cos(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = '#ffdc56';
    ctx.shadowColor = '#ffbf28';
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.restore();
  }
  function paint(now) {
    frame = requestAnimationFrame(paint);
    if (now - prev < (opts.snow ? 33 : 95)) return;
    const dt = Math.min(0.12, (now - prev) / 1000),
      t = now / 1000;
    prev = now;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 50, w, h);
    ctx.clip();
    if (opts.snow)
      for (const f of flakes) {
        f.y += dt * f.v;
        f.x += dt * 10 * Math.sin(t * 0.7 + f.a);
        if (f.y > h + 8) {
          f.y = -8;
          f.x = Math.random() * w;
        }
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.a + t * 0.25);
        ctx.strokeStyle = 'rgba(220,243,255,.69)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          ctx.rotate(Math.PI / 3);
          ctx.moveTo(0, 0);
          ctx.lineTo(0, f.r);
          ctx.moveTo(-f.r * 0.25, f.r * 0.8);
          ctx.lineTo(0, f.r * 0.55);
          ctx.lineTo(f.r * 0.25, f.r * 0.8);
        }
        ctx.stroke();
        ctx.restore();
      }
    ctx.restore();
    if (opts.fest) festive(t);
  }
  function update() {
    cancelAnimationFrame(frame);
    if (opts.snow || opts.fest) {
      if (!canvas.isConnected) {
        document.body.append(canvas);
        resize();
      }
      frame = requestAnimationFrame(paint);
    } else canvas.remove();
    for (const el of document.querySelectorAll('input[data-cc-winter]'))
      el.checked = opts[el.dataset.ccWinter];
  }
  function menu() {
    const nodes = document.querySelectorAll('label,[role=switch],[role=menuitemcheckbox],button,span,p');
    const rain = [...nodes].find((n) => /^дождь$/i.test(n.textContent.trim()));
    if (!rain) return;
    let panel = rain.parentElement;
    for (let i = 0; i < 5 && panel && panel !== document.body; i++, panel = panel.parentElement) {
      if (panel.textContent.length > 900) return;
      if (!/т[её]мн.{0,10}тем|тем.{0,10}т[её]мн/i.test(panel.textContent)) continue;
      if (panel.querySelector('[data-cc-winter]')) return;
      const group = document.createElement('div');
      group.style.cssText = 'display:contents';
      group.onclick = (e) => e.stopPropagation();
      for (const [key, text] of [
        ['snow', 'Снег'],
        ['fest', 'Хэппи ню э'],
      ]) {
        const label = document.createElement('label'),
          input = document.createElement('input');
        input.type = 'checkbox';
        input.dataset.ccWinter = key;
        input.checked = opts[key];
        input.onchange = () => browser.storage.local.set({ [key]: input.checked });
        label.style.cssText = 'display:flex;align-items:center;gap:8px;cursor:pointer';
        const ref = rain.closest('label') || rain;
        const native = panel.querySelector('input[type=checkbox]');
        const style = getComputedStyle(rain);
        label.style.cssText =
          'display:flex;align-items:center;gap:7px;cursor:pointer;width:100%;box-sizing:border-box;padding:0 3px;height:30px';
        label.style.font = style.font || '12px inherit';
        label.style.color = style.color;
        if (native) {
          const r = ref.getBoundingClientRect(),
            p = panel.getBoundingClientRect(),
            c = native.getBoundingClientRect();
          label.style.paddingRight = Math.max(0, p.right - c.right) + 'px';
          label.style.paddingLeft = Math.max(0, r.left - p.left) + 'px';
          label.style.height = Math.max(20, r.height) + 'px';
          input.className = native.className;
        }
        input.style.cssText = 'margin:0 0 0 auto;width:14px;height:14px;cursor:pointer';
        label.append(seasonalIcon(key), text, input);
        group.append(label);
      }
      panel.append(group);
      return;
    }
  }
  let timer;
  document.addEventListener(
    'click',
    () => {
      clearTimeout(timer);
      timer = setTimeout(menu, 200);
    },
    true,
  );
  window.addEventListener('resize', () => {
    if (canvas.isConnected) resize();
  });
  browser.storage.local.get(opts).then((x) => {
    Object.assign(opts, x);
    update();
    menu();
  });
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || (!changes.snow && !changes.fest)) return;
    for (const k of Object.keys(opts)) if (changes[k]) opts[k] = !!changes[k].newValue;
    update();
  });
})();
