import { store, init, put, del, setCfg, setMonth, getMonth, watchMonth, signIn, signOut, setupFirst, notify, syncAccess, setDemoAs, resetDemo, setErrorHandler, lower } from './store.js';
import { HOLIDAYS as HOL } from './holidays.js';

/* ------------------------- tiện ích ------------------------- */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const now = new Date();
const todayS = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const ymOf = s => s.slice(0, 7);
const dim = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
const wdOf = (ym, d) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m - 1, d).getDay(); };
const shiftYm = (ym, k) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + k, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const ymLabel = ym => { const [y, m] = ym.split('-'); return `Tháng ${Number(m)}/${y}`; };
const fmtD = s => { const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; };
const fmtDs = s => fmtD(s).slice(0, 5);
const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const toS = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysBetween = (a, b) => { const out = []; let d = parseD(a); const e = parseD(b); while (d <= e && out.length < 100) { out.push(toS(d)); d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1); } return out; };
const uid = p => (p || '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const LTYPE = ['Nghỉ phép năm', 'Nghỉ ốm', 'Việc riêng', 'Nghỉ không lương'];
const ST = { cho: 'Chờ duyệt', duyet: 'Đã duyệt', tuchoi: 'Từ chối' };
const OFF = 'OFF';

/* Ca làm: chuỗi "HH:MM-HH:MM" hoặc "OFF" (nghỉ tuần) */
const normTime = t => { const m = String(t || '').trim().match(/^(\d{1,2})(?:[:h.](\d{1,2}))?$/); if (!m) return null; const h = +m[1], mi = +(m[2] || 0); if (h > 23 || mi > 59) return null; return `${pad(h)}:${pad(mi)}`; };
const parseShift = s => { if (!s || s === OFF) return null; const [a, b] = s.split('-'); return { a, b }; };
const shortT = t => { const [h, m] = t.split(':'); return m === '00' ? String(+h) : `${+h}:${m}`; };
const shiftShort = s => s === OFF ? 'Nghỉ' : (p => p ? `${shortT(p.a)}–${shortT(p.b)}` : '')(parseShift(s));
const shiftLong = s => s === OFF ? 'Nghỉ tuần' : (p => p ? `${p.a}–${p.b}` : '')(parseShift(s));
const shiftTone = s => { if (s === OFF) return 'off'; const p = parseShift(s); if (!p) return ''; const h = +p.a.slice(0, 2); return h < 11 ? 'am' : h < 17 ? 'pm' : 'nt'; };
const isWork = s => !!s && s !== OFF;

/* ------------------------- trạng thái giao diện ------------------------- */
const UI = { month: ymOf(todayS), team: '', person: '', brush: '', lvTab: 'cho', editId: null, editTeam: null, resetForm: false, cell: null };
const D = () => store.data;
let readIds = new Set();
try { readIds = new Set(JSON.parse(localStorage.getItem('naia-read') || '[]')); } catch (e) {}
const saveRead = () => { try { localStorage.setItem('naia-read', JSON.stringify([...readIds].slice(-400))); } catch (e) {} };

function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2400); }
setErrorHandler(toast);
function ask(msg) { return new Promise(r => { const d = $('#dlg'); $('#dlgMsg').textContent = msg; const done = v => { d.close(); r(v); }; $('#dlgYes').onclick = () => done(true); $('#dlgNo').onclick = () => done(false); d.showModal(); }); }
function askText(msg) { return new Promise(r => { const d = $('#dlg'); $('#dlgMsg').innerHTML = esc(msg) + '<input id="dlgIn" maxlength="200" style="margin-top:8px">'; const done = v => { d.close(); r(v); }; $('#dlgYes').onclick = () => done($('#dlgIn').value.trim()); $('#dlgNo').onclick = () => done(null); d.showModal(); }); }
function showCopy(txt) { $('#cpyTxt').value = txt; $('#cpy').showModal(); }

/* ------------------------- dữ liệu suy ra ------------------------- */
const teams = () => [...D().teams].sort((a, b) => (a.order || 0) - (b.order || 0));
const teamOf = id => D().teams.find(t => t.id === id);
const activeStaff = () => D().staff.filter(x => x.active !== false).sort((a, b) => {
  const ta = teamOf(a.teamId), tb = teamOf(b.teamId);
  return ((ta && ta.order) || 99) - ((tb && tb.order) || 99) || (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name, 'vi');
});
const staffById = id => D().staff.find(x => x.id === id);
const nameOf = id => (staffById(id) || {}).name || '(đã xoá)';
const quota = p => Number(p && p.annual != null && p.annual !== '' ? p.annual : D().cfg.annual) || 0;
const usedAnnual = (sid, yr, ex) => D().leaves.filter(l => l.staffId === sid && l.status === 'duyet' && l.type === 'Nghỉ phép năm' && l.id !== ex).reduce((a, l) => a + daysBetween(l.from, l.to).filter(d => d.startsWith(yr)).length, 0);
const remain = (sid, yr) => quota(staffById(sid)) - usedAnnual(sid, yr);
function leaveMap() { const m = {}; for (const l of D().leaves) { if (l.status !== 'duyet') continue; for (const d of daysBetween(l.from, l.to)) (m[l.staffId] || (m[l.staffId] = {}))[d] = l; } return m; }
const codeAt = (cells, sid, d) => (cells[sid] || {})[d] || '';
// số người đi làm của một team trong ngày (trừ người nghỉ đã duyệt; extra = người giả sử được duyệt thêm)
function workers(teamId, ds, lm, extra) {
  const c = D().sched[ymOf(ds)]; if (!c) return null; const d = Number(ds.slice(8)); let n = 0, any = false;
  for (const p of activeStaff()) { if (p.teamId !== teamId) continue; const k = codeAt(c, p.id, d); if (k) any = true; if (isWork(k) && !(lm[p.id] && lm[p.id][ds]) && p.id !== extra) n++; }
  return any ? n : null; // ngày chưa xếp lịch cho team thì không cảnh báo
}
const myNotifs = () => D().notifs.filter(n => n.to === 'all' || (n.to === 'mgr' && store.isMgr) || (store.meId && n.to === store.meId));
const unread = () => myNotifs().filter(n => !readIds.has(n.id)).length;

/* ------------------------- vẽ giao diện ------------------------- */
const VIEWS = ['lich', 'canhan', 'nghi', 'doica', 'nhansu', 'thongbao'];
const view = () => { const h = location.hash.slice(1); return VIEWS.includes(h) ? h : 'lich'; };

