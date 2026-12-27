// ===================================================================
//  BẢN THỬ "KIỂU APPLE" (chỉ bật khi mở link có ?apple, tắt bằng ?apple=0)
//  Theo skill apple-design (emilkowalski): chuyển động lò xo (spring) bắt đầu từ
//  vị trí hiện tại, giữ vận tốc ngón tay, kéo 1:1, ném theo quán tính, ngắt được
//  bất cứ lúc nào; phản hồi ngay khi chạm xuống; giảm chuyển động khi máy yêu cầu.
//  Không đổi dữ liệu hay logic của app: chỉ thêm lớp chuyển động lên giao diện cũ.
// ===================================================================
const $ = s => document.querySelector(s);
const RM = matchMedia('(prefers-reduced-motion: reduce)');
const reduce = () => RM.matches;

/* ---------- Lò xo (spring) ----------
   response = chu kỳ dao động (giây, nhỏ = nhanh), damping = 1: không nảy, < 1: nảy nhẹ.
   Bắt đầu từ giá trị và vận tốc hiện tại -> ngắt giữa chừng vẫn mượt. */
function spring({ from, to, v = 0, response = 0.4, damping = 1, eps = 0.5, onUpdate, onDone, until }) {
  const k = (2 * Math.PI / response) ** 2, c = 4 * Math.PI * damping / response;
  let x = from, vel = v, last = performance.now(), raf = 0, done = false;
  const step = now => {
    const dt = Math.min(0.064, (now - last) / 1000); last = now;
    const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
    for (let i = 0; i < n; i++) { vel += (-k * (x - to) - c * vel) * h; x += vel * h; }
    const rest = Math.abs(x - to) < eps && Math.abs(vel) < eps * 10;
    if (rest) x = to;
    onUpdate(x);
    if (rest || (until && until(x))) { done = true; if (onDone) onDone(); return; }
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return { stop() { cancelAnimationFrame(raf); done = true; }, get v() { return done ? 0 : vel; }, get done() { return done; } };
}
// Đổi một lò xo thành đường cong CSS linear() để dùng cho transition thường (toast, hộp hỏi…)
function springCss(response = 0.4, damping = 1) {
  const k = (2 * Math.PI / response) ** 2, c = 4 * Math.PI * damping / response, pts = [];
  let x = 0, v = 0, t = 0; const h = 1 / 600;
  while (t < 2) { for (let i = 0; i < 10; i++) { v += (-k * (x - 1) - c * v) * h; x += v * h; } t += 10 * h; pts.push(x); if (Math.abs(1 - x) < 0.001 && Math.abs(v) < 0.01) break; }
  const step = Math.max(1, Math.round(pts.length / 40));
  const list = ['0', ...pts.filter((_, i) => i % step === 0).map(p => p.toFixed(4)), '1'];
  return { easing: `linear(${list.join(', ')})`, ms: Math.round(t * 1000) };
}
// Theo dõi vận tốc ngón tay (px/giây) trong 100ms cuối
function tracker() {
  const s = [];
  return {
    add(p) { const t = performance.now(); s.push([p, t]); while (s.length > 2 && t - s[0][1] > 100) s.shift(); },
    v() { if (s.length < 2) return 0; const [p0, t0] = s[0], [p1, t1] = s[s.length - 1]; if (performance.now() - t1 > 60) return 0; return t1 > t0 ? (p1 - p0) / ((t1 - t0) / 1000) : 0; }
  };
}
// Ném theo quán tính: điểm dừng dự kiến nếu thả tay (công thức giảm tốc của UIScrollView)
const project = (v, rate = 0.998) => (v / 1000) * rate / (1 - rate);
// Kéo quá mép: càng kéo càng nặng (rubber-banding)
const rubber = (x, d, c = 0.55) => (1 - 1 / (x * c / d + 1)) * d;

const ease = springCss(0.42, 1), easeBounce = springCss(0.45, 0.82);
document.documentElement.style.setProperty('--ap-spring', ease.easing);
document.documentElement.style.setProperty('--ap-spring-ms', ease.ms + 'ms');
document.documentElement.style.setProperty('--ap-bounce', easeBounce.easing);
document.documentElement.style.setProperty('--ap-bounce-ms', easeBounce.ms + 'ms');
document.documentElement.classList.add('apple');

const DP = HTMLDialogElement.prototype, realOpen = d => Object.getOwnPropertyDescriptor(DP, 'open').get.call(d);

/* ======================= 1. Bảng trượt: lò xo + vuốt xuống để đóng ======================= */
(() => {
  const S = $('#sheet');
  let y = 0, H = 1, anim = null, closing = false, drag = null;
  const setY = v => { y = v; S.style.transform = `translate3d(0,${v}px,0)`; S.style.setProperty('--ap-nen', Math.max(0, Math.min(1, 1 - v / H)).toFixed(3)); };
  Object.defineProperty(S, 'open', { configurable: true, get: () => realOpen(S) && !closing });
  const toRest = v => {
    if (anim) anim.stop();
    // ném mạnh rồi thả -> nảy nhẹ; còn lại không nảy
    anim = spring({ from: y, to: 0, v, response: 0.42, damping: Math.abs(v) > 500 ? 0.82 : 1, onUpdate: setY });
  };
  const finish = () => { closing = false; if (anim) anim.stop(); anim = null; DP.close.call(S); S.style.transform = ''; S.style.opacity = ''; y = 0; };
  const dismiss = v => {
    closing = true; if (anim) anim.stop();
    if (reduce()) { S.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180 }).onfinish = () => { if (closing) finish(); }; return; }
    H = S.offsetHeight;
    anim = spring({ from: y, to: H + 60, v: Math.max(v, 0), response: 0.36, damping: 1, onUpdate: setY, until: x => x >= H, onDone: () => { if (closing) finish(); } });
  };
  S.showModal = function () {
    if (realOpen(S)) { if (closing) { closing = false; S.getAnimations().forEach(a => a.cancel()); S.style.opacity = ''; toRest(anim ? anim.v : 0); } return; }
    DP.showModal.call(S); H = S.offsetHeight || 1;
    if (reduce()) { setY(0); S.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 }); return; }
    setY(H); toRest(0);
  };
  S.close = function () { if (realOpen(S) && !closing) dismiss(anim ? anim.v : 0); };
  // Người dùng muốn đóng: app.js chặn lại khi đang nhập dở để hỏi trước
  const choDong = () => S.dispatchEvent(new CustomEvent('xindong', { cancelable: true }));
  S.addEventListener('cancel', e => { if (e.target !== S) return; e.preventDefault(); if (choDong()) S.close(); }); // phím Esc

  const start = py => { if (anim) anim.stop(); anim = null; H = S.offsetHeight || 1; drag = { y0: py, base: y, t: tracker() }; drag.t.add(y); S.classList.add('ap-keo'); };
  const move = py => {
    const raw = drag.base + py - drag.y0;
    const v = raw < 0 ? -rubber(-raw, 120) : raw; // kéo lên: cưỡng lại dần, không dừng cứng
    setY(v); drag.t.add(v);
  };
  const end = () => {
    if (!drag) return; const v = drag.t.v(); drag = null; S.classList.remove('ap-keo');
    if (y + project(v) > H * 0.5 && v > -100) { if (choDong()) dismiss(v); else toRest(0); } else toRest(v);
  };
  // Cảm ứng: kéo ở thanh kéo / tiêu đề, hoặc kéo xuống khi nội dung đang ở đầu
  let t0 = null;
  S.addEventListener('touchstart', e => {
    if (closing || e.touches.length > 1) { t0 = null; return; }
    const tc = e.touches[0];
    t0 = { x: tc.clientX, y: tc.clientY, head: !!e.target.closest('.sheet-keo, .sheet-dau'), top: S.scrollTop <= 0, on: false, off: false };
    if (anim && !anim.done) { start(tc.clientY); t0.on = true; } // chạm vào lúc đang chạy -> bắt lấy ngay
  }, { passive: true });
  S.addEventListener('touchmove', e => {
    if (!t0 || t0.off) return; const tc = e.touches[0], dx = tc.clientX - t0.x, dy = tc.clientY - t0.y;
    if (!t0.on) {
      if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
      if (Math.abs(dy) > Math.abs(dx) && (t0.head || (dy > 0 && t0.top && S.scrollTop <= 0))) { t0.on = true; start(t0.y); }
      else { t0.off = true; return; }
    }
    e.preventDefault(); move(tc.clientY);
  }, { passive: false });
  const tEnd = () => { if (t0 && t0.on) end(); t0 = null; };
  S.addEventListener('touchend', tEnd); S.addEventListener('touchcancel', tEnd);
  // Chuột: kéo ở thanh kéo / tiêu đề
  S.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button || !e.target.closest('.sheet-keo, .sheet-dau') || e.target.closest('button, input, select, textarea, a')) return;
    S.setPointerCapture(e.pointerId); start(e.clientY);
    const mv = ev => move(ev.clientY), up = () => { S.removeEventListener('pointermove', mv); S.removeEventListener('pointerup', up); end(); };
    S.addEventListener('pointermove', mv); S.addEventListener('pointerup', up);
  });
})();