function render() {
  const st = store.auth.state;
  $('#who').innerHTML = whoBox();
  if (st !== 'ok') { $('#nav').hidden = true; $('#main').innerHTML = gate(st); return; }
  $('#nav').hidden = false;
  const v = view();
  const pl = D().leaves.filter(l => l.status === 'cho').length, ps = D().swaps.filter(l => l.status === 'cho').length, un = unread();
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + v));
  const badge = n => n ? `<span class="n">${n}</span>` : '';
  $('#nav a[href="#nghi"]').innerHTML = 'Nghỉ phép' + (store.isMgr ? badge(pl) : '');
  $('#nav a[href="#doica"]').innerHTML = 'Đổi ca' + (store.isMgr ? badge(ps) : '');
  $('#nav a[href="#thongbao"]').innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 22a2.5 2.5 0 0 0 2.4-2h-4.8a2.5 2.5 0 0 0 2.4 2Zm7-6V11a7 7 0 0 0-5.5-6.8V3.5a1.5 1.5 0 0 0-3 0v.7A7 7 0 0 0 5 11v5l-2 2v1h18v-1Z"/></svg> Thông báo` + badge(un);
  let h = '';
  if (store.mode === 'demo') h += `<div class="warn"><b>Chế độ dùng thử:</b> dữ liệu chỉ lưu trên trình duyệt này. Khi đã kết nối Firebase, mọi người sẽ dùng chung một dữ liệu. <button class="sm" data-a="resetDemo">Xoá dữ liệu thử</button></div>`;
  if (store.error) h += `<div class="warn">${esc(store.error)}</div>`;
  if (!store.ready) h += `<p class="note">Đang tải dữ liệu…</p>`;
  if (!store.isMgr && !store.meId && store.mode === 'firebase') h += `<div class="warn">Email ${esc(store.auth.email)} chưa gắn với nhân viên nào. Nhờ quản lý kiểm tra email trong tab Nhân sự.</div>`;
  h += ({ lich: vLich, canhan: vCaNhan, nghi: vNghi, doica: vDoiCa, nhansu: vNhanSu, thongbao: vThongBao })[v]();
  const keep = saveForm(); $('#main').innerHTML = h; restoreForm(keep); updRem();
  if (v === 'thongbao') markAllRead();
}

function whoBox() {
  if (store.mode === 'demo') {
    const opts = [`<option value="mgr" ${store.demoAs === 'mgr' ? 'selected' : ''}>Quản lý</option>`, ...activeStaff().map(p => `<option value="${esc(p.id)}" ${store.demoAs === p.id ? 'selected' : ''}>${esc(p.name)} (nhân viên)</option>`)].join('');
    return `<label for="demoAs" class="lbl-inv">Xem như</label><select id="demoAs" class="inv">${opts}</select>`;
  }
  if (store.auth.state === 'signedout' || store.auth.state === 'loading' && !store.auth.email) return '';
  const me = staffById(store.meId);
  return `<span class="me">${esc(me ? me.name : store.auth.email)}${store.isMgr ? ' · Quản lý' : ''}</span><button class="sm inv" data-a="signout">Đăng xuất</button>`;
}

function gate(st) {
  if (st === 'loading') return `<p class="note">Đang kiểm tra đăng nhập…</p>`;
  if (st === 'error') return `<div class="card"><h2>Có lỗi</h2><p>${esc(store.error)}</p></div>`;
  if (st === 'signedout') return `<div class="card gate"><h2>Đăng nhập</h2><p>Dùng tài khoản Google (Gmail) mà quản lý đã thêm vào danh sách nhân sự.</p><button class="pri" data-a="signin">Đăng nhập bằng Google</button></div>`;
  if (st === 'noaccess') return `<div class="card gate"><h2>Chưa có quyền vào app</h2><p>Tài khoản <b>${esc(store.auth.email)}</b> chưa có trong danh sách nhân sự Naia. Hãy gửi email này cho quản lý để được thêm vào, rồi tải lại trang.</p><button data-a="signout">Đăng nhập tài khoản khác</button></div>`;
  if (st === 'setup') return `<form id="setupForm" class="card gate form"><h2>Thiết lập lần đầu</h2><p>Chưa có dữ liệu nào. Bạn (<b>${esc(store.auth.email)}</b>) sẽ là <b>quản lý</b> đầu tiên. App sẽ tạo sẵn 6 team: Sale online, Marketing, Spa, Bếp, Lễ Tân, Housekeeping.</p><div><label for="setupName">Tên của bạn</label><input id="setupName" required maxlength="60" value="${esc(store.auth.name)}"></div><button class="pri" type="submit">Bắt đầu</button></form>`;
  return '';
}

function monthBar() { return `<button class="sm" data-a="prev" aria-label="Tháng trước">‹</button><h2>${ymLabel(UI.month)}</h2><button class="sm" data-a="next" aria-label="Tháng sau">›</button>${UI.month !== ymOf(todayS) ? '<button class="sm" data-a="now">Tháng này</button>' : ''}`; }
const teamSelect = (id, val, all) => `<select id="${id}">${all ? `<option value="">Tất cả team</option>` : ''}${teams().map(t => `<option value="${esc(t.id)}" ${t.id === val ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>`;

/* ---- Lịch tháng ---- */
function vLich() {
  const ym = UI.month, n = dim(ym), lm = leaveMap(), cells = D().sched[ym] || {};
  const staff = activeStaff().filter(p => !UI.team || p.teamId === UI.team);
  let h = `<div class="bar">${monthBar()}<div class="grow"></div><div style="min-width:170px">${teamSelect('teamFilter', UI.team, true)}</div></div>`;
  if (store.isMgr) {
    const pre = D().cfg.presets || [];
    h += `<div class="bar brush"><span class="note" style="margin:0">Bấm vào ô để nhập giờ. Tô nhanh:</span><button class="sm ${UI.brush === '' ? 'on' : ''}" data-brush="">Tắt</button>${pre.map(s => `<button class="sm t-${shiftTone(s)} ${UI.brush === s ? 'on' : ''}" data-brush="${esc(s)}">${esc(shiftLong(s))}</button>`).join('')}<button class="sm t-off ${UI.brush === OFF ? 'on' : ''}" data-brush="${OFF}">Nghỉ</button></div>`;
  } else h += `<p class="note">Chỉ quản lý sửa được lịch. Bạn có thể xem lịch, xin nghỉ và xin đổi ca.</p>`;
  if (!staff.length) return h + `<div class="card">Chưa có nhân sự${UI.team ? ' trong team này' : ''}. ${store.isMgr ? 'Vào tab <a href="#nhansu">Nhân sự</a> để thêm.' : ''}</div>`;

  let head = `<thead><tr><th class="nm">Nhân viên</th>`;
  for (let d = 1; d <= n; d++) { const w = wdOf(ym, d), ds = `${ym}-${pad(d)}`, ho = HOL[ds]; head += `<th class="${w === 0 || w === 6 ? 'we' : ''} ${ds === todayS ? 'td' : ''} ${ho ? 'hol' : ''}" ${ho ? `title="${esc(ho)}"` : ''}>${ho ? 'Lễ' : WD[w]}<b>${d}</b></th>`; }
  head += `<th>Số ca</th></tr></thead>`;

  let body = ''; const short = [];
  const groups = teams().filter(t => staff.some(p => p.teamId === t.id));
  const orphan = staff.filter(p => !teamOf(p.teamId));
  if (orphan.length) groups.push({ id: '__none', name: 'Chưa chọn team', minStaff: 0 });
  for (const t of groups) {
    const ppl = t.id === '__none' ? orphan : staff.filter(p => p.teamId === t.id);
    body += `<tr class="team"><td class="nm" style="border-left:4px solid ${esc(t.color || '#888')}">${esc(t.name)}</td><td colspan="${n + 1}"></td></tr>`;
    const cover = Array(n + 1).fill(0), any = Array(n + 1).fill(false);
    for (const p of ppl) {
      const r = cells[p.id] || {}; let tot = 0;
      body += `<tr><td class="nm" title="${esc(p.name)}">${esc(p.name)}<small>${esc(p.position || '')}</small></td>`;
      for (let d = 1; d <= n; d++) {
        const c = r[d] || '', ds = `${ym}-${pad(d)}`, lv = lm[p.id] && lm[p.id][ds];
        if (c || lv) any[d] = true;
        if (isWork(c)) { tot++; if (!lv) cover[d]++; }
        const cls = ['c', 't-' + (shiftTone(c) || 'none')]; if (!store.isMgr) cls.push('ro'); if (lv && !c) cls.push('lv'); if (lv && isWork(c)) cls.push('clash');
        const tip = lv ? `Nghỉ đã duyệt: ${lv.type}` + (isWork(c) ? ' (trùng ca!)' : '') : shiftLong(c);
        const txt = c ? shiftShort(c) : (lv ? 'Phép' : '');
        body += `<td class="${cls.join(' ')}" data-sid="${esc(p.id)}" data-d="${d}" title="${esc(tip)}" ${store.isMgr ? 'tabindex="0"' : ''}>${esc(txt).replace('–', '<br>')}</td>`;
      }
      body += `<td class="tot">${tot}</td></tr>`;
    }
    const min = Number(t.minStaff) || 0;
    body += `<tr class="cov"><td class="nm">Đi làm (tối thiểu ${min})</td>`;
    for (let d = 1; d <= n; d++) { const low = any[d] && cover[d] < min; if (low) short.push(`${t.name} ngày ${d}`); body += `<td class="${low ? 'low' : ''}">${any[d] ? cover[d] : ''}</td>`; }
    body += `<td></td></tr>`;
  }
  if (short.length) h += `<div class="warn"><b>Thiếu người:</b> ${esc(short.slice(0, 12).join(', '))}${short.length > 12 ? ` và ${short.length - 12} chỗ khác` : ''}. Xem ô đỏ ở hàng "Đi làm" của từng team.</div>`;
  h += `<div class="scroll"><table class="g">${head}<tbody>${body}</tbody></table></div>`;
  const hols = Object.entries(HOL).filter(([k]) => k.startsWith(ym));
  h += `<div class="legend"><span><span class="dot t-am"></span>Ca sáng</span><span><span class="dot t-pm"></span>Ca chiều</span><span><span class="dot t-nt"></span>Ca tối/đêm</span><span><span class="dot t-off"></span>Nghỉ tuần</span><span><span class="dot lvdot"></span>Phép = nghỉ đã duyệt</span><span><span class="dot clashdot"></span>Có ca nhưng đã duyệt nghỉ</span></div>`;
  if (hols.length) h += `<p class="note"><b>Ngày lễ trong tháng:</b> ${hols.map(([k, v]) => `${Number(k.slice(8))}/${Number(k.slice(5, 7))} ${esc(v)}`).join(' · ')}</p>`;
  h += `<div class="bar">${store.isMgr ? '<button data-a="repeat">Lặp lại tuần cuối tháng trước</button><button data-a="announce">Báo mọi người: lịch đã cập nhật</button>' : ''}<button data-a="copyall">Sao chép lịch gửi Zalo</button></div>`;
  return h;
}

/* ---- Lịch cá nhân ---- */
function vCaNhan() {
  const staff = activeStaff();
  if (!UI.person || !staff.find(x => x.id === UI.person)) UI.person = store.meId && staff.find(x => x.id === store.meId) ? store.meId : (staff[0] ? staff[0].id : '');
  let h = `<div class="bar"><div style="flex:1 1 220px;max-width:340px"><label for="pSel">Nhân viên</label><select id="pSel">${staff.map(p => `<option value="${esc(p.id)}" ${p.id === UI.person ? 'selected' : ''}>${esc(p.name)} · ${esc((teamOf(p.teamId) || {}).name || '')}</option>`).join('')}</select></div></div>`;
  if (!UI.person) return h + `<div class="card">Chưa có nhân sự.</div>`;
  const ym = UI.month, n = dim(ym), r = (D().sched[ym] || {})[UI.person] || {}, lm = leaveMap()[UI.person] || {};
  let work = 0, off = 0, lvDays = 0;
  for (let d = 1; d <= n; d++) { const c = r[d]; if (isWork(c)) work++; if (c === OFF) off++; if (lm[`${ym}-${pad(d)}`]) lvDays++; }
  const yr = ym.slice(0, 4), p = staffById(UI.person), rem = remain(UI.person, yr);
  h += `<div class="bar">${monthBar()}</div>`;
  h += `<div class="stats"><div class="stat"><b>${work}</b><span>ca làm trong tháng</span></div><div class="stat"><b>${off}</b><span>ngày nghỉ tuần</span></div><div class="stat"><b>${lvDays}</b><span>ngày nghỉ phép trong tháng</span></div><div class="stat"><b class="${rem < 0 ? 'bad' : ''}">${rem}/${quota(p)}</b><span>ngày phép năm ${yr} còn lại</span></div></div>`;
  h += `<div class="cal">${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(x => `<div class="h">${x}</div>`).join('')}`;
  const first = (wdOf(ym, 1) + 6) % 7; for (let i = 0; i < first; i++) h += `<div class="d x"></div>`;
  for (let d = 1; d <= n; d++) {
    const ds = `${ym}-${pad(d)}`, c = r[d], lv = lm[ds];
    h += `<div class="d ${ds === todayS ? 'today' : ''} ${HOL[ds] ? 'hol' : ''}"><span class="num">${d}</span>${HOL[ds] ? `<span class="hn">${esc(HOL[ds])}</span>` : ''}${c ? `<span class="chip t-${shiftTone(c)}">${esc(shiftLong(c))}</span>` : ''}${lv ? `<span class="chip lvchip">${esc(lv.type)}</span>` : ''}</div>`;
  }
  h += `</div><div class="bar" style="margin-top:12px"><button data-a="copyone">Sao chép lịch của người này</button></div>`;
  return h;
}

/* ---- Nghỉ phép ---- */
function canActFor() { return store.isMgr ? activeStaff() : activeStaff().filter(p => p.id === store.meId); }
function vNghi() {
  const who = canActFor();
  const f = who.length ? `<form id="lvForm" class="card form"><h2 class="h3">Đơn xin nghỉ</h2>
<div><label for="lStaff">Nhân viên</label><select id="lStaff">${who.map(p => `<option value="${esc(p.id)}" ${p.id === (UI.person || store.meId) ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
<div class="row2"><div><label for="lFrom">Từ ngày</label><input type="date" id="lFrom" required value="${todayS}"></div><div><label for="lTo">Đến ngày</label><input type="date" id="lTo" required value="${todayS}"></div></div>
<div><label for="lType">Loại nghỉ</label><select id="lType">${LTYPE.map(t => `<option>${t}</option>`).join('')}</select><p class="note" id="lRem" style="margin:6px 0 0"></p></div>
<div><label for="lWhy">Lý do</label><textarea id="lWhy" rows="2" maxlength="300" placeholder="Ví dụ: về quê dự đám cưới"></textarea></div>
<button class="pri" type="submit">Gửi đơn</button><p class="note" style="margin:0">Đơn mới ở trạng thái <b>Chờ duyệt</b>. Quản lý nhận được thông báo, duyệt xong thì ngày nghỉ hiện trên lịch.</p></form>` : `<div class="card note">Tài khoản của bạn chưa gắn với nhân viên nào nên chưa gửi được đơn.</div>`;
  const mine = l => store.isMgr || l.staffId === store.meId;
  const all = D().leaves.filter(mine);
  const list = all.filter(l => l.status === UI.lvTab).sort((a, b) => UI.lvTab === 'cho' ? a.from.localeCompare(b.from) : b.from.localeCompare(a.from));
  const c = k => all.filter(l => l.status === k).length;
  let L = `<div class="tabs">${Object.entries(ST).map(([k, t]) => `<button class="sm ${UI.lvTab === k ? 'on' : ''}" data-lvtab="${k}">${t} (${c(k)})</button>`).join('')}</div>`;
  if (!list.length) L += `<div class="card note">Không có đơn nào ở mục này.</div>`;
  const lmap = leaveMap();
  for (const l of list.slice(0, 60)) {
    const days = daysBetween(l.from, l.to), p = staffById(l.staffId);
    const clash = days.filter(d => isWork(codeAt(D().sched[ymOf(d)] || {}, l.staffId, Number(d.slice(8))))).length;
    const same = D().leaves.filter(o => o.id !== l.id && o.status !== 'tuchoi' && o.from <= l.to && o.to >= l.from && staffById(o.staffId) && p && staffById(o.staffId).teamId === p.teamId).map(o => nameOf(o.staffId));
    const t = p && teamOf(p.teamId);
    const low = l.status === 'cho' && t ? days.filter(d => { const w = workers(t.id, d, lmap, l.staffId); return w !== null && w < (Number(t.minStaff) || 0); }).map(fmtDs) : [];
    let bal = '';
    if (l.type === 'Nghỉ phép năm' && l.status === 'cho') { const yr = l.from.slice(0, 4), q0 = quota(p), u = usedAnnual(l.staffId, yr, l.id), inYr = days.filter(d => d.startsWith(yr)).length; bal = `Phép năm ${yr}: còn ${q0 - u} ngày, nếu duyệt còn <b class="${q0 - u - inYr < 0 ? 'bad' : ''}">${q0 - u - inYr}</b>`; }
    L += `<div class="item"><div class="top"><span class="who">${esc(nameOf(l.staffId))} <small>${esc(t ? t.name : '')}</small></span><span class="badge b-${esc(l.status)}">${esc(ST[l.status] || l.status)}</span></div>
<div>${esc(fmtD(l.from))}${l.to !== l.from ? ' → ' + esc(fmtD(l.to)) : ''} · <b>${days.length} ngày</b> · ${esc(l.type)}</div>
${l.reason ? `<div class="note">Lý do: ${esc(l.reason)}</div>` : ''}
${bal ? `<div class="note">${bal}</div>` : ''}
${low.length ? `<div class="note bad">Nếu duyệt, team ${esc(t.name)} sẽ thiếu người vào: ${esc(low.join(', '))}</div>` : ''}
${l.status === 'cho' && clash ? `<div class="note bad">Đang có ${clash} ca đã xếp trong những ngày này.</div>` : ''}
${l.status === 'cho' && same.length ? `<div class="note">Cùng team, cùng thời gian cũng nghỉ: ${esc([...new Set(same)].join(', '))}</div>` : ''}
${l.note ? `<div class="note">Ghi chú quản lý: ${esc(l.note)}</div>` : ''}
<div class="acts">${store.isMgr && l.status === 'cho' ? `<button class="sm pri" data-ok="${esc(l.id)}">Duyệt</button><button class="sm" data-no="${esc(l.id)}">Từ chối</button>` : ''}${store.isMgr && l.status !== 'cho' ? `<button class="sm" data-back="${esc(l.id)}">Đưa về chờ duyệt</button>` : ''}${store.isMgr || l.status === 'cho' ? `<button class="sm" data-dellv="${esc(l.id)}">Xoá đơn</button>` : ''}</div></div>`;
  }
  return `<div class="two"><div>${f}</div><div><h2 class="h3">${store.isMgr ? 'Tất cả đơn' : 'Đơn của bạn'}</h2>${L}</div></div>`;
}

/* ---- Đổi ca ---- */
function swapLines(w) {
  const nm = (ym, s, d) => { const c = D().sched[ym]; if (!c) return '?'; const k = codeAt(c, s, Number(d.slice(8))); return k ? shiftLong(k) : 'trống'; };
  const r = [`${fmtDs(w.da)}: ${nameOf(w.a)} (${nm(ymOf(w.da), w.a, w.da)}) ⇄ ${nameOf(w.b)} (${nm(ymOf(w.da), w.b, w.da)})`];
  if (w.db !== w.da) r.push(`${fmtDs(w.db)}: ${nameOf(w.a)} (${nm(ymOf(w.db), w.a, w.db)}) ⇄ ${nameOf(w.b)} (${nm(ymOf(w.db), w.b, w.db)})`);
  return r;
}
function vDoiCa() {
  const who = canActFor(), staff = activeStaff();
  const f = who.length && staff.length > 1 ? `<form id="swForm" class="card form"><h2 class="h3">Xin đổi ca</h2>
<div class="row2"><div><label for="wA">Người xin đổi</label><select id="wA">${who.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></div>
<div><label for="wDa">Ngày của mình</label><input type="date" id="wDa" required value="${todayS}"></div></div>
<div class="row2"><div><label for="wB">Đổi với</label><select id="wB">${staff.filter(p => p.id !== (who[0] || {}).id || store.isMgr).map((p, i) => `<option value="${esc(p.id)}" ${store.isMgr && i === 1 ? 'selected' : ''}>${esc(p.name)} · ${esc((teamOf(p.teamId) || {}).name || '')}</option>`).join('')}</select></div>
<div><label for="wDb">Ngày của người kia</label><input type="date" id="wDb" required value="${todayS}"></div></div>
<div><label for="wWhy">Lý do</label><input id="wWhy" maxlength="200" placeholder="Ví dụ: bận việc gia đình buổi sáng"></div>
<button class="pri" type="submit">Gửi yêu cầu đổi ca</button>
<p class="note" style="margin:0">Cùng một ngày: hai người đổi ca cho nhau trong ngày đó. Khác ngày: hai người đổi lịch của cả hai ngày. Quản lý xác nhận thì lịch tự cập nhật.</p></form>` : `<div class="card note">Chưa gửi được yêu cầu đổi ca (cần tài khoản gắn với nhân viên và ít nhất 2 nhân sự).</div>`;
  const list = D().swaps.filter(w => store.isMgr || w.a === store.meId || w.b === store.meId).sort((a, b) => (a.status === 'cho' ? 0 : 1) - (b.status === 'cho' ? 0 : 1) || String(b.createdAt).localeCompare(String(a.createdAt)));
  let L = list.length ? '' : `<div class="card note">Chưa có yêu cầu đổi ca nào.</div>`;
  for (const w of list.slice(0, 40)) {
    L += `<div class="item"><div class="top"><span class="who">${esc(nameOf(w.a))} ⇄ ${esc(nameOf(w.b))}</span><span class="badge b-${esc(w.status)}">${esc(ST[w.status] || w.status)}</span></div>
<div>${w.status === 'cho' ? swapLines(w).map(esc).join('<br>') : esc(fmtD(w.da)) + (w.db !== w.da ? ' và ' + esc(fmtD(w.db)) : '')}</div>
${w.reason ? `<div class="note">Lý do: ${esc(w.reason)}</div>` : ''}
<div class="acts">${store.isMgr && w.status === 'cho' ? `<button class="sm pri" data-swok="${esc(w.id)}">Xác nhận đổi</button><button class="sm" data-swno="${esc(w.id)}">Từ chối</button>` : ''}${store.isMgr || w.status === 'cho' ? `<button class="sm" data-swdel="${esc(w.id)}">Xoá</button>` : ''}</div></div>`;
  }
  return `<div class="two"><div>${f}</div><div><h2 class="h3">Yêu cầu đổi ca</h2>${L}</div></div>`;
}

/* ---- Nhân sự, team, cài đặt ---- */
function vNhanSu() {
  const ed = D().staff.find(x => x.id === UI.editId), yr = String(now.getFullYear());
  let h = `<div class="two"><div>`;
  if (store.isMgr) h += `<form id="stForm" class="card form"><h2 class="h3">${ed ? 'Sửa nhân viên' : 'Thêm nhân viên'}</h2>
<div><label for="sName">Họ tên</label><input id="sName" required maxlength="60" value="${esc(ed ? ed.name : '')}"></div>
<div class="row2"><div><label for="sTeam">Team</label>${teamSelect('sTeam', ed ? ed.teamId : UI.team || (teams()[0] || {}).id, false)}</div>
<div><label for="sPos">Vị trí</label><input id="sPos" maxlength="40" value="${esc(ed ? ed.position || '' : '')}" placeholder="Ví dụ: Trưởng ca"></div></div>
<div><label for="sEmail">Gmail để đăng nhập</label><input id="sEmail" type="email" maxlength="100" value="${esc(ed ? ed.email || '' : '')}" placeholder="tenban@gmail.com"></div>
<div class="row2"><div><label for="sPhone">Số điện thoại</label><input id="sPhone" inputmode="tel" maxlength="20" value="${esc(ed ? ed.phone || '' : '')}"></div>
<div><label for="sAnn">Ngày phép/năm</label><input id="sAnn" type="number" min="0" max="60" value="${esc(ed && ed.annual != null ? ed.annual : '')}" placeholder="${esc(D().cfg.annual)} (mặc định)"></div></div>
<label class="chk"><input type="checkbox" id="sMgr" ${ed && ed.isManager ? 'checked' : ''}> Là quản lý (được xếp lịch, duyệt đơn)</label>
<div class="acts"><button class="pri" type="submit">${ed ? 'Lưu' : 'Thêm'}</button>${ed ? '<button type="button" data-a="cancelEdit">Huỷ</button>' : ''}</div></form>`;
  else h += `<div class="card note">Chỉ quản lý mới thêm/sửa nhân sự.</div>`;
  h += `</div><div class="card list"><h2 class="h3">Danh sách nhân sự</h2>`;
  const all = [...D().staff];
  for (const t of [...teams(), { id: '__none', name: 'Chưa chọn team' }]) {
    const ppl = all.filter(p => t.id === '__none' ? !teamOf(p.teamId) : p.teamId === t.id).sort((a, b) => (a.order || 0) - (b.order || 0));
    if (!ppl.length && t.id === '__none') continue;
    h += `<h3 class="tg" style="border-color:${esc(t.color || '#888')}">${esc(t.name)} <small>(${ppl.filter(p => p.active !== false).length} người)</small></h3>`;
    if (!ppl.length) h += `<p class="note">Chưa có ai.</p>`;
    for (const p of ppl) {
      const off = p.active === false;
      h += `<div class="it ${off ? 'off' : ''}"><div class="info"><b>${esc(p.name)}</b>${p.isManager ? ' <span class="badge b-duyet">Quản lý</span>' : ''}${off ? ' (đã nghỉ việc)' : ''}<div class="note" style="margin:0">${esc(p.position || '')}${p.email ? ' · ' + esc(p.email) : ''}${p.phone ? ' · ' + esc(p.phone) : ''} · phép ${yr}: còn ${remain(p.id, yr)}/${quota(p)}</div></div>${store.isMgr ? `<button class="sm" data-up="${esc(p.id)}" aria-label="Đưa lên">↑</button><button class="sm" data-edit="${esc(p.id)}">Sửa</button><button class="sm" data-toggle="${esc(p.id)}">${off ? 'Cho làm lại' : 'Ẩn'}</button><button class="sm" data-delst="${esc(p.id)}">Xoá</button>` : ''}</div>`;
    }
  }
  h += `<p class="note">"Ẩn" giữ lại lịch cũ nhưng người đó không vào app được nữa và không hiện trên lịch mới.</p></div></div>`;
  if (store.isMgr) {
    const et = D().teams.find(t => t.id === UI.editTeam);
    h += `<div class="two" style="margin-top:16px"><form id="tmForm" class="card form"><h2 class="h3">${et ? 'Sửa team' : 'Thêm team'}</h2>
<div class="row2"><div><label for="tName">Tên team</label><input id="tName" required maxlength="40" value="${esc(et ? et.name : '')}"></div>
<div><label for="tMin">Tối thiểu mỗi ngày</label><input id="tMin" type="number" min="0" max="50" value="${esc(et ? et.minStaff ?? 1 : 1)}"></div></div>
<div><label for="tColor">Màu</label><input id="tColor" type="color" value="${esc(et ? et.color || '#0f7c80' : '#0f7c80')}"></div>
<div class="acts"><button class="pri" type="submit">${et ? 'Lưu team' : 'Thêm team'}</button>${et ? '<button type="button" data-a="cancelTeam">Huỷ</button>' : ''}</div></form>
<div class="card list"><h2 class="h3">Các team</h2>${teams().map(t => `<div class="it"><span class="dot" style="background:${esc(t.color || '#888')}"></span><div class="info"><b>${esc(t.name)}</b><div class="note" style="margin:0">Tối thiểu ${esc(t.minStaff ?? 0)} người/ngày · ${activeStaff().filter(p => p.teamId === t.id).length} người</div></div><button class="sm" data-tup="${esc(t.id)}" aria-label="Đưa lên">↑</button><button class="sm" data-tedit="${esc(t.id)}">Sửa</button><button class="sm" data-tdel="${esc(t.id)}">Xoá</button></div>`).join('')}</div></div>`;
    h += `<form id="cfgForm" class="card form" style="margin-top:16px;max-width:640px"><h2 class="h3">Cài đặt chung</h2>
<div><label for="cAnn">Ngày phép năm mặc định</label><input id="cAnn" type="number" min="0" max="60" value="${esc(D().cfg.annual)}"></div>
<div><label for="cPre">Mẫu giờ ca hay dùng (cách nhau bằng dấu phẩy)</label><input id="cPre" value="${esc((D().cfg.presets || []).join(', '))}" placeholder="08:00-16:00, 14:00-22:00"></div>
<button type="submit">Lưu cài đặt</button></form>`;
  }
  return h;
}

/* ---- Thông báo ---- */
function vThongBao() {
  const list = myNotifs();
  let h = `<div class="bar"><h2>Thông báo</h2><div class="grow"></div>`;
  if ('Notification' in window && Notification.permission !== 'granted') h += `<button class="sm" data-a="perm">Bật thông báo trên máy này</button>`;
  h += `</div>`;
  if ('Notification' in window && Notification.permission === 'granted') h += `<p class="note">Máy này sẽ hiện thông báo khi app đang mở (kể cả khi bạn đang ở tab khác).</p>`;
  if (!list.length) return h + `<div class="card note">Chưa có thông báo nào.</div>`;
  h += list.slice(0, 80).map(n => `<a class="item nt ${readIds.has(n.id) ? '' : 'unread'}" href="#${esc(n.view || 'lich')}"><div>${esc(n.text)}</div><div class="note" style="margin:2px 0 0">${esc(ago(n.createdAt))}</div></a>`).join('');
  return h;
}
function ago(iso) { const t = new Date(iso); if (isNaN(t)) return ''; const m = Math.round((Date.now() - t) / 60000); if (m < 1) return 'vừa xong'; if (m < 60) return m + ' phút trước'; if (m < 1440) return Math.round(m / 60) + ' giờ trước'; return `${pad(t.getDate())}/${pad(t.getMonth() + 1)} ${pad(t.getHours())}:${pad(t.getMinutes())}`; }
function markAllRead() { let ch = false; for (const n of myNotifs()) if (!readIds.has(n.id)) { readIds.add(n.id); ch = true; } if (ch) { saveRead(); setTimeout(render, 1500); } }

/* thông báo trên máy khi có thông báo mới */
let seen = null;
function pushNew() {
  const mine = myNotifs();
  if (seen === null) { if (store.ready) seen = new Set(mine.map(n => n.id)); return; }
  for (const n of mine) {
    if (seen.has(n.id)) continue; seen.add(n.id);
    if (n.by && n.by === store.meId) continue;
    toast(n.text);
    if ('Notification' in window && Notification.permission === 'granted') { try { new Notification('Lịch Naia', { body: n.text, tag: n.id }); } catch (e) {} }
  }
}

/* ------------------------- giữ nội dung form khi vẽ lại ------------------------- */
function saveForm() { const o = {}; document.querySelectorAll('#main form input,#main form select,#main form textarea').forEach(el => { if (el.id) o[el.id] = el.type === 'checkbox' ? el.checked : el.value; }); o._f = document.activeElement && document.activeElement.id; return o; }
function restoreForm(o) { if (UI.resetForm) { UI.resetForm = false; return; } for (const k in o) { if (k === '_f') continue; const el = document.getElementById(k); if (el && el.closest('form')) { if (el.type === 'checkbox') el.checked = o[k]; else el.value = o[k]; } } if (o._f) { const el = document.getElementById(o._f); if (el && el.closest('form')) el.focus(); } }
function updRem() { const el = $('#lRem'); if (!el) return; const sid = $('#lStaff').value; if ($('#lType').value !== 'Nghỉ phép năm') { el.textContent = ''; return; } const yr = ($('#lFrom').value || todayS).slice(0, 4); el.textContent = `${nameOf(sid)} còn ${remain(sid, yr)} ngày phép năm ${yr}.`; }

/* ------------------------- văn bản sao chép ------------------------- */
function textFor(p) {
  const ym = UI.month, n = dim(ym), r = (D().sched[ym] || {})[p.id] || {}, lm = leaveMap()[p.id] || {};
  const lines = [`${p.name} – ${ymLabel(ym)}`];
  for (let d = 1; d <= n; d++) { const ds = `${ym}-${pad(d)}`, c = r[d], lv = lm[ds]; if (!c && !lv) continue; lines.push(`${WD[wdOf(ym, d)]} ${pad(d)}/${ym.slice(5)}: ${lv ? lv.type : shiftLong(c)}`); }
  return lines.join('\n');
}

/* ------------------------- sửa ô lịch ------------------------- */
function setCell(sid, d, code) {
  const ym = UI.month, cells = JSON.parse(JSON.stringify(D().sched[ym] || {}));
  const r = cells[sid] || (cells[sid] = {}); if (code) r[d] = code; else delete r[d];
  setMonth(ym, cells);
}
function openCell(sid, d) {
  const cur = codeAt(D().sched[UI.month] || {}, sid, d), p = parseShift(cur);
  UI.cell = { sid, d };
  $('#cellTitle').textContent = `${nameOf(sid)} · ${WD[wdOf(UI.month, d)]} ${pad(d)}/${UI.month.slice(5)}`;
  $('#cellPre').innerHTML = (D().cfg.presets || []).map(s => `<button type="button" class="sm t-${shiftTone(s)}" data-pre="${esc(s)}">${esc(shiftLong(s))}</button>`).join('');
  $('#cellA').value = p ? p.a : ''; $('#cellB').value = p ? p.b : '';
  $('#cellWeek').checked = false;
  $('#cell').showModal();
}
function saveCellCode(code) {
  const { sid, d } = UI.cell; $('#cell').close();
  if ($('#cellWeek').checked) {
    const ym = UI.month, n = dim(ym), wd = wdOf(ym, d), cells = JSON.parse(JSON.stringify(D().sched[ym] || {}));
    const r = cells[sid] || (cells[sid] = {});
    for (let x = 1; x <= n; x++) if (wdOf(ym, x) === wd) { if (code) r[x] = code; else delete r[x]; }
    setMonth(ym, cells); toast(`Đã áp dụng cho mọi ${WD[wd]} trong tháng`);
  } else setCell(sid, d, code);
}
$('#cellForm').addEventListener('submit', e => {
  e.preventDefault();
  const a = normTime($('#cellA').value), b = normTime($('#cellB').value);
  if (!a || !b) { toast('Nhập giờ dạng 8:00 hoặc 08:00'); return; }
  if (a === b) { toast('Giờ bắt đầu và kết thúc phải khác nhau'); return; }
  saveCellCode(`${a}-${b}`);
});
$('#cell').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.pre) { const p = parseShift(t.dataset.pre); $('#cellA').value = p.a; $('#cellB').value = p.b; return; }
  if (t.id === 'cellOff') saveCellCode(OFF);
  if (t.id === 'cellClear') saveCellCode('');
  if (t.id === 'cellCancel') $('#cell').close();
});