/* ======================= 2. Hộp hỏi (Đồng ý / Huỷ): hiện bằng lò xo, tắt bằng mờ dần ======================= */
(() => {
  const D = $('#dlg'); let closing = null;
  Object.defineProperty(D, 'open', { configurable: true, get: () => realOpen(D) && !closing });
  D.showModal = function () {
    if (closing) { closing.cancel(); closing = null; }
    if (!realOpen(D)) DP.showModal.call(D);
    if (!reduce()) D.animate([{ transform: 'scale(1.12)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: ease.ms, easing: ease.easing });
    else D.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
  };
  D.close = function () {
    if (!realOpen(D) || closing) return;
    closing = D.animate([{ opacity: 1 }, { opacity: 0, transform: reduce() ? 'none' : 'scale(.96)' }], { duration: 160, easing: 'ease-out' });
    closing.onfinish = () => { closing = null; DP.close.call(D); };
  };
})();

/* ======================= 3. Phản hồi ngay khi chạm xuống (không chờ nhấc tay) ======================= */
(() => {
  const SEL = 'button, a, .dong, label.chip, td.c, .cal .d';
  let el = null, x0 = 0, y0 = 0;
  const off = () => { if (el) el.classList.remove('ap-nhan'); el = null; };
  document.addEventListener('pointerdown', e => {
    const t = e.target.closest(SEL); if (!t || t.disabled) return;
    off(); el = t; x0 = e.clientX; y0 = e.clientY; t.classList.add('ap-nhan');
  }, { passive: true, capture: true });
  document.addEventListener('pointermove', e => { if (el && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) off(); }, { passive: true, capture: true });
  ['pointerup', 'pointercancel', 'scroll', 'dragstart'].forEach(n => document.addEventListener(n, off, { passive: true, capture: true }));
})();

/* ======================= 4. Thanh dưới: viên kính trượt theo lò xo + rê ngón tay để chọn ======================= */
(() => {
  const nav = $('#nav');
  const lens = document.createElement('i'); lens.className = 'ap-kinh'; lens.setAttribute('aria-hidden', 'true'); nav.prepend(lens);
  const links = () => [...nav.querySelectorAll('a')].filter(a => !a.hidden);
  let x = 0, w = 0, ax = null, aw = null, scrub = null, eat = false;
  const draw = () => { lens.style.transform = `translate3d(${x}px,0,0)`; lens.style.width = w + 'px'; };
  const target = a => ({ x: a.offsetLeft, w: a.offsetWidth, top: a.offsetTop, h: a.offsetHeight });
  const go = (tx, tw, v = 0) => {
    if (ax) ax.stop(); if (aw) aw.stop();
    if (reduce()) { x = tx; w = tw; draw(); lens.animate([{ opacity: 0.3 }, { opacity: 1 }], { duration: 180 }); return; }
    ax = spring({ from: x, to: tx, v, response: 0.42, damping: 0.8, eps: 0.2, onUpdate: val => { x = val; draw(); } });
    aw = spring({ from: w, to: tw, response: 0.42, damping: 1, eps: 0.2, onUpdate: val => { w = val; draw(); } });
  };
  const sync = (animate = true) => {
    if (nav.hidden || scrub) return; const a = nav.querySelector('a.on:not([hidden])');
    if (!a) { lens.style.opacity = '0'; return; }
    const r = target(a); lens.style.top = r.top + 'px'; lens.style.height = r.h + 'px';
    if (!animate || lens.style.opacity === '0' || !w) { lens.style.opacity = '1'; if (ax) ax.stop(); if (aw) aw.stop(); x = r.x; w = r.w; draw(); return; }
    if (Math.abs(r.x - x) > 0.5 || Math.abs(r.w - w) > 0.5) go(r.x, r.w);
  };
  new MutationObserver(() => requestAnimationFrame(() => sync())).observe(nav, { subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
  addEventListener('resize', () => sync(false));
  lens.style.opacity = '0'; requestAnimationFrame(() => sync(false));

  // Rê ngón tay dọc thanh dưới: viên kính đi theo 1:1, thả tay thì trôi theo quán tính tới tab gần nhất
  const nearest = cx => { let best = null, d = 1e9; for (const a of links()) { const r = target(a), dd = Math.abs(r.x + r.w / 2 - cx); if (dd < d) { d = dd; best = a; } } return best; };
  nav.addEventListener('pointerdown', e => {
    if (e.button) return; const a = e.target.closest('a'); if (!a) return;
    scrub = { x0: e.clientX, base: x, on: false, t: tracker(), id: e.pointerId };
  });
  nav.addEventListener('pointermove', e => {
    if (!scrub || e.pointerId !== scrub.id) return; const dx = e.clientX - scrub.x0;
    if (!scrub.on) { if (Math.abs(dx) < 8) return; scrub.on = true; nav.setPointerCapture(e.pointerId); if (ax) ax.stop(); if (aw) aw.stop(); scrub.base = x; scrub.x0 = e.clientX; nav.classList.add('ap-re'); return; }
    const ls = links(), r0 = target(ls[0]), r1 = target(ls[ls.length - 1]);
    let nx = scrub.base + dx; // quá hai đầu: kéo nặng dần
    if (nx < r0.x) nx = r0.x - rubber(r0.x - nx, 60); else if (nx > r1.x) nx = r1.x + rubber(nx - r1.x, 60);
    x = nx; const a = nearest(x + w / 2); if (a) { w += (target(a).w - w) * 0.25; nav.querySelectorAll('a').forEach(l => l.classList.toggle('ap-duoi', l === a)); }
    draw(); scrub.t.add(x);
  });
  const up = e => {
    if (!scrub || e.pointerId !== scrub.id) return; const s = scrub; scrub = null; nav.classList.remove('ap-re');
    nav.querySelectorAll('a').forEach(l => l.classList.remove('ap-duoi'));
    if (!s.on) return; eat = true; setTimeout(() => { eat = false; }, 0);
    const v = s.t.v(), a = nearest(x + w / 2 + project(v, 0.99)); if (!a) return;
    const r = target(a); go(r.x, r.w, v);
    if (!a.classList.contains('on')) location.hash = a.getAttribute('href');
  };
  nav.addEventListener('pointerup', up); nav.addEventListener('pointercancel', up);
  nav.addEventListener('click', e => { if (eat) { e.preventDefault(); e.stopPropagation(); } }, true);
})();

/* ======================= 5. Lịch tháng ở "Của tôi": vuốt ngang đổi tháng, bấm ‹ › cũng trượt ======================= */
(() => {
  let pass = false, busy = false;
  const box = () => document.querySelector('#main .cal') || document.querySelector('#main .bang');
  const setX = (el, v) => { el.style.transform = v ? `translate3d(${v}px,0,0)` : ''; el.style.opacity = String(1 - Math.min(0.6, Math.abs(v) / el.offsetWidth)); };
  // dir = +1: tháng sau (nội dung đi sang trái), -1: tháng trước
  function turn(dir, fromX = 0, v = 0) {
    const el = box(); const btn = document.querySelector(`#main [data-a="${dir > 0 ? 'next' : 'prev'}"]`);
    if (!btn) return;
    if (!el || reduce()) { pass = true; btn.click(); pass = false; const n = box(); if (n && reduce()) n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 }); return; }
    busy = true; const W = el.offsetWidth;
    spring({ from: fromX, to: -dir * W, v, response: 0.3, damping: 1, onUpdate: val => setX(el, val), until: val => Math.abs(val) >= W * 0.98,
      onDone: () => {
        pass = true; btn.click(); pass = false;
        const n = box(); if (!n) { busy = false; return; }
        // tháng mới đi vào từ phía đối diện, cùng hướng với ngón tay (nhất quán không gian)
        spring({ from: dir * W, to: 0, v, response: 0.42, damping: 1, onUpdate: val => setX(n, val), onDone: () => { setX(n, 0); busy = false; } });
      } });
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('#main [data-a="prev"], #main [data-a="next"]');
    if (!b || pass || !box()) return;
    e.preventDefault(); e.stopImmediatePropagation(); if (!busy) turn(b.dataset.a === 'next' ? 1 : -1);
  }, true);

  let g = null, eat = false;
  document.addEventListener('pointerdown', e => {
    const el = e.target.closest('#main .cal'); if (!el || e.button || busy) return;
    g = { el, x0: e.clientX, y0: e.clientY, on: false, t: tracker(), id: e.pointerId };
  });
  document.addEventListener('pointermove', e => {
    if (!g || e.pointerId !== g.id) return; const dx = e.clientX - g.x0, dy = e.clientY - g.y0;
    if (!g.on) { if (Math.abs(dx) < 10) { if (Math.abs(dy) > 10) g = null; return; } if (Math.abs(dx) < Math.abs(dy)) { g = null; return; } g.on = true; g.x0 = e.clientX; g.el.setPointerCapture(e.pointerId); return; }
    const v = e.clientX - g.x0; setX(g.el, v); g.t.add(v);
  });
  const up = e => {
    if (!g || e.pointerId !== g.id) return; const s = g; g = null; if (!s.on) return;
    eat = true; setTimeout(() => { eat = false; }, 0);
    const m = s.el.style.transform.match(/translate3d\((-?[\d.]+)px/), cur = m ? Number(m[1]) : 0, v = s.t.v(), W = s.el.offsetWidth;
    const p = cur + project(v, 0.995);
    if (Math.abs(p) > W * 0.35) turn(p < 0 ? 1 : -1, cur, v);
    else spring({ from: cur, to: 0, v, response: 0.4, damping: 1, onUpdate: val => setX(s.el, val) });
  };
  document.addEventListener('pointerup', up); document.addEventListener('pointercancel', e => { if (g && g.on) up(e); else g = null; });
  document.addEventListener('click', e => { if (eat) { e.preventDefault(); e.stopPropagation(); } }, true);
})();

/* ======================= 6. Tiêu đề lớn thu nhỏ liền mạch theo ngón tay khi cuộn ======================= */
(() => {
  const h1 = $('#tieuDe'); let q = false;
  const upd = () => { q = false; const p = Math.max(0, Math.min(1, window.scrollY / 44)); h1.style.setProperty('--ap-tieu', (34 - 14 * p).toFixed(2) + 'px'); };
  addEventListener('scroll', () => { if (!q) { q = true; requestAnimationFrame(upd); } }, { passive: true });
  upd();
})();

/* ======================= 7. Màn Lịch: màu theo team, thanh giờ kiểu app Lịch của Apple ======================= */
(() => {
  const main = $('#main');
  const toMin = (h, m) => Number(h) * 60 + Number(m || 0);
  const RANGE = /(\d{1,2})(?:[:h](\d{2}))?\s*[-–]\s*(\d{1,2})(?:[:h](\d{2}))?/g;
  const A = 6 * 60, B = 24 * 60; // trục giờ 6:00 → 24:00
  const pct = m => Math.max(0, Math.min(100, (m - A) / (B - A) * 100));
  function enhance() {
    // Hộp "Thiếu người" dài: gọn thành 1 dòng, bấm để mở
    main.querySelectorAll('p.bao.do:not(.ap-xong)').forEach(p => {
      const b = p.querySelector('b'); if (!b || b.textContent !== 'Thiếu người') return; p.classList.add('ap-xong');
      const lines = p.innerHTML.split('<br>').slice(1), n = lines.length;
      const d = document.createElement('details'); d.className = 'ap-thieu';
      d.innerHTML = `<summary><i>!</i><b>Thiếu người</b><span>${n} team · bấm để xem</span></summary><div>${lines.map(l => `<p>${l.replace(/^([^:]+):/, '<b>$1</b>')}</p>`).join('')}</div>`;
      p.replaceWith(d);
    });
    // Tiêu đề tháng: "Tháng 12" to + năm màu nhấn
    main.querySelectorAll('.thang-bar > b:not(.ap-xong)').forEach(b => {
      const m = b.textContent.match(/^Tháng (\d+)\/(\d+)$/); b.classList.add('ap-xong');
      if (m) b.innerHTML = `Tháng ${m[1]} <span class="ap-nam">${m[2]}</span>`;
    });
    // Màu team cho từng chip đang chọn
    main.querySelectorAll('.ke-ngang .chip').forEach(c => { const i = c.querySelector('i'); if (i) c.style.setProperty('--tm', i.style.background); });
    // Bảng cả tháng: mỗi hàng mang màu team của nhóm mình
    const names = {}; main.querySelectorAll('.ke-ngang .chip[data-team]').forEach(c => { const i = c.querySelector('i'); if (i) names[c.textContent.trim()] = i.style.background; });
    main.querySelectorAll('table.g:not(.ap-xong)').forEach(t => {
      t.classList.add('ap-xong'); t.closest('.bang').classList.add('ap-bang'); let col = '';
      t.querySelectorAll('tbody tr').forEach(tr => {
        if (tr.classList.contains('tdau')) { const nm = tr.querySelector('.nm'); col = names[nm.textContent.trim()] || ''; nm.innerHTML = `<i class="ap-cham"></i>${nm.innerHTML}`; }
        if (col) tr.style.setProperty('--tm', col);
      });
    });
    // Theo ngày: thanh giờ dưới tên mỗi người, màu team
    main.querySelectorAll('.team-dau').forEach(h => {
      const i = h.querySelector('i'), col = i ? i.style.background : ''; const ds = h.nextElementSibling;
      if (!ds || !ds.classList.contains('ds') || ds.classList.contains('ap-xong')) return;
      ds.classList.add('ap-xong', 'ap-ngay'); h.style.setProperty('--tm', col); ds.style.setProperty('--tm', col);
      ds.querySelectorAll('.dong').forEach(r => {
        const ca = r.querySelector('.ca'), g = r.querySelector('.giua'); if (!ca || !g) return;
        const segs = [...ca.textContent.matchAll(RANGE)].map(m => { let a = toMin(m[1], m[2]), b = toMin(m[3], m[4]); if (b <= a) b += 1440; return [a, Math.min(b, B)]; });
        const kind = ca.classList.contains('t-phep') ? 'phep' : ca.classList.contains('t-off') ? 'off' : segs.length ? 'lam' : 'none';
        r.classList.add('ap-' + kind);
        const bar = document.createElement('div'); bar.className = 'ap-truc'; bar.setAttribute('aria-hidden', 'true');
        bar.innerHTML = '<s style="left:33.33%"></s><s style="left:66.67%"></s>' + segs.map(([a, b]) => `<i style="left:${pct(a)}%;width:${Math.max(2, pct(b) - pct(a))}%"></i>`).join('');
        r.append(bar);
      });
      // thước giờ phía trên mỗi team (chỉ màn Lịch theo ngày, không hiện ở Chọn tài khoản / Nhân sự)
      if (ds.querySelector('.ca') && !h.querySelector('.ap-thuoc')) { const t = document.createElement('div'); t.className = 'ap-thuoc'; t.innerHTML = '<span>6h</span><span>12h</span><span>18h</span><span>24h</span>'; ds.prepend(t); }
    });
  }
  new MutationObserver(enhance).observe(main, { childList: true });
  enhance();
})();