/* ------------------------- sự kiện ------------------------- */
$('#cpyClose').onclick = () => $('#cpy').close();
$('#cpyGo').onclick = () => { const t = $('#cpyTxt').value; navigator.clipboard.writeText(t).then(() => toast('Đã sao chép')).catch(() => { $('#cpyTxt').select(); toast('Hãy bôi đen và sao chép thủ công'); }); };

document.addEventListener('click', async e => {
  const t = e.target.closest('button,td.c'); if (!t || t.closest('dialog')) return; const ds = t.dataset;
  if (ds.a === 'signin') { try { await signIn(); } catch (x) { toast('Đăng nhập không thành công: ' + (x.code || x.message)); } return; }
  if (ds.a === 'signout') { signOut(); return; }
  if (ds.a === 'resetDemo') { if (await ask('Xoá toàn bộ dữ liệu dùng thử trên trình duyệt này?')) resetDemo(); return; }
  if (ds.a === 'prev' || ds.a === 'next' || ds.a === 'now') { UI.month = ds.a === 'now' ? ymOf(todayS) : shiftYm(UI.month, ds.a === 'prev' ? -1 : 1); watchMonth(UI.month); render(); return; }
  if ('brush' in ds) { UI.brush = ds.brush; render(); return; }
  if (t.matches('td.c')) { if (!store.isMgr) return; const sid = ds.sid, d = Number(ds.d); if (UI.brush) { const cur = codeAt(D().sched[UI.month] || {}, sid, d); setCell(sid, d, cur === UI.brush ? '' : UI.brush); } else openCell(sid, d); return; }
  if (ds.a === 'repeat') return repeatWeek();
  if (ds.a === 'announce') { notify('all', `Lịch làm việc ${ymLabel(UI.month).toLowerCase()} đã được cập nhật. Mọi người vào xem nhé.`, 'canhan'); toast('Đã gửi thông báo cho mọi người'); return; }
  if (ds.a === 'copyall') { showCopy(activeStaff().filter(p => !UI.team || p.teamId === UI.team).map(textFor).join('\n\n')); return; }
  if (ds.a === 'copyone') { const p = staffById(UI.person); if (p) showCopy(textFor(p)); return; }
  if (ds.a === 'perm') { try { const r = await Notification.requestPermission(); toast(r === 'granted' ? 'Đã bật thông báo' : 'Trình duyệt chưa cho phép thông báo'); } catch (x) { toast('Trình duyệt này không hỗ trợ'); } render(); return; }
  if (ds.lvtab) { UI.lvTab = ds.lvtab; render(); return; }
  const L = id => D().leaves.find(x => x.id === id);
  const range = l => fmtDs(l.from) + (l.to !== l.from ? '–' + fmtDs(l.to) : '');
  if (ds.ok) { const l = L(ds.ok); if (!l) return; put('leaves', { ...l, status: 'duyet', decidedAt: new Date().toISOString() }); notify(l.staffId, `Đơn nghỉ ${range(l)} của bạn đã được DUYỆT.`, 'nghi'); toast('Đã duyệt'); return; }
  if (ds.no) { const l = L(ds.no); if (!l) return; const note = await askText('Lý do từ chối (không bắt buộc):'); if (note === null) return; put('leaves', { ...l, status: 'tuchoi', note, decidedAt: new Date().toISOString() }); notify(l.staffId, `Đơn nghỉ ${range(l)} của bạn bị từ chối${note ? ': ' + note : '.'}`, 'nghi'); toast('Đã từ chối'); return; }
  if (ds.back) { const l = L(ds.back); if (l) put('leaves', { ...l, status: 'cho' }); return; }
  if (ds.dellv) { if (await ask('Xoá đơn này?')) del('leaves', ds.dellv); return; }
  const W = id => D().swaps.find(x => x.id === id);
  if (ds.swok) { const w = W(ds.swok); if (!w) return; try { await applySwap(w); } catch (x) { toast('Không đọc được lịch để đổi, thử lại'); return; } put('swaps', { ...w, status: 'duyet', decidedAt: new Date().toISOString() }); const m = `Yêu cầu đổi ca ${nameOf(w.a)} ⇄ ${nameOf(w.b)} (${fmtDs(w.da)}${w.db !== w.da ? ', ' + fmtDs(w.db) : ''}) đã được xác nhận. Lịch đã cập nhật.`; notify(w.a, m, 'doica'); notify(w.b, m, 'doica'); toast('Đã đổi ca trên lịch'); return; }
  if (ds.swno) { const w = W(ds.swno); if (!w) return; put('swaps', { ...w, status: 'tuchoi', decidedAt: new Date().toISOString() }); notify(w.a, `Yêu cầu đổi ca với ${nameOf(w.b)} ngày ${fmtDs(w.da)} bị từ chối.`, 'doica'); return; }
  if (ds.swdel) { if (await ask('Xoá yêu cầu đổi ca này? (Lịch đã đổi sẽ không tự đổi lại.)')) del('swaps', ds.swdel); return; }
  if (ds.edit) { UI.editId = ds.edit; UI.resetForm = true; render(); $('#sName').focus(); return; }
  if (ds.a === 'cancelEdit') { UI.editId = null; UI.resetForm = true; render(); return; }
  if (ds.toggle) { const p = staffById(ds.toggle); if (p) { put('staff', { ...p, active: p.active === false }); syncAccess(); } return; }
  if (ds.up) { moveUp('staff', D().staff.filter(x => x.teamId === (staffById(ds.up) || {}).teamId), ds.up); return; }
  if (ds.delst) { const p = staffById(ds.delst); if (p && await ask(`Xoá hẳn ${p.name}? Nên dùng "Ẩn" nếu muốn giữ lịch cũ.`)) { del('staff', p.id); syncAccess(); } return; }
  if (ds.tedit) { UI.editTeam = ds.tedit; UI.resetForm = true; render(); $('#tName').focus(); return; }
  if (ds.a === 'cancelTeam') { UI.editTeam = null; UI.resetForm = true; render(); return; }
  if (ds.tup) { moveUp('teams', D().teams, ds.tup); return; }
  if (ds.tdel) { const tm = teamOf(ds.tdel); const n = D().staff.filter(p => p.teamId === ds.tdel).length; if (n) { toast(`Team còn ${n} người, hãy chuyển họ sang team khác trước`); return; } if (tm && await ask(`Xoá team ${tm.name}?`)) del('teams', tm.id); return; }
});
function moveUp(col, arr, id) {
  const all = [...arr].sort((a, b) => (a.order || 0) - (b.order || 0)); const i = all.findIndex(x => x.id === id); if (i <= 0) return;
  all.forEach((x, k) => x.order = k + 1); const a = all[i - 1], b = all[i]; [a.order, b.order] = [b.order, a.order];
  put(col, { ...a }); put(col, { ...b });
}
async function repeatWeek() {
  const prev = shiftYm(UI.month, -1); let pc;
  try { pc = await getMonth(prev); } catch (x) { pc = {}; }
  const pn = dim(prev), n = dim(UI.month), cur = JSON.parse(JSON.stringify(D().sched[UI.month] || {})); let added = 0;
  for (const p of activeStaff().filter(p => !UI.team || p.teamId === UI.team)) {
    const src = pc[p.id] || {}, pat = {};
    for (let d = pn - 6; d <= pn; d++) if (src[d]) pat[wdOf(prev, d)] = src[d];
    if (!Object.keys(pat).length) continue;
    const row = cur[p.id] || (cur[p.id] = {});
    for (let d = 1; d <= n; d++) { const c = pat[wdOf(UI.month, d)]; if (c && !row[d]) { row[d] = c; added++; } }
  }
  if (!added) { toast('Tuần cuối tháng trước chưa có ca nào để lặp'); return; }
  if (await ask(`Điền ${added} ô trống của ${ymLabel(UI.month)} theo tuần cuối tháng trước? (Chỉ điền ô trống, không ghi đè.)`)) setMonth(UI.month, cur);
}
function swapDay(cells, a, b, d) { const ca = codeAt(cells, a, d), cb = codeAt(cells, b, d); const ra = cells[a] || (cells[a] = {}), rb = cells[b] || (cells[b] = {}); if (cb) ra[d] = cb; else delete ra[d]; if (ca) rb[d] = ca; else delete rb[d]; }
async function applySwap(w) {
  const ma = ymOf(w.da), mb = ymOf(w.db); const A = await getMonth(ma); const B = ma === mb ? A : await getMonth(mb);
  swapDay(A, w.a, w.b, Number(w.da.slice(8))); if (w.db !== w.da) swapDay(B, w.a, w.b, Number(w.db.slice(8)));
  setMonth(ma, A); if (mb !== ma) setMonth(mb, B);
}

document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('td.c')) { e.preventDefault(); e.target.click(); } });
document.addEventListener('change', e => {
  const id = e.target.id;
  if (id === 'pSel') { UI.person = e.target.value; render(); }
  if (id === 'teamFilter') { UI.team = e.target.value; render(); }
  if (id === 'demoAs') { setDemoAs(e.target.value); seen = null; }
  if (['lStaff', 'lType', 'lFrom'].includes(id)) updRem();
});
document.addEventListener('submit', async e => {
  if (e.target.closest('dialog')) return;
  e.preventDefault(); const id = e.target.id;
  if (id === 'setupForm') { try { await setupFirst($('#setupName').value.trim()); } catch (x) { toast('Thiết lập không thành công: ' + (x.code || x.message)); } return; }
  if (id === 'lvForm') {
    let from = $('#lFrom').value, to = $('#lTo').value; if (!from || !to) return; if (to < from) [from, to] = [to, from];
    if (daysBetween(from, to).length > 60) { toast('Mỗi đơn tối đa 60 ngày'); return; }
    const sid = $('#lStaff').value, type = $('#lType').value;
    put('leaves', { id: uid('l'), staffId: sid, from, to, type, reason: $('#lWhy').value.trim().slice(0, 300), status: 'cho', createdAt: new Date().toISOString(), byEmail: lower(store.auth.email) });
    notify('mgr', `${nameOf(sid)} xin nghỉ ${fmtDs(from)}${to !== from ? '–' + fmtDs(to) : ''} (${type}).`, 'nghi');
    UI.lvTab = 'cho'; UI.resetForm = true; toast('Đã gửi đơn, chờ quản lý duyệt'); render(); return;
  }
  if (id === 'swForm') {
    const a = $('#wA').value, b = $('#wB').value, da = $('#wDa').value, db = $('#wDb').value;
    if (a === b) { toast('Hãy chọn hai người khác nhau'); return; } if (!da || !db) return;
    put('swaps', { id: uid('w'), a, b, da, db, reason: $('#wWhy').value.trim().slice(0, 200), status: 'cho', createdAt: new Date().toISOString(), byEmail: lower(store.auth.email) });
    const m = `${nameOf(a)} xin đổi ca với ${nameOf(b)} (${fmtDs(da)}${db !== da ? ' ⇄ ' + fmtDs(db) : ''}).`;
    notify('mgr', m, 'doica'); notify(b, m, 'doica');
    UI.resetForm = true; render(); toast('Đã gửi, chờ quản lý xác nhận'); return;
  }
  if (id === 'stForm') {
    const name = $('#sName').value.trim(); if (!name) return;
    const email = lower($('#sEmail').value);
    if (email && D().staff.some(x => x.id !== UI.editId && lower(x.email) === email)) { toast('Email này đã gắn với người khác'); return; }
    const ed = staffById(UI.editId);
    const o = ed ? { ...ed } : { id: uid('s'), order: D().staff.reduce((m, x) => Math.max(m, x.order || 0), 0) + 1, active: true };
    const an = $('#sAnn').value.trim();
    Object.assign(o, { name, teamId: $('#sTeam').value, position: $('#sPos').value.trim(), email, phone: $('#sPhone').value.trim(), isManager: $('#sMgr').checked });
    if (an === '') delete o.annual; else o.annual = Math.max(0, Math.min(60, Number(an) || 0));
    if (ed && ed.id === store.meId && ed.isManager && !o.isManager && !(await ask('Bạn đang bỏ quyền quản lý của chính mình. Tiếp tục?'))) return;
    UI.editId = null; UI.resetForm = true; put('staff', o); syncAccess(); toast(ed ? 'Đã lưu' : 'Đã thêm ' + name); return;
  }
  if (id === 'tmForm') {
    const name = $('#tName').value.trim(); if (!name) return; const et = teamOf(UI.editTeam);
    const o = et ? { ...et } : { id: uid('t'), order: D().teams.reduce((m, x) => Math.max(m, x.order || 0), 0) + 1 };
    Object.assign(o, { name, minStaff: Math.max(0, Math.min(50, Number($('#tMin').value) || 0)), color: $('#tColor').value });
    UI.editTeam = null; UI.resetForm = true; put('teams', o); toast('Đã lưu team'); return;
  }
  if (id === 'cfgForm') {
    const pre = $('#cPre').value.split(',').map(s => s.trim()).filter(Boolean).map(s => { const [a, b] = s.split('-'); const A = normTime(a), B = normTime(b); return A && B ? `${A}-${B}` : null; });
    if (pre.includes(null)) { toast('Mẫu giờ chưa đúng, ví dụ: 08:00-16:00'); return; }
    setCfg({ annual: Math.max(0, Math.min(60, Number($('#cAnn').value) || 0)), presets: [...new Set(pre)].slice(0, 12) }); UI.resetForm = true; render(); toast('Đã lưu cài đặt');
  }
});
window.addEventListener('hashchange', render);

init(() => { render(); pushNew(); });
watchMonth(UI.month);
