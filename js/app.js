import { store, init, put, del, setCfg, setOwners, loadNames, pinLogin, setPinHash, setMonth, getMonth, watchMonth, signIn, signOut, setupFirst, notify, syncAccess, setDemoAs, resetDemo, setErrorHandler, lower } from './store.js';
import { HOLIDAYS as HOL } from './holidays.js';
import { setupViec, vViec, viecClick, viecSubmit, showViecTab, soViec } from './viec.js';

/* ======================= tiện ích ======================= */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const toS = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayS = toS(new Date());
const ymOf = s => s.slice(0, 7);
const dim = ym => { const [y, m] = ym.split('-').map(Number); return new Date(y, m, 0).getDate(); };
const wdOf = (ym, d) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m - 1, d).getDay(); };
const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const wdS = s => parseD(s).getDay();
const shiftYm = (ym, k) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + k, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const ymLabel = ym => { const [y, m] = ym.split('-'); return `Tháng ${Number(m)}/${y}`; };
const addD = (s, k) => { const d = parseD(s); d.setDate(d.getDate() + k); return toS(d); };
const fmtD = s => { const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; };
const fmtDs = s => fmtD(s).slice(0, 5);
const daysBetween = (a, b) => { const out = []; let d = a; while (d <= b && out.length < 100) { out.push(d); d = addD(d, 1); } return out; };
const uid = p => (p || '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const WDL = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
const dayLong = s => `${WDL[wdS(s)]}, ${Number(s.slice(8))} tháng ${Number(s.slice(5, 7))}`;
const LTYPE = ['Nghỉ phép năm', 'Nghỉ ốm', 'Việc riêng', 'Nghỉ không lương'];
const ST = { cho: 'Chờ duyệt', duyet: 'Đã duyệt', tuchoi: 'Từ chối' };
const OFF = 'OFF';

/* Ca làm = "HH:MM-HH:MM", ca gãy nối bằng "+" ("08:00-12:00+17:00-21:00"), hoặc "OFF" (nghỉ tuần) */
const addMin = (t, m) => { const [h, mi] = t.split(':').map(Number); const x = (h * 60 + mi + m) % 1440; return `${pad(Math.floor(x / 60))}:${pad(x % 60)}`; };
const normTime = t => { const m = String(t || '').trim().match(/^(\d{1,2})(?:[:h.](\d{1,2}))?$/); if (!m) return null; const h = +m[1], mi = +(m[2] || 0); if (h > 23 || mi > 59) return null; return `${pad(h)}:${pad(mi)}`; };
// Làm thay team khác: thêm "@teamId" sau giờ ca, ví dụ "14:00-22:00@letan"
const bareCode = s => String(s || '').split('@')[0];
const coverOf = s => { const i = String(s || '').indexOf('@'); return i < 0 ? '' : String(s).slice(i + 1); };
const withCover = (code, team, home) => { const b = bareCode(code); return b && b !== OFF && team && team !== home ? `${b}@${team}` : b; };
const effTeam = (p, c) => coverOf(c) || (p && p.teamId) || '';
const parseShifts = s => (!s || s === OFF) ? [] : bareCode(s).split('+').map(x => { const [a, b] = x.split('-'); return a && b ? { a, b } : null; }).filter(Boolean);
const parseShift = s => parseShifts(s)[0] || null;
const shortT = t => { const [h, m] = t.split(':'); return m === '00' ? String(+h) : `${+h}:${m}`; };
const shiftShort = s => s === OFF ? 'Nghỉ' : parseShifts(s).map(p => `${shortT(p.a)}–${shortT(p.b)}`).join(', ');
const shiftLong = s => s === OFF ? 'Nghỉ tuần' : parseShifts(s).map(p => `${p.a} – ${p.b}`).join(' và ');
const isSplit = s => parseShifts(s).length > 1;
// Ô nhỏ (lịch tháng): mỗi khoảng giờ một dòng, luôn đủ chữ (ô rộng theo giờ dài nhất, người dùng không muốn tách 2 dòng).
const shiftCell = s => s === OFF ? 'Nghỉ' : parseShifts(s).map(p => `<span class="kg">${shortT(p.a)}-${shortT(p.b)}</span>`).join('');
const tone = s => s === OFF ? 'off' : parseShifts(s).length ? 'lam' : 'none'; // một màu cho ngày đi làm
const isWork = s => !!s && s !== OFF;
const hueOf = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const initials = n => { const w = String(n || '?').trim().split(/\s+/); return (w.length > 1 ? w[w.length - 2][0] + w[w.length - 1][0] : w[0].slice(0, 2)).toUpperCase(); };
const avt = p => `<span class="avt" style="--h:${hueOf(p ? p.id : '')}">${esc(initials(p ? p.name : '?'))}</span>`;

/* ======================= trạng thái giao diện ======================= */
const UI = { month: ymOf(todayS), day: todayS, team: '', brush: '', lvTab: 'cho', lichMode: 'ngay', cell: null };
const D = () => store.data;
let readIds = new Set();
try { readIds = new Set(JSON.parse(localStorage.getItem('naia-read') || '[]')); } catch (e) {}
const saveRead = () => { try { localStorage.setItem('naia-read', JSON.stringify([...readIds].slice(-400))); } catch (e) {} };
try { const m = localStorage.getItem('naia-lich-mode'); if (m === 'ngay' || m === 'thang') UI.lichMode = m; } catch (e) {}

function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2600); }
setErrorHandler(toast);
// nut: { co, khong, nguy } = chữ trên 2 nút; nguy = nút đồng ý làm mất dữ liệu nên nút an toàn được tô đậm
function ask(msg, withInput, { co = 'Đồng ý', khong = 'Huỷ', nguy = false } = {}) {
  return new Promise(r => {
    const d = $('#dlg'); $('#dlgMsg').innerHTML = esc(msg) + (withInput ? '<input id="dlgIn" class="o" maxlength="200">' : '');
    const done = v => { d.close(); r(v); };
    const yes = $('#dlgYes'), no = $('#dlgNo');
    yes.textContent = co; no.textContent = khong;
    yes.className = nguy ? 'nut-phu do' : 'nut-chinh'; no.className = nguy ? 'nut-chinh' : 'nut-phu';
    yes.onclick = () => done(withInput ? $('#dlgIn').value.trim() : true);
    no.onclick = () => done(withInput ? null : false);
    d.oncancel = e => { e.preventDefault(); no.onclick(); }; // phím Esc = Huỷ
    d.showModal();
  });
}

/* ======================= dữ liệu suy ra ======================= */
const teams = () => [...D().teams].sort((a, b) => (a.order || 0) - (b.order || 0));
const teamOf = id => D().teams.find(t => t.id === id);
// Cộng tác viên (staff.ctv) chỉ nhận việc: không nằm trong lịch, đơn từ, bảng tin nên không có trong activeStaff().
const ctvStaff = () => D().staff.filter(x => x.ctv && x.active !== false).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
const activeStaff = () => D().staff.filter(x => x.active !== false && !x.ctv).sort((a, b) => {
  const ta = teamOf(a.teamId), tb = teamOf(b.teamId);
  return ((ta && ta.order) || 99) - ((tb && tb.order) || 99) || (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name, 'vi');
});
const staffById = id => D().staff.find(x => x.id === id);
const nameOf = id => (staffById(id) || {}).name || '(đã xoá)';
const quota = p => Number(p && p.annual != null && p.annual !== '' ? p.annual : D().cfg.annual) || 0;
const usedAnnual = (sid, yr, ex) => D().leaves.filter(l => l.staffId === sid && l.status === 'duyet' && l.type === 'Nghỉ phép năm' && l.id !== ex).reduce((a, l) => a + daysBetween(l.from, l.to).filter(d => d.startsWith(yr)).length, 0);
const remain = (sid, yr) => quota(staffById(sid)) - usedAnnual(sid, yr);
function leaveMap() { const m = {}; for (const l of D().leaves) { if (l.status !== 'duyet') continue; for (const d of daysBetween(l.from, l.to)) (m[l.staffId] || (m[l.staffId] = {}))[d] = l; } return m; }
const codeAt = (cells, sid, d) => ((cells || {})[sid] || {})[d] || '';
const codeOn = (sid, ds) => codeAt(D().sched[ymOf(ds)], sid, Number(ds.slice(8)));
// Số người đi làm của team trong ngày. null = ngày chưa xếp lịch cho team (không cảnh báo).
function workers(teamId, ds, lm, extra) {
  const c = D().sched[ymOf(ds)]; if (!c) return null; const d = Number(ds.slice(8)); let n = 0, any = false;
  for (const p of activeStaff()) { const k = codeAt(c, p.id, d); const home = p.teamId === teamId, mine = effTeam(p, k) === teamId; if (!home && !mine) continue; if (k || (lm[p.id] && lm[p.id][ds])) any = true; if (!mine) continue; if (isWork(k) && !(lm[p.id] && lm[p.id][ds]) && p.id !== extra) n++; }
  return any ? n : null;
}
const shortTeams = (ds, lm) => teams().filter(t => { const w = workers(t.id, ds, lm); return w !== null && w < (Number(t.minStaff) || 0); });
const myNotifs = () => store.isCtv ? [] : D().notifs.filter(n => (n.to === 'all' || (n.to === 'mgr' && store.isMgr) || (store.meId && n.to === store.meId)) && !(n.by && n.by === store.meId));
const unread = () => myNotifs().filter(n => !readIds.has(n.id)).length;
const visibleLeaves = () => D().leaves.filter(l => store.isMgr || l.staffId === store.meId);
const visibleSwaps = () => D().swaps.filter(w => store.isMgr || w.a === store.meId || w.b === store.meId);

const isMine = o => (o.by && o.by === store.meId) || (store.mode === 'firebase' && !!o.byEmail && o.byEmail === lower(store.auth.email));
const myName = () => (staffById(store.meId) || {}).name || 'Admin';
const clip = (t, n = 80) => `“${t.slice(0, n)}${t.length > n ? '…' : ''}”`;
// Ghi chú theo ngày (teamId rỗng = tất cả)
const notesFor = (ds, teamId) => D().notes.filter(n => n.date === ds && (!n.teamId || !teamId || n.teamId === teamId)).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
const ICON_GC = `<svg class="ve sf" viewBox="0 0 56 56" aria-hidden="true"><path d="m48.777 9.977l1.688-1.735c.82-.82.82-1.969.023-2.742l-.54-.562c-.725-.727-1.874-.633-2.647.117L45.59 6.742ZM21.801 34.352l4.57-1.993l20.696-20.671l-3.212-3.165l-20.671 20.672l-2.11 4.407c-.187.398.281.937.727.75m-9.727 17.437H39.59c4.218 0 6.656-2.437 6.656-7.266V18.437l-3.773 3.774v22.125c0 2.437-1.313 3.68-2.93 3.68H12.144c-2.343 0-3.656-1.243-3.656-3.68V17.734c0-2.437 1.313-3.703 3.656-3.703h20.274l3.773-3.773H12.074c-4.875 0-7.36 2.437-7.36 7.265v27c0 4.852 2.485 7.266 7.36 7.266"/></svg>`;
const ICON_PIN = `<svg class="ve sf" viewBox="0 0 56 56" aria-hidden="true"><path d="M14.254 35.969h11.695v12.047c0 3.562 1.477 6.562 2.063 6.562s2.062-3 2.062-6.562V35.969h11.672c1.617 0 2.79-1.032 2.79-2.602c0-.984-.306-1.687-.985-2.414l-7.172-7.781c-.492-.516-.797-.89-.68-1.852l1.196-8.554c.07-.492.117-.774.539-1.078l5.765-4.172c1.29-.938 1.852-2.086 1.852-3.141c0-1.57-1.266-2.953-3.07-2.953H14.02c-1.805 0-3.07 1.383-3.07 2.953c0 1.055.562 2.203 1.827 3.14l5.766 4.173c.445.304.492.585.562 1.078l1.196 8.554c.117.961-.188 1.336-.68 1.852l-7.172 7.781c-.68.727-.984 1.43-.984 2.414c0 1.57 1.172 2.602 2.789 2.602"/></svg>`;
const noteItem = n => { const t = teamOf(n.teamId), tag = store.isMgr ? 'button' : 'div';
  return `<${tag} class="gc" ${store.isMgr ? `data-note="${esc(n.id)}"` : ''}>${ICON_GC}<div class="giua"><b>${esc(n.text)}</b><span>${t ? esc(t.name) : 'Tất cả'}</span></div></${tag}>`; };
// @nhắc tên: "@Họ Tên" đúng như trong danh sách nhân sự
const reEsc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const nameRe = () => { const ns = [...new Set(D().staff.map(p => p.name).filter(Boolean))].sort((a, b) => b.length - a.length); return ns.length ? new RegExp('@(' + ns.map(reEsc).join('|') + ')', 'g') : null; };
function richText(text) {
  const re = nameRe(); if (!re) return esc(text); let out = '', i = 0, m;
  while ((m = re.exec(text))) { out += esc(text.slice(i, m.index)) + `<span class="nhac">@${esc(m[1])}</span>`; i = m.index + m[0].length; }
  return out + esc(text.slice(i));
}
const mentionsIn = text => { const re = nameRe(); if (!re) return []; const ids = new Set(); let m; while ((m = re.exec(text))) { const p = activeStaff().find(x => x.name === m[1]); if (p) ids.add(p.id); } return [...ids]; };
const fold = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
function notifyMentions(text, where, view) {
  const ids = mentionsIn(text).filter(i => i !== store.meId);
  ids.forEach(i => notify(i, `${myName()} nhắc đến bạn ${where}: ${clip(text)}`, view));
  return ids;
}
// Bài của Owner (đăng từ app Naia Retreat): teams [] = tất cả; needAck = cần bấm "Đã đọc"; reads {staffId: giờ đọc}
// people [] = gửi riêng từng người (khi có thì bỏ qua teams): chỉ người nhận + Admin thấy.
const postTeams = x => (Array.isArray(x.teams) ? x.teams : []).filter(Boolean);
const postPeople = x => (Array.isArray(x.people) ? x.people : []).filter(Boolean);
const audience = x => postPeople(x).length ? activeStaff().filter(p => postPeople(x).includes(p.id)) : activeStaff().filter(p => !postTeams(x).length || postTeams(x).includes(p.teamId));
const forMe = x => store.isMgr || (postPeople(x).length ? postPeople(x).includes(store.meId) : !postTeams(x).length || postTeams(x).includes((staffById(store.meId) || {}).teamId));
const readAt = (x, sid) => (x.reads || {})[sid] || '';
const mustAck = x => !!(x.byOwner && x.needAck && store.meId && audience(x).some(p => p.id === store.meId) && !readAt(x, store.meId));
const postBy = x => x.byOwner ? 'Hương' : x.by ? nameOf(x.by) : 'Admin';
const avtOwner = `<span class="avt avt-owner" aria-hidden="true">H</span>`;
const hm = iso => { const t = new Date(iso); return isNaN(t) ? '' : `${pad(t.getHours())}:${pad(t.getMinutes())} ${pad(t.getDate())}/${pad(t.getMonth() + 1)}`; };
const postsSorted = () => [...D().posts].filter(forMe).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || String(b.createdAt).localeCompare(String(a.createdAt)));

/* ======================= khung trang ======================= */
const VIEWS = ['toi', 'lich', 'viec', 'tin', 'nghi', 'doica', 'nhansu', 'thongbao'];
const TITLES = { toi: 'Của tôi', lich: 'Lịch làm việc', viec: 'Việc của tôi', tin: 'Bảng tin', nghi: 'Nghỉ phép', doica: 'Đổi ca', nhansu: 'Nhân sự', thongbao: 'Thông báo' };
const view = () => { if (store.isCtv) return 'viec'; const h = location.hash.slice(1); const v = VIEWS.includes(h) ? h : 'toi'; return (v === 'nhansu' && !store.isMgr) || (v === 'viec' && !showViecTab()) ? 'toi' : v; };

function render() {
  const st = store.auth.state;
  $('#ngayTren').textContent = dayLong(todayS);
  if (st !== 'ok') { $('#nav').hidden = true; $('#nutDau').hidden = true; $('#tieuDe').textContent = 'Lịch làm việc và Thông báo'; $('#tieuDe').classList.add('dai'); $('#main').className = ''; $('#main').innerHTML = gate(st); return; }
  // Cộng tác viên chỉ có 1 màn: không cần thanh dưới và chuông
  $('#nav').hidden = store.isCtv; $('#nutDau').hidden = false; $('#nutChuong').hidden = store.isCtv;
  document.body.classList.toggle('ctv', store.isCtv);
  const v = view();
  $('#tieuDe').textContent = TITLES[v]; $('#tieuDe').classList.remove('dai');
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.v === (v === 'doica' ? 'nghi' : !store.isMgr && (v === 'nghi') ? 'toi' : v)));
  $('#navNs').hidden = !store.isMgr;
  $('#navDon').hidden = !store.isMgr; // nhân viên: đơn nằm trong Của tôi
  $('#navViec').hidden = !showViecTab(); // việc Hương giao: chỉ người có việc, team Marketing, Admin
  const badge = (el, n) => { el.hidden = !n; el.textContent = n > 9 ? '9+' : n; };
  badge($('#soTin'), postsSorted().filter(mustAck).length);
  badge($('#soViec'), v === 'viec' ? 0 : soViec());
  badge($('#soDon'), store.isMgr ? D().leaves.filter(l => l.status === 'cho').length + D().swaps.filter(w => w.status === 'cho').length : 0);
  $('#chamTb').hidden = !unread() || v === 'thongbao';
  let h = '';
  if (store.error) h += `<p class="bao do">${esc(store.error)}</p>`;
  if (!store.ready) h += `<p class="trong">Đang tải dữ liệu…</p>`;
  if (store.mode === 'firebase' && !store.meId && !store.isMgr) h += `<p class="bao do">Gmail ${esc(store.auth.email)} chưa gắn với nhân viên nào. Nhờ Admin kiểm tra lại.</p>`;
  h += ({ toi: vToi, lich: vLich, viec: vViec, tin: vTin, nghi: vNghi, doica: vDoiCa, nhansu: vNhanSu, thongbao: vThongBao })[v]();
  const oldB = document.querySelector('.bang'), keep = oldB && UI.bangYm === UI.month ? oldB.scrollLeft : null;
  $('#main').className = v === 'lich' && UI.lichMode === 'thang' ? 'rong' : '';
  $('#main').innerHTML = h;
  const bang = document.querySelector('.bang');
  if (bang) { // giữ chỗ đang cuộn; lần đầu mở tháng này thì cuộn tới cột hôm nay
    if (keep !== null) bang.scrollLeft = keep;
    else { const th = bang.querySelector('th.nay'), nm = bang.querySelector('th.nm'); if (th && nm) bang.scrollLeft = th.offsetLeft - nm.offsetWidth - th.offsetWidth; }
    UI.bangYm = UI.month;
  } else UI.bangYm = null;
  if (v === 'lich' && UI.lichMode === 'ngay') { const b = document.querySelector('.dai-ngay .chon'); if (b) b.parentElement.scrollLeft = b.offsetLeft - b.parentElement.clientWidth / 2 + b.clientWidth / 2; }
  document.querySelectorAll('.ke-ngang').forEach(k => { const c = k.querySelector('.chon'); if (c && c.offsetLeft + c.offsetWidth > k.clientWidth) k.scrollLeft = c.offsetLeft - 16; });
  if (v === 'thongbao') markAllRead();
}

function gate(st) {
  const logo = `<img src="icons/icon-192.png" alt="">`;
  if (st === 'pick') return pickScreen();
  if (st === 'loading') return `<div class="cong">${logo}<p>Đang kiểm tra đăng nhập…</p></div>`;
  if (st === 'error') return `<div class="cong">${logo}<h2>Có lỗi</h2><p>${esc(store.error)}</p></div>`;
  if (st === 'signedout') { // nhân viên chọn tên + PIN (máy chủ kiểm tra); Admin / Owner đăng nhập Google
    const nm = store.names, gg = `<div class="dn-gg"><p class="ghi">Admin đăng nhập bằng Google:</p><button class="nut-phu" data-a="signin">Đăng nhập bằng Google</button></div>`;
    if (!nm) { loadNames(); return `<div class="cong">${logo}<p>Đang tải danh sách…</p></div>`; }
    if (nm.state === 'loading') return `<div class="cong">${logo}<p>Đang tải danh sách…</p></div>`;
    if (nm.state === 'error') return `<div class="cong">${logo}<h2>Chưa tải được danh sách</h2><p>${esc(nm.msg)}</p><button class="nut-chinh" data-a="reloadNames">Thử lại</button>${gg}</div>`;
    return pickScreen(nm.staff, nm.teams) + gg;
  }
  if (st === 'noaccess') return `<div class="cong">${logo}<h2>Chưa có quyền vào app</h2><p>Gmail <b>${esc(store.auth.email)}</b> chưa có trong danh sách nhân sự Naia. Gửi email này cho Admin để được thêm, rồi mở lại app.</p><button class="nut-phu" data-a="signout">Dùng Gmail khác</button></div>`;
  if (st === 'setup') return `<div class="cong">${logo}<h2>Thiết lập lần đầu</h2><p>Bạn (<b>${esc(store.auth.email)}</b>) sẽ là Admin đầu tiên. App tạo sẵn 6 team: Sale online, Marketing, Spa, Bếp, Lễ Tân, Housekeeping.</p><form id="setupForm" class="form"><label class="truong">Tên của bạn<input id="setupName" required maxlength="60" value="${esc(store.auth.name)}"></label><button class="nut-chinh ca-dong" type="submit">Bắt đầu</button></form></div>`;
  return '';
}

const caPill = (code, lv) => lv ? `<span class="ca t-phep ${isWork(code) ? 't-clash' : ''}">${esc(lv.type === 'Nghỉ phép năm' ? 'Nghỉ phép' : lv.type)}</span>` : code ? `<span class="ca t-${tone(code)}">${esc(shiftLong(code))}</span>${coverOf(code) && teamOf(coverOf(code)) ? `<span class="lt-nhan">Làm thay ${esc(teamOf(coverOf(code)).name)}</span>` : ''}` : `<span class="ca t-none">Chưa xếp</span>`;
const ngayO = ds => { const w = wdS(ds); return `<span class="ngay-o ${HOL[ds] ? 'le' : w === 0 ? 'cn' : ''}"><span>${WD[w]}</span><b>${Number(ds.slice(8))}</b></span>`; };

/* ======================= Chọn tài khoản ======================= */
function pickScreen(ds, ts) {
  const list = ds || [...activeStaff(), ...ctvStaff()], tms = ts ? [...ts].sort((a, b) => (a.order || 0) - (b.order || 0)) : teams(), tOf = id => tms.find(t => t.id === id);
  let h = `<div class="chon-tk"><img class="logo-tk" src="icons/icon-192.png" alt=""><h2>Chọn tài khoản của bạn</h2><p class="ghi">Bấm vào tên mình rồi nhập mã PIN (mặc định 0000). Máy này sẽ nhớ cho lần sau.</p>
<input id="timTen" class="o tim" type="search" placeholder="Tìm tên…" autocomplete="off" aria-label="Tìm tên">`;
  for (const t of [...tms, { id: '__none', name: 'Khác' }]) {
    const ppl = list.filter(p => t.id === '__none' ? !tOf(p.teamId) : p.teamId === t.id).sort((a, b) => !!a.ctv - !!b.ctv || (a.order || 0) - (b.order || 0)); if (!ppl.length) continue;
    h += `<div class="nhom-tk"><div class="team-dau"><i style="background:${esc(t.color || '#888')}"></i><b>${esc(t.name)}</b></div><div class="ds">${ppl.map(p => `<button class="dong" data-acc="${esc(p.id)}" data-ten="${esc(fold(p.name))}">${avt(p)}<div class="giua"><b>${esc(p.name)}</b><span>${esc(p.position || '')}</span></div><div class="phai">${p.isManager ? '<span class="nhan n-ql">Admin</span>' : p.ctv ? '<span class="nhan xam">Cộng tác viên</span>' : ''}</div><span class="mui">›</span></button>`).join('')}</div></div>`;
  }
  return h + `<p class="trong" id="khongThay" hidden>Không thấy tên. Nhờ Admin thêm bạn vào Nhân sự.</p></div>`;
}
/* Mã PIN 4 số: chưa đổi thì mặc định 0000; chỉ Admin đổi được (Nhân sự > bấm vào người). */
const PIN_MACDINH = '0000';
async function hashPin(id, pin) {
  const data = new TextEncoder().encode(`naia-lich:${id}:${pin}`);
  try { const buf = await crypto.subtle.digest('SHA-256', data); return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join(''); }
  catch (e) { let h = 0; for (const c of data) h = (h * 31 + c) >>> 0; return 'x' + h.toString(16); }
}
const pinDaDoi = p => store.mode === 'firebase' ? !!(D().pins || {})[p.id] : !!p.pinHash;
const pinOk = async (p, pin) => p.pinHash ? (await hashPin(p.id, pin)) === p.pinHash : pin === PIN_MACDINH;
let PIN = null; // { id, buf }
const pickPerson = id => store.mode === 'firebase' && store.auth.state !== 'ok' ? ((store.names || {}).staff || []).find(p => p.id === id) : staffById(id);
function sheetPin(id) {
  const p = pickPerson(id); if (!p) return;
  PIN = { id, buf: '' };
  openSheet(p.name, `<div class="pin">${avt(p)}<p class="pin-tieu">Nhập mã PIN 4 số</p><div class="pin-cham" id="pinCham">${'<i></i>'.repeat(4)}</div><p class="pin-loi" id="pinLoi"></p>
<div class="ban-phim">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-so="${n}">${n}</button>`).join('')}<span></span><button type="button" data-so="0">0</button><button type="button" data-so="x" aria-label="Xoá">⌫</button></div>
<p class="ghi" style="text-align:center">Quên mã? Nhờ Admin đặt lại.</p></div>`);
}
function updPin(err) {
  if (!PIN || !$('#pinCham')) return;
  document.querySelectorAll('#pinCham i').forEach((d, i) => d.classList.toggle('co', i < PIN.buf.length));
  $('#pinLoi').textContent = err || '';
  if (err) { const c = $('#pinCham'); c.classList.remove('rung'); void c.offsetWidth; c.classList.add('rung'); }
}
const LOCK = 'naia-pin-khoa';
async function pinDigit(k) {
  if (!PIN || PIN.wait) return;
  if (k === 'x') { PIN.buf = PIN.buf.slice(0, -1); updPin(); return; }
  if (PIN.buf.length >= 4) return;
  PIN.buf += k; updPin(); if (PIN.buf.length < 4) return;
  if (store.mode === 'firebase') { // máy chủ kiểm tra PIN rồi cho đăng nhập
    const id = PIN.id, p = pickPerson(id); PIN.wait = true; updPin(); $('#pinLoi').textContent = 'Đang kiểm tra…';
    const err = await pinLogin(id, PIN.buf);
    if (!PIN || PIN.id !== id) return;
    if (!err) { PIN = null; closeSheet(); seen = null; location.hash = '#toi'; toast(`Xin chào ${p ? p.name : ''}!`); setTimeout(installHint, 600); return; }
    PIN.buf = ''; PIN.wait = false; updPin(err); return;
  }
  const p = staffById(PIN.id); let lk = {}; try { lk = JSON.parse(localStorage.getItem(LOCK) || '{}'); } catch (e) {}
  const m = lk[p.id] || { n: 0, until: 0 };
  if (Date.now() < m.until) { PIN.buf = ''; updPin(`Sai nhiều lần. Thử lại sau ${Math.ceil((m.until - Date.now()) / 1000)} giây.`); return; }
  if (await pinOk(p, PIN.buf)) { delete lk[p.id]; try { localStorage.setItem(LOCK, JSON.stringify(lk)); } catch (e) {} loginAs(p); return; }
  m.n++; if (m.n >= 5) { m.until = Date.now() + 60000; m.n = 0; } lk[p.id] = m; try { localStorage.setItem(LOCK, JSON.stringify(lk)); } catch (e) {}
  PIN.buf = ''; updPin('Sai mã PIN, thử lại.');
}
function loginAs(p) { PIN = null; closeSheet(); seen = null; setDemoAs(p.id); location.hash = '#toi'; toast(`Xin chào ${p.name}!`); setTimeout(installHint, 400); }
// Hướng dẫn cài lên màn hình chính: chỉ hiện 1 lần trên mỗi máy, và không hiện khi đã mở từ màn hình chính
function installHint() {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  try { if (standalone || localStorage.getItem('naia-da-huong-dan')) return; localStorage.setItem('naia-da-huong-dan', '1'); } catch (e) { return; }
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  openSheet('Cài app lên điện thoại', `<p style="font-size:17px;line-height:1.5;margin:0 0 12px">Thêm app vào màn hình chính để lần sau bấm vào là mở ngay, giống app thật.</p>
<ol class="buoc">${ios ? '<li>Bấm nút <b>Chia sẻ</b> (ô vuông có mũi tên lên) ở dưới màn hình Safari.</li><li>Chọn <b>Thêm vào MH chính</b>.</li><li>Bấm <b>Thêm</b>.</li>' : '<li>Bấm dấu <b>⋮</b> ở góc trên Chrome.</li><li>Chọn <b>Thêm vào màn hình chính</b> (hoặc <b>Cài đặt ứng dụng</b>).</li><li>Bấm <b>Thêm</b>.</li>'}</ol>
<button class="nut-chinh ca-dong" data-a="closeSheet">Đã hiểu</button>`);
}

/* ======================= Của tôi ======================= */
const ICON_NGHI = `<svg class="ve sf" viewBox="0 0 56 56" aria-hidden="true"><path d="M7.785 30.672c.703 0 1.195-.516 1.594-1.125c1.312-1.992 2.86-3.235 5.18-3.235c2.343 0 3.703 1.22 4.851 3.211c.375.657.797 1.149 1.5 1.149s1.149-.492 1.5-1.125c.774-1.383 2.11-2.485 3.61-3.024v19.829c0 1.828-1.29 3.257-3.258 3.257c-1.922 0-3.211-1.453-3.211-3.257c0-1.43-.89-2.25-2.016-2.25c-1.101 0-1.945.82-1.945 2.25c0 4.007 3.047 7.195 7.172 7.195c4.148 0 7.218-3.188 7.218-7.195V26.523a6.94 6.94 0 0 1 3.61 3.024c.351.633.773 1.125 1.5 1.125c.703 0 1.125-.492 1.5-1.149c1.148-1.968 2.508-3.21 4.851-3.21c2.32 0 3.891 1.218 5.18 3.234c.398.61.89 1.125 1.594 1.125c.96 0 1.875-.774 1.875-2.04c0-8.366-6.328-19.968-20.11-21V4.54c0-1.242-.843-2.086-1.992-2.086c-1.125 0-1.968.844-1.968 2.086v3.094c-13.782 1.031-20.11 12.633-20.11 21c0 1.265.89 2.039 1.875 2.039m26.93-4.406c-1.383-2.04-3.938-3.516-6.727-3.516c-2.765 0-5.32 1.477-6.703 3.516c-.117.187-.164.257-.281.257c-.094 0-.188-.07-.281-.257c-1.313-2.344-3.493-3.399-5.696-3.399c-2.343 0-4.265 1.219-5.39 2.813c1.242-6.07 7.218-14.508 18.351-14.508c11.157 0 17.133 8.437 18.375 14.508c-1.125-1.594-3.047-2.813-5.39-2.813c-2.203 0-4.407 1.055-5.696 3.399c-.117.187-.187.257-.28.257c-.118 0-.165-.07-.282-.257"/></svg>`;
const ICON_DOI = `<svg class="ve sf" viewBox="0 0 56 56" aria-hidden="true"><path d="M50.148 16.363c0-1.218-.867-2.11-2.085-2.11H17.664l-5.508.259l4.454-3.797l6.75-6.61c.374-.351.562-.82.562-1.43c0-1.194-.82-2.062-2.062-2.062c-.516 0-1.126.258-1.524.657L6.555 14.793c-.469.445-.703.984-.703 1.57c0 .563.234 1.102.703 1.547l13.781 13.547a2.27 2.27 0 0 0 1.524.633c1.242 0 2.062-.844 2.062-2.063c0-.609-.188-1.054-.562-1.43l-6.75-6.585l-4.454-3.797l5.508.234h30.399c1.218 0 2.085-.867 2.085-2.086m0 23.274a2.04 2.04 0 0 0-.703-1.57l-13.78-13.524c-.4-.398-1.009-.656-1.5-.656c-1.267 0-2.087.867-2.087 2.086c0 .586.211 1.054.586 1.43l6.75 6.585l4.43 3.797l-5.485-.234H7.938c-1.196 0-2.086.867-2.086 2.086s.89 2.086 2.086 2.086H38.36l5.484-.235l-4.43 3.797l-6.75 6.586a1.94 1.94 0 0 0-.586 1.43c0 1.218.82 2.086 2.086 2.086c.492 0 1.102-.258 1.5-.657l13.781-13.523a2.04 2.04 0 0 0 .703-1.57"/></svg>`;
function vToi() {
  let h = '';
  const lm = leaveMap();
  const me = staffById(store.meId);
  // 1. Hôm nay (quan trọng nhất, luôn ở trên cùng)
  const chuaDoc = postsSorted().filter(mustAck);
  if (chuaDoc.length) h += `<a class="owner-bao" href="#tin"><span class="avt avt-owner" aria-hidden="true">H</span><div class="giua"><small>Thông báo từ Hương${chuaDoc.length > 1 ? ` · ${chuaDoc.length} bài chưa đọc` : ''}</small><b>${richText(chuaDoc[0].text)}</b><span>Bấm để đọc và xác nhận “Đã đọc”</span></div><span class="mui">›</span></a>`;
  if (me) {
    const c = codeOn(me.id, todayS), lv = lm[me.id] && lm[me.id][todayS], t = teamOf(me.teamId);
    const big = lv ? `<div class="gio chu">${esc(lv.type)}</div>` : isWork(c) ? `<div class="gio">${esc(shiftLong(c))}</div>${teamOf(coverOf(c)) ? `<span class="le lt">Làm thay ${esc(teamOf(coverOf(c)).name)}</span>` : ''}` : c === OFF ? `<div class="gio chu">Hôm nay nghỉ</div>` : `<div class="gio chu">Chưa có ca</div>`;
    h += `<div class="hom-nay" style="margin-top:4px"><div class="nhan">Ca hôm nay của ${esc(me.name)}</div>${big}${(n => n && n.left <= 180 ? `<span class="sap-ca">Vào ca sau ${n.left >= 60 ? Math.floor(n.left / 60) + ' giờ ' : ''}${n.left % 60 ? (n.left % 60) + ' phút' : ''}</span>` : '')(nextStart(me.id))}${HOL[todayS] ? `<span class="le">${esc(HOL[todayS])}</span>` : ''}</div>`;
    const nt = notesFor(todayS, me.teamId); if (nt.length) h += `<div class="gc-ds" style="margin-top:10px">${nt.map(noteItem).join('')}</div>`;
    // 2. Hai việc hay làm nhất: nút to, có hình
    h += `<div class="nut-lon"><button data-a="xinnghi">${ICON_NGHI}<span>Xin nghỉ</span></button><button data-a="xindoi">${ICON_DOI}<span>Xin đổi ca</span></button></div>`;
  }
  // 3. Việc Admin cần xử lý
  if (store.isMgr) {
    const pl = D().leaves.filter(l => l.status === 'cho').length, ps = D().swaps.filter(w => w.status === 'cho').length;
    const sT = shortTeams(todayS, lm), sM = shortTeams(addD(todayS, 1), lm);
    const items = [];
    if (pl) items.push(`<a class="dong" href="#nghi"><div class="giua"><b>${pl} đơn xin nghỉ chờ duyệt</b><span>Bấm để xem và duyệt</span></div><span class="mui">›</span></a>`);
    if (ps) items.push(`<a class="dong" href="#doica"><div class="giua"><b>${ps} đơn đổi ca chờ duyệt</b><span>Bấm để xem và duyệt</span></div><span class="mui">›</span></a>`);
    if (sT.length) items.push(`<button class="dong" data-goday="${todayS}"><div class="giua"><b class="do">Hôm nay thiếu người</b><span>${esc(sT.map(t => t.name).join(', '))}</span></div><span class="mui">›</span></button>`);
    if (sM.length) items.push(`<button class="dong" data-goday="${addD(todayS, 1)}"><div class="giua"><b class="do">Ngày mai thiếu người</b><span>${esc(sM.map(t => t.name).join(', '))}</span></div><span class="mui">›</span></button>`);
    if (items.length) h += `<div class="dau-nhom" style="margin-top:${h ? 18 : 8}px"><h2>Admin cần xử lý</h2></div><div class="ds">${items.join('')}</div>`;
  }
  // 4. Thông báo đã ghim
  const pins = postsSorted().filter(x => x.pinned && !mustAck(x)).slice(0, 2);
  if (pins.length) h += `<div class="dau-nhom"><h2>Thông báo</h2><a class="xem" href="#tin">Xem tất cả</a></div>${pins.map(x => `<a class="ghim-the" href="#tin">${ICON_PIN}<div class="giua"><b>${richText(x.text)}</b><span>${esc(postBy(x))} · ${esc(ago(x.createdAt))}</span></div></a>`).join('')}`;
  if (!me) return h + (store.isMgr ? `<p class="trong">Tài khoản Admin chưa gắn với nhân viên nào nên không có lịch riêng. Xem lịch cả team ở mục Lịch.</p>` : '');
  // 5. Tuần tới
  let rows = '';
  for (let k = 1; k <= 7; k++) {
    const ds = addD(todayS, k), cc = codeOn(me.id, ds), l2 = lm[me.id] && lm[me.id][ds];
    const gn = notesFor(ds, me.teamId).map(n => n.text).join(' · ');
    rows += `<div class="dong">${ngayO(ds)}<div class="giua"><b>${k === 1 ? 'Ngày mai' : WDL[wdS(ds)]}</b>${HOL[ds] ? `<span class="do">${esc(HOL[ds])}</span>` : ''}${gn ? `<span class="gc-nho">${ICON_GC}${esc(gn)}</span>` : ''}</div><div class="phai">${caPill(cc, l2)}</div></div>`;
  }
  h += `<div class="dau-nhom"><h2>7 ngày tới</h2></div><div class="ds">${rows}</div>`;
  if (!store.isMgr) h += donCuaToi(me.id);
  // 6. Cả tháng: một dòng tóm tắt + lịch
  const ym = UI.month, n = dim(ym), r = (D().sched[ym] || {})[me.id] || {};
  let work = 0, off = 0; for (let d = 1; d <= n; d++) { if (isWork(r[d])) work++; if (r[d] === OFF) off++; }
  const yr = ym.slice(0, 4), rem = remain(me.id, yr);
  h += `<div class="dau-nhom"><h2>${ymLabel(ym)}</h2><span><button class="nut-phu nho" data-a="prev" aria-label="Tháng trước">‹</button> <button class="nut-phu nho" data-a="next" aria-label="Tháng sau">›</button></span></div>`;
  h += `<div class="tom-tat"><span><b>${work}</b> ngày làm</span><span><b>${off}</b> ngày nghỉ</span><span class="${rem < 0 ? 'do' : ''}"><b>${rem}</b> ngày phép còn</span></div>`;
  h += `<div style="margin-top:10px">${calFor(me.id)}</div>`;
  if (store.isMgr) h += `<div class="hang-nut"><button class="nut-phu" data-a="copyme">Gửi lịch của tôi qua Zalo</button></div>`;
  return h;
}
// Đơn của tôi: đơn đang chờ + đơn đã có kết quả trong 30 ngày gần đây (tối đa 6)
function donCuaToi(sid) {
  const since = addD(todayS, -30);
  const L = D().leaves.filter(l => l.staffId === sid && (l.status === 'cho' || l.to >= since)).map(l => ({ k: 'nghi', id: l.id, st: l.status, at: l.createdAt, t: `Xin nghỉ ${range(l)}`, sub: l.type, note: l.note }));
  const W = D().swaps.filter(w => (w.a === sid || w.b === sid) && (w.status === 'cho' || (w.db || w.da) >= since)).map(w => ({ k: 'doica', id: w.id, st: w.status, at: w.createdAt, t: `Đổi ca ${fmtDs(w.da)}${w.db !== w.da ? ' và ' + fmtDs(w.db) : ''}`, sub: `Với ${nameOf(w.a === sid ? w.b : w.a)}`, note: w.note }));
  const list = [...L, ...W].sort((a, b) => (a.st === 'cho' ? 0 : 1) - (b.st === 'cho' ? 0 : 1) || String(b.at).localeCompare(String(a.at))).slice(0, 6);
  if (!list.length) return '';
  return `<div class="dau-nhom"><h2>Đơn của tôi</h2></div><div class="ds">${list.map(x => `<a class="dong" href="#${x.k}"><div class="giua"><b>${esc(x.t)}</b><span>${esc(x.st === 'tuchoi' && x.note ? 'Lý do: ' + x.note : x.sub)}</span></div><span class="nhan n-${esc(x.st)}">${esc(ST[x.st] || x.st)}</span><span class="mui">›</span></a>`).join('')}</div>`;
}
function calFor(sid) {
  const ym = UI.month, n = dim(ym), r = (D().sched[ym] || {})[sid] || {}, lm = leaveMap()[sid] || {};
  let h = `<div class="cal">${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(x => `<div class="h">${x}</div>`).join('')}`;
  const first = (wdOf(ym, 1) + 6) % 7; for (let i = 0; i < first; i++) h += `<div class="d x"></div>`;
  for (let d = 1; d <= n; d++) {
    const ds = `${ym}-${pad(d)}`, c = r[d], lv = lm[ds];
    const pill = lv ? `<span class="ca t-phep">Phép</span>` : c ? `<span class="ca t-${tone(c)} ${isSplit(c) ? 'gay' : ''}">${isSplit(c) ? shiftCell(c) : esc(shiftShort(c))}</span>` : '';
    h += `<div class="d ${ds === todayS ? 'nay' : ''} ${HOL[ds] ? 'le' : ''}" title="${esc(HOL[ds] || '')}"><span class="n">${d}</span>${pill}</div>`;
  }
  return h + `</div>`;
}

/* ======================= Lịch (ngày / tháng) ======================= */
function teamChips() {
  return `<div class="ke-ngang"><button class="chip ${!UI.team ? 'chon' : ''}" data-team="">Tất cả</button>${teams().map(t => `<button class="chip ${UI.team === t.id ? 'chon' : ''}" data-team="${esc(t.id)}"><i style="background:${esc(t.color || '#888')}"></i>${esc(t.name)}</button>`).join('')}</div>`;
}
function vLich() {
  if (!UI.teamInit) { UI.teamInit = true; const me = staffById(store.meId); if (!store.isMgr && me && teamOf(me.teamId)) UI.team = me.teamId; } // nhân viên: mặc định xem team mình
  if (!store.isMgr) UI.lichMode = 'thang'; // nhân viên: chỉ xem Cả tháng, không có Theo ngày
  let h = store.isMgr ? `<div class="phan-doan" role="group" aria-label="Kiểu xem"><button class="${UI.lichMode === 'ngay' ? 'chon' : ''}" data-mode="ngay">Theo ngày</button><button class="${UI.lichMode === 'thang' ? 'chon' : ''}" data-mode="thang">Cả tháng</button></div>` : '';
  h += teamChips();
  return h + (UI.lichMode === 'thang' ? vThang() : vNgay());
}
function vNgay() {
  if (ymOf(UI.day) !== UI.month) UI.day = UI.month === ymOf(todayS) ? todayS : `${UI.month}-01`;
  const ym = UI.month, n = dim(ym), lm = leaveMap(), ds = UI.day;
  let h = `<div class="thang-bar"><b>${ymLabel(ym)}</b>${ds !== todayS ? '<button class="nay" data-a="now">Hôm nay</button>' : ''}<button data-a="prev" aria-label="Tháng trước">‹</button><button data-a="next" aria-label="Tháng sau">›</button></div>`;
  h += `<div class="dai-ngay">`;
  for (let d = 1; d <= n; d++) { const s = `${ym}-${pad(d)}`; const sh = shortTeams(s, lm).filter(t => !UI.team || t.id === UI.team).length; h += `<button class="${s === ds ? 'chon' : ''} ${s === todayS ? 'nay' : ''} ${HOL[s] ? 'le' : ''} ${sh ? 'thieu' : ''} ${notesFor(s, UI.team).length ? 'co-gc' : ''}" data-day="${s}" aria-label="${esc(dayLong(s))}"><span>${s === todayS ? 'Nay' : HOL[s] ? 'Lễ' : WD[wdS(s)]}</span><b>${d}</b></button>`; }
  h += `</div>`;
  h += `<div class="dau-nhom" style="margin-top:12px"><h2>${esc(dayLong(ds))}${ds === todayS ? ' <span class="la-nay">Hôm nay</span>' : ''}</h2></div>`;
  if (HOL[ds]) h += `<p class="bao do"><b>${esc(HOL[ds])}</b> · ngày lễ</p>`;
  const nt = notesFor(ds, UI.team);
  if (nt.length || store.isMgr) h += `<div class="gc-ds">${nt.map(noteItem).join('')}${store.isMgr ? `<button class="them-gc" data-addnote="${ds}">+ Ghi chú cho ngày này</button>` : ''}</div>`;
  const all = activeStaff(), guestOf = (p, tid) => p.teamId !== tid && coverOf(codeOn(p.id, ds)) === tid && isWork(codeOn(p.id, ds));
  const staff = all.filter(p => !UI.team || p.teamId === UI.team || guestOf(p, UI.team));
  if (!staff.length) return h + `<p class="trong">Chưa có nhân sự${UI.team ? ' trong team này' : ''}.</p>`;
  for (const t of [...teams(), { id: '__none', name: 'Chưa chọn team', color: '#888', minStaff: 0 }]) {
    if (UI.team && t.id !== UI.team) continue;
    const ppl = t.id === '__none' ? staff.filter(p => !teamOf(p.teamId)) : [...staff.filter(p => p.teamId === t.id), ...all.filter(p => guestOf(p, t.id))]; if (!ppl.length) continue;
    const w = t.id === '__none' ? null : workers(t.id, ds, lm), min = Number(t.minStaff) || 0;
    const cnt = ppl.filter(p => { const c = codeOn(p.id, ds); return isWork(c) && !(lm[p.id] && lm[p.id][ds]) && (t.id === '__none' || effTeam(p, c) === t.id); }).length;
    h += `<div class="team-dau"><i style="background:${esc(t.color || '#888')}"></i><b>${esc(t.name)}</b><span class="dem ${w !== null && w < min ? 'thieu' : w !== null && min ? 'du' : ''}">${cnt}${min ? '/' + min : ''} đi làm</span></div><div class="ds">`;
    const key = p => { const c = codeOn(p.id, ds); return isWork(c) ? c : 'z' + c; };
    for (const p of [...ppl].sort((a, b) => key(a).localeCompare(key(b)))) {
      const c = codeOn(p.id, ds), lv = lm[p.id] && lm[p.id][ds];
      const tag = store.isMgr ? 'button' : 'div';
      h += `<${tag} class="dong" ${store.isMgr ? `data-edit-cell="${esc(p.id)}|${ds}"` : ''}>${avt(p)}<div class="giua"><b>${esc(p.name)}</b><span>${p.teamId !== t.id && t.id !== '__none' ? `Từ ${esc((teamOf(p.teamId) || {}).name || '?')} sang làm thay` : esc(p.position || '')}</span></div><div class="phai">${caPill(c, lv)}</div>${store.isMgr ? '<span class="mui">›</span>' : ''}</${tag}>`;
    }
    h += `</div>`;
  }
  if (store.isMgr) h += `<p class="ghi" style="margin:6px 2px">Bấm vào một người để nhập giờ ca. Muốn xếp nhanh nhiều ngày, chọn "Cả tháng" ở trên.</p>`;
  return h;
}
function vThang() {
  const ym = UI.month, n = dim(ym), lm = leaveMap(), cells = D().sched[ym] || {};
  const all = activeStaff(), covers = (p, tid) => p.teamId !== tid && Object.values(cells[p.id] || {}).some(c => coverOf(c) === tid);
  const staff = all.filter(p => !UI.team || p.teamId === UI.team || covers(p, UI.team));
  let h = `<div class="thang-bar"><b>${ymLabel(ym)}</b>${ym !== ymOf(todayS) ? '<button class="nay" data-a="now">Tháng này</button>' : ''}<button data-a="prev" aria-label="Tháng trước">‹</button><button data-a="next" aria-label="Tháng sau">›</button></div>`;
  if (store.isMgr) {
    const pre = D().cfg.presets || [];
    h += `<p class="ghi" style="margin:4px 2px 6px">Bấm vào ô để nhập giờ. Muốn tô nhanh: chọn một mẫu giờ rồi bấm vào các ô.</p><div class="co-ve"><button class="chip ${UI.brush === '' ? 'chon' : ''}" data-brush="">Tắt tô</button>${pre.map(s => `<button class="chip t-${tone(s)} ${UI.brush === s ? 'chon' : ''}" data-brush="${esc(s)}">${esc(shiftShort(s))}</button>`).join('')}<button class="chip t-off ${UI.brush === OFF ? 'chon' : ''}" data-brush="${OFF}">Nghỉ</button></div>`;
  }
  if (!staff.length) return h + `<p class="trong">Chưa có nhân sự.</p>`;
  let head = `<thead><tr><th class="nm">Nhân viên</th>`;
  for (let d = 1; d <= n; d++) { const w = wdOf(ym, d), ds = `${ym}-${pad(d)}`, ho = HOL[ds]; const gn = notesFor(ds, UI.team); head += `<th class="${w === 0 ? 'cn' : ''} ${ds === todayS ? 'nay' : ''} ${ho ? 'le' : ''} ${gn.length ? 'co-gc' : ''}" ${ho || gn.length ? `title="${esc([ho, ...gn.map(n => n.text)].filter(Boolean).join(' · '))}"` : ''}>${ds === todayS ? 'Nay' : ho ? 'Lễ' : WD[w]}<b>${d}</b></th>`; }
  head += `<th>Ca</th></tr></thead>`;
  let body = ''; const short = {};
  for (const t of [...teams(), { id: '__none', name: 'Chưa chọn team', minStaff: 0, color: '#888' }]) {
    if (UI.team && t.id !== UI.team) continue;
    const ppl = t.id === '__none' ? staff.filter(p => !teamOf(p.teamId)) : [...staff.filter(p => p.teamId === t.id), ...all.filter(p => covers(p, t.id))]; if (!ppl.length) continue;
    body += `<tr class="tdau"><td class="nm" style="box-shadow:inset 4px 0 ${esc(t.color || '#888')}">${esc(t.name)}</td><td colspan="${n + 1}"></td></tr>`;
    const cover = Array(n + 1).fill(0), any = Array(n + 1).fill(false);
    for (const p of ppl) {
      const r = cells[p.id] || {}, guest = t.id !== '__none' && p.teamId !== t.id; let tot = 0;
      body += `<tr class="${guest ? 'khach' : ''}"><td class="nm">${esc(p.name)}<small>${guest ? 'Làm thay · ' + esc((teamOf(p.teamId) || {}).name || '?') : esc(p.position || '')}</small></td>`;
      for (let d = 1; d <= n; d++) {
        const c = r[d] || '', ds = `${ym}-${pad(d)}`, lv = lm[p.id] && lm[p.id][ds], ct = teamOf(coverOf(c));
        if (guest && coverOf(c) !== t.id) { body += `<td class="c ngoai ${ds === todayS ? 'nay' : ''}"></td>`; continue; }
        const away = !guest && t.id !== '__none' && ct && ct.id !== t.id; // ngày này sang team khác
        if (c || lv) any[d] = true; if (isWork(c)) { tot++; if (!lv && !away) cover[d]++; }
        const cls = lv ? (isWork(c) ? 't-phep t-clash' : 't-phep') : 't-' + tone(c);
        const txt = lv && !c ? 'Phép' : shiftCell(c);
        body += `<td class="c ${cls} ${ct ? 'lt' : ''} ${store.isMgr ? '' : 'ro'} ${ds === todayS ? 'nay' : ''}" ${ct ? `style="--tc:${esc(ct.color || '#888')}"` : ''} data-sid="${esc(p.id)}" data-d="${d}" title="${esc(lv ? lv.type : shiftLong(c) + (ct ? ' · làm thay ' + ct.name : ''))}" ${store.isMgr ? 'tabindex="0"' : ''}>${txt}</td>`;
      }
      body += `<td class="tot">${tot}</td></tr>`;
    }
    const min = Number(t.minStaff) || 0;
    body += `<tr class="cov"><td class="nm">Đi làm (cần ${min})</td>`;
    for (let d = 1; d <= n; d++) { const low = t.id !== '__none' && any[d] && cover[d] < min; if (low) (short[t.name] || (short[t.name] = [])).push(d); body += `<td class="${low ? 'thieu' : ''} ${`${ym}-${pad(d)}` === todayS ? 'nay' : ''}">${any[d] ? cover[d] : ''}</td>`; }
    body += `<td></td></tr>`;
  }
  const sk = Object.keys(short);
  if (sk.length) h += `<p class="bao do"><b>Thiếu người</b><br>${sk.map(k => `${esc(k)}: ngày ${short[k].join(', ')}`).join('<br>')}</p>`;
  h += `<div class="bang"><table class="g">${head}<tbody>${body}</tbody></table></div>`;
  h += `<div class="chu-thich"><span><i class="t-lam"></i>Đi làm</span><span><i class="t-off"></i>Nghỉ tuần</span><span><i class="t-phep"></i>Nghỉ phép</span><span><i class="t-clash"></i>Trùng ca + nghỉ</span>${Object.values(cells).some(r => Object.values(r).some(coverOf)) ? '<span><i class="t-lam lt"></i>Làm thay team khác</span>' : ''}</div>`;
  const hols = Object.entries(HOL).filter(([k]) => k.startsWith(ym));
  const mn = D().notes.filter(n => n.date.startsWith(ym) && (!n.teamId || !UI.team || n.teamId === UI.team)).sort((a, b) => a.date.localeCompare(b.date));
  if (mn.length) h += `<div class="dau-nhom" style="margin-top:4px"><h2>Ghi chú tháng</h2></div><div class="ds">${mn.map(n => { const t = teamOf(n.teamId), tag = store.isMgr ? 'button' : 'div'; return `<${tag} class="dong" ${store.isMgr ? `data-note="${esc(n.id)}"` : ''}>${ngayO(n.date)}<div class="giua"><b style="white-space:normal">${esc(n.text)}</b><span>${t ? esc(t.name) : 'Tất cả'}</span></div></${tag}>`; }).join('')}</div>`;
  if (hols.length) h += `<p class="ghi" style="margin:0 2px 8px"><b>Ngày lễ:</b> ${hols.map(([k, v]) => `${Number(k.slice(8))}/${Number(k.slice(5, 7))} ${esc(v)}`).join(' · ')}</p>`;
  if (store.isMgr) h += `<div class="hang-nut"><button class="nut-phu" data-a="repeat">Lặp tuần cuối tháng trước</button><button class="nut-phu" data-a="announce">Báo mọi người: lịch đã xong</button><button class="nut-phu" data-addnote="">+ Ghi chú ngày</button><button class="nut-phu" data-a="copyall">Gửi lịch qua Zalo</button></div>`;
  return h;
}

/* ======================= Nghỉ phép ======================= */
function donTabs(v) {
  const pl = store.isMgr ? D().leaves.filter(l => l.status === 'cho').length : 0, ps = store.isMgr ? D().swaps.filter(w => w.status === 'cho').length : 0;
  return `<div class="phan-doan lon"><button class="${v === 'nghi' ? 'chon' : ''}" data-go="nghi">Nghỉ phép${pl ? ` <i class="so-nho">${pl}</i>` : ''}</button><button class="${v === 'doica' ? 'chon' : ''}" data-go="doica">Đổi ca${ps ? ` <i class="so-nho">${ps}</i>` : ''}</button></div>`;
}
function vNghi() {
  const all = visibleLeaves();
  const c = k => all.filter(l => l.status === k).length;
  let h = donTabs('nghi') + `<button class="nut-chinh ca-dong" data-a="xinnghi" style="margin:4px 0 14px">+ Xin nghỉ</button>`;
  h += `<div class="phan-doan">${Object.entries(ST).map(([k, t]) => `<button class="${UI.lvTab === k ? 'chon' : ''}" data-lvtab="${k}">${t}${c(k) ? ` (${c(k)})` : ''}</button>`).join('')}</div>`;
  const list = all.filter(l => l.status === UI.lvTab).sort((a, b) => UI.lvTab === 'cho' ? a.from.localeCompare(b.from) : b.from.localeCompare(a.from));
  if (!list.length) return h + `<p class="trong">Không có đơn nào ở mục này.</p>`;
  const lmap = leaveMap();
  for (const l of list.slice(0, 60)) {
    const days = daysBetween(l.from, l.to), p = staffById(l.staffId), t = p && teamOf(p.teamId);
    const clash = days.filter(d => isWork(codeOn(l.staffId, d))).length;
    const same = D().leaves.filter(o => o.id !== l.id && o.status !== 'tuchoi' && o.from <= l.to && o.to >= l.from && p && (staffById(o.staffId) || {}).teamId === p.teamId).map(o => nameOf(o.staffId));
    const low = l.status === 'cho' && t ? days.filter(d => { const w = workers(t.id, d, lmap, l.staffId); return w !== null && w < (Number(t.minStaff) || 0); }).map(fmtDs) : [];
    let bal = '';
    if (l.type === 'Nghỉ phép năm' && l.status === 'cho') { const yr = l.from.slice(0, 4), q0 = quota(p), u = usedAnnual(l.staffId, yr, l.id), inYr = days.filter(d => d.startsWith(yr)).length; bal = `<div class="dong-phu ${q0 - u - inYr < 0 ? 'do' : ''}">Phép năm ${yr}: còn ${q0 - u} ngày, nếu duyệt còn ${q0 - u - inYr}</div>`; }
    h += `<div class="don"><div class="tren">${avt(p)}<div class="giua"><b>${esc(nameOf(l.staffId))}</b><span>${esc(t ? t.name : '')} · ${esc(l.type)}</span></div><span class="nhan n-${esc(l.status)}">${esc(ST[l.status] || l.status)}</span></div>
<div class="khoang">${esc(fmtDs(l.from))}${l.to !== l.from ? ' – ' + esc(fmtDs(l.to)) : ''} <span class="mo" style="font-size:15px;font-weight:500">· ${days.length} ngày</span></div>
${l.reason ? `<div class="dong-phu">“${esc(l.reason)}”</div>` : ''}${bal}
${store.isMgr && low.length ? `<div class="dong-phu do">Nếu duyệt, ${esc(t.name)} thiếu người: ${esc(low.join(', '))}</div>` : ''}
${store.isMgr && l.status === 'cho' && clash ? `<div class="dong-phu do">Đang có ${clash} ca đã xếp trong những ngày này</div>` : ''}
${store.isMgr && l.status === 'cho' && same.length ? `<div class="dong-phu">Cùng team cũng nghỉ: ${esc([...new Set(same)].join(', '))}</div>` : ''}
${l.note ? `<div class="dong-phu ${l.status === 'tuchoi' ? 'do' : ''}">${l.status === 'tuchoi' ? 'Lý do từ chối' : 'Admin'}: ${esc(l.note)}</div>` : ''}
<div class="hang-nut">${cmtBtn('leaves', l.id)}${store.isMgr && l.status === 'cho' ? `<button class="nut-phu nut-xanh" data-ok="${esc(l.id)}">Duyệt</button><button class="nut-phu do" data-no="${esc(l.id)}">Từ chối</button>` : ''}${store.isMgr && l.status !== 'cho' ? `<button class="nut-phu nho" data-back="${esc(l.id)}">Đưa về chờ duyệt</button>` : ''}${store.isMgr || l.status === 'cho' ? `<button class="nut-phu nho do" data-dellv="${esc(l.id)}">${store.isMgr ? 'Xoá' : 'Huỷ đơn'}</button>` : ''}</div></div>`;
  }
  return h;
}

/* ======================= Đổi ca ======================= */
function swapLines(w) {
  const nm = (s, d) => { if (!D().sched[ymOf(d)]) return '?'; const k = codeOn(s, d); return k ? shiftLong(k) : 'trống'; };
  const r = [`${fmtDs(w.da)}: ${nameOf(w.a)} (${nm(w.a, w.da)}) ⇄ ${nameOf(w.b)} (${nm(w.b, w.da)})`];
  if (w.db !== w.da) r.push(`${fmtDs(w.db)}: ${nameOf(w.a)} (${nm(w.a, w.db)}) ⇄ ${nameOf(w.b)} (${nm(w.b, w.db)})`);
  return r;
}
const khacTeam = w => { const a = staffById(w.a), b = staffById(w.b); return a && b && a.teamId !== b.teamId ? `Khác team: ${a.name} (${teamOf(a.teamId) ? teamOf(a.teamId).name : '?'}) ⇄ ${b.name} (${teamOf(b.teamId) ? teamOf(b.teamId).name : '?'})` : ''; };
function vDoiCa() {
  let h = donTabs('doica') + `<button class="nut-chinh ca-dong" data-a="xindoi" style="margin:4px 0 6px">+ Xin đổi ca</button><p class="ghi" style="margin:0 2px 14px">Đổi cùng một ngày: hai người đổi ca cho nhau. Khác ngày: đổi lịch của cả hai ngày. Admin xác nhận thì lịch tự cập nhật.</p>`;
  const list = visibleSwaps().sort((a, b) => (a.status === 'cho' ? 0 : 1) - (b.status === 'cho' ? 0 : 1) || String(b.createdAt).localeCompare(String(a.createdAt)));
  if (!list.length) return h + `<p class="trong">Chưa có yêu cầu đổi ca nào.</p>`;
  for (const w of list.slice(0, 40)) {
    h += `<div class="don"><div class="tren">${avt(staffById(w.a))}<div class="giua"><b>${esc(nameOf(w.a))} ⇄ ${esc(nameOf(w.b))}</b><span>${esc(fmtD(w.da))}${w.db !== w.da ? ' và ' + esc(fmtD(w.db)) : ''}</span></div><span class="nhan n-${esc(w.status)}">${esc(ST[w.status] || w.status)}</span></div>
${w.status === 'cho' ? swapLines(w).map(x => `<div class="dong-phu">${esc(x)}</div>`).join('') : ''}
${w.status === 'cho' && khacTeam(w) ? `<div class="dong-phu cam">${esc(khacTeam(w))}</div>` : ''}
${w.reason ? `<div class="dong-phu">“${esc(w.reason)}”</div>` : ''}
${w.note ? `<div class="dong-phu ${w.status === 'tuchoi' ? 'do' : ''}">${w.status === 'tuchoi' ? 'Lý do từ chối' : 'Admin'}: ${esc(w.note)}</div>` : ''}
<div class="hang-nut">${cmtBtn('swaps', w.id)}${store.isMgr && w.status === 'cho' ? `<button class="nut-phu nut-xanh" data-swok="${esc(w.id)}">Xác nhận đổi</button><button class="nut-phu do" data-swno="${esc(w.id)}">Từ chối</button>` : ''}${store.isMgr || w.status === 'cho' ? `<button class="nut-phu nho do" data-swdel="${esc(w.id)}">${store.isMgr ? 'Xoá' : 'Huỷ'}</button>` : ''}</div></div>`;
  }
  return h;
}

/* ======================= Bảng tin ======================= */
function vTin() {
  let h = store.isMgr ? `<button class="nut-chinh ca-dong" data-a="viet" style="margin:4px 0 14px">+ Đăng thông báo</button>` : `<p class="ghi" style="margin:4px 2px 12px">Thông báo từ Hương và Admin. Có thắc mắc thì bình luận ngay dưới thông báo.</p>`;
  const list = postsSorted();
  if (!list.length) return h + `<p class="trong">Chưa có thông báo nào.</p>`;
  for (const x of list.slice(0, 60)) {
    const p = staffById(x.by), ow = !!x.byOwner, tg = postPeople(x).length ? (store.isMgr ? postPeople(x).map(i => nameOf(i)) : ['riêng bạn']) : postTeams(x).map(i => (teamOf(i) || {}).name).filter(Boolean);
    const nhan = ow ? '' : x.byMgr ? ' <span class="nhan n-ql">Admin</span>' : '';
    const gui = tg.length ? `Gửi ${tg.join(', ')} · ` : '';
    let doc = '';
    if (ow && x.needAck) {
      const ai = audience(x), n = ai.filter(q => readAt(x, q.id)).length, laNguoiNhan = !!store.meId && ai.some(q => q.id === store.meId);
      if (laNguoiNhan) doc += readAt(x, store.meId) ? `<div class="da-doc">✓ Bạn đã đọc lúc ${esc(hm(readAt(x, store.meId)))}</div>` : `<button class="nut-chinh ca-dong nut-doc" data-ack="${esc(x.id)}">Đã đọc</button>`;
      if (store.isMgr) doc += `<button class="dong so-doc" data-reads="${esc(x.id)}"><div class="giua"><b>Đã đọc ${n}/${ai.length}</b><span>${n < ai.length ? 'Bấm để xem ai chưa đọc' : 'Mọi người đã đọc'}</span></div><span class="mui">›</span></button>`;
    }
    h += `<div class="don bai ${x.pinned ? 'ghim' : ''} ${ow ? 'bai-owner' : ''}">${x.pinned ? `<div class="ghim-nhan">${ICON_PIN}Đã ghim</div>` : ''}<div class="tren">${ow ? avtOwner : avt(p)}<div class="giua"><b class="${ow ? 'ten-owner' : ''}">${esc(ow ? 'Hương' : p ? p.name : 'Admin')}${nhan}</b><span>${esc(gui)}${esc(ago(x.createdAt))}</span></div></div>
<div class="bai-chu">${richText(x.text)}</div>${doc}
<div class="hang-nut">${cmtBtn('posts', x.id)}${store.isMgr && !ow ? `<button class="nut-phu nho" data-pin="${esc(x.id)}">${x.pinned ? 'Bỏ ghim' : 'Ghim'}</button>` : ''}${!ow && (isMine(x) || store.isMgr) ? `<button class="nut-phu nho do" data-delpost="${esc(x.id)}">Xoá</button>` : ''}</div></div>`;
  }
  return h;
}

// Ai đã đọc / chưa đọc bài của Owner, chia theo team
function sheetReads(id) {
  const x = D().posts.find(o => o.id === id); if (!x) return;
  const ai = audience(x), chua = ai.filter(p => !readAt(x, p.id)), roi = ai.filter(p => readAt(x, p.id)).sort((a, b) => readAt(x, a.id).localeCompare(readAt(x, b.id)));
  let h = `<p class="ghi" style="margin:-6px 0 12px">${esc(clip(x.text, 120))}</p>`;
  if (chua.length) {
    h += `<div class="dau-nhom" style="margin-top:0"><h2>Chưa đọc (${chua.length})</h2></div>`;
    for (const t of teams()) { const ps = chua.filter(p => p.teamId === t.id); if (ps.length) h += `<div class="team-dau"><i style="background:${esc(t.color || '#888')}"></i><b>${esc(t.name)}</b></div><div class="ds">${ps.map(p => `<div class="dong">${avt(p)}<div class="giua"><b>${esc(p.name)}</b></div></div>`).join('')}</div>`; }
  }
  if (roi.length) h += `<div class="dau-nhom"><h2>Đã đọc (${roi.length})</h2></div><div class="ds">${roi.map(p => `<div class="dong">${avt(p)}<div class="giua"><b>${esc(p.name)}</b><span>${esc((teamOf(p.teamId) || {}).name || '')}</span></div><span class="mo nho">${esc(hm(readAt(x, p.id)))}</span></div>`).join('')}</div>`;
  openSheet(`Đã đọc ${roi.length}/${ai.length}`, h);
}

/* ======================= Nhân sự ======================= */
function vNhanSu() {
  const yr = String(new Date().getFullYear());
  let h = `<div class="hang-nut" style="margin:4px 0 12px"><button class="nut-chinh" data-a="addstaff">+ Thêm nhân viên</button><button class="nut-phu" data-a="cfg">Cài đặt</button><button class="nut-phu" data-a="logs">Lịch sử sửa lịch</button></div>`;
  h += teamChips();
  for (const t of [...teams(), { id: '__none', name: 'Chưa chọn team', color: '#888' }]) {
    if (UI.team && t.id !== UI.team) continue;
    const ppl = D().staff.filter(p => t.id === '__none' ? !teamOf(p.teamId) : p.teamId === t.id).sort((a, b) => (a.active === false) - (b.active === false) || !!a.ctv - !!b.ctv || (a.order || 0) - (b.order || 0));
    if (!ppl.length && t.id === '__none') continue;
    h += `<div class="team-dau"><i style="background:${esc(t.color || '#888')}"></i><b>${esc(t.name)}</b>${t.id !== '__none' ? `<span class="dem">cần ${esc(t.minStaff ?? 0)}/ngày</span><button class="nut-phu nho" data-tedit="${esc(t.id)}">Sửa</button>` : ''}</div>`;
    if (!ppl.length) { h += `<p class="trong" style="padding:0 2px 6px">Chưa có ai.</p>`; continue; }
    h += `<div class="ds">${ppl.map(p => `<button class="dong ${p.active === false ? 'tat' : ''}" data-edit="${esc(p.id)}">${avt(p)}<div class="giua"><b>${esc(p.name)}${p.active === false ? ' (đã nghỉ)' : ''}</b><span>${esc(p.position || '')}${p.email && !p.ctv ? ' · ' + esc(p.email) : ''}</span></div><div class="phai">${p.isManager ? '<span class="nhan n-ql">Admin</span>' : ''}${p.ctv ? '<span class="nhan xam">Cộng tác viên</span>' : `<span class="mo nho">phép ${remain(p.id, yr)}/${quota(p)}</span>`}</div></button>`).join('')}</div>`;
  }
  h += `<div class="hang-nut"><button class="nut-phu" data-a="addteam">+ Thêm team</button></div>`;
  return h;
}

/* ======================= Thông báo ======================= */
function vThongBao() {
  const list = myNotifs();
  let h = '';
  if ('Notification' in window && Notification.permission !== 'granted') h += `<div class="bao">Bật thông báo để điện thoại báo khi có đơn nghỉ, đổi ca hoặc lịch mới (lúc app đang mở).<div class="hang-nut"><button class="nut-phu" data-a="perm">Bật thông báo</button></div></div>`;
  // Thông báo đã xem quá 7 ngày thì ẩn khỏi danh sách (vẫn còn trên máy chủ, chỉ không hiện).
  const moc = new Date(Date.now() - 7 * 864e5).toISOString();
  const hien = list.filter(n => !readIds.has(n.id) || (n.createdAt || '') >= moc), an = list.length - hien.length;
  if (!hien.length) return h + `<p class="trong">${list.length ? 'Không có thông báo mới.' : 'Chưa có thông báo nào.'}</p>`;
  h += `<div class="ds">${hien.slice(0, 80).map(n => `<a class="dong ${readIds.has(n.id) ? '' : 'chua-doc'}" href="#${esc(n.view || 'toi')}"><div class="giua"><b style="white-space:normal">${esc(n.text)}</b><span>${esc(ago(n.createdAt))}</span></div><span class="mui">›</span></a>`).join('')}</div>`;
  if (an) h += `<p class="trong">Thông báo đã xem quá 7 ngày được tự ẩn đi.</p>`;
  return h;
}
function ago(iso) { const t = new Date(iso); if (isNaN(t)) return ''; const m = Math.round((Date.now() - t) / 60000); if (m < 1) return 'vừa xong'; if (m < 60) return m + ' phút trước'; if (m < 1440) return Math.round(m / 60) + ' giờ trước'; return `${pad(t.getDate())}/${pad(t.getMonth() + 1)} lúc ${pad(t.getHours())}:${pad(t.getMinutes())}`; }
function markAllRead() { let ch = false; for (const n of myNotifs()) if (!readIds.has(n.id)) { readIds.add(n.id); ch = true; } if (ch) saveRead(); }
// Chỉ báo (toast + thông báo hệ thống) cho thông báo tạo SAU lúc mở app. Trước đây danh sách
// thông báo tải về chậm hơn danh sách nhân sự nên app tưởng mọi thông báo cũ là mới và báo lại
// hết mỗi lần mở. Thông báo đến lúc app đóng vẫn có chấm xanh + số trên chuông, không bật lại.
let seen = null, mocMo = '';
function pushNew() {
  const mine = myNotifs();
  if (seen === null) { if (!store.ready) return; seen = new Set(mine.map(n => n.id)); mocMo = new Date(Date.now() - 60000).toISOString(); }
  for (const n of mine) {
    if (seen.has(n.id)) continue; seen.add(n.id);
    if (!n.createdAt || n.createdAt < mocMo) continue;
    if (n.by && n.by === store.meId) continue;
    toast(n.text); sysNotify(n.text, n.id);
  }
}

/* ======================= Bảng trượt ======================= */
function openSheet(title, body) {
  $('#sheetBody').innerHTML = `<div class="sheet-dau"><b>${esc(title)}</b><button class="xong" data-a="closeSheet">Đóng</button></div>${body}`;
  const s = $('#sheet'); if (!s.open) s.showModal(); s.scrollTop = 0;
  mauDau = mauNhap();
}
// Đang nhập dở: các ô trong bảng khác lúc mới mở. Người dùng tự đóng (nút Đóng, chạm ra ngoài, vuốt xuống, Esc, nút Quay lại) thì hỏi trước.
let mauDau = '', dangHoi = false;
function mauNhap() { return JSON.stringify([...document.querySelectorAll('#sheetBody form :is(input, select, textarea)')].map(o => o.type === 'checkbox' || o.type === 'radio' ? o.checked : o.value.trim())); }
const nhapDo = () => $('#sheet').open && mauNhap() !== mauDau;
async function boNhapDo() { // true = không có gì dở, hoặc người dùng chọn bỏ
  if (!nhapDo()) return true;
  if (dangHoi) return false;
  dangHoi = true;
  try { return await ask('Nội dung đang nhập chưa được gửi. Bỏ nội dung này?', false, { co: 'Bỏ', khong: 'Nhập tiếp', nguy: true }); } finally { dangHoi = false; }
}
async function xinDong() { if (await boNhapDo()) closeSheet(); }
function closeSheet() { const s = $('#sheet'); if (s.open) s.close(); }
setupViec({ esc, openSheet, closeSheet, boNhapDo, toast, ask, render: () => render() });
$('#sheet').addEventListener('click', e => { if (e.target === e.currentTarget) xinDong(); });
$('#sheet').addEventListener('xindong', e => { if (nhapDo()) { e.preventDefault(); xinDong(); } }); // vuốt xuống / Esc (apple.js)

const staffOpts = (list, sel) => list.map(p => `<option value="${esc(p.id)}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)}${teamOf(p.teamId) ? ' · ' + esc(teamOf(p.teamId).name) : ''}</option>`).join('');
const canActFor = () => store.isMgr ? activeStaff() : activeStaff().filter(p => p.id === store.meId);

function sheetLeave() {
  const who = canActFor(); if (!who.length) { toast('Tài khoản chưa gắn với nhân viên nào'); return; }
  openSheet('Xin nghỉ', `<form id="lvForm" class="form">
<label class="truong">Nhân viên<select id="lStaff">${staffOpts(who, store.meId)}</select></label>
<div class="hai-cot"><label class="truong">Từ ngày<input type="date" id="lFrom" required value="${addD(todayS, 1)}"></label><label class="truong">Đến ngày<input type="date" id="lTo" required value="${addD(todayS, 1)}"></label></div>
<label class="truong">Loại nghỉ<select id="lType">${LTYPE.map(t => `<option>${t}</option>`).join('')}</select></label>
<p class="ghi" id="lRem"></p>
<label class="truong">Lý do<textarea id="lWhy" maxlength="300" placeholder="Ví dụ: về quê dự đám cưới"></textarea></label>
<button class="nut-chinh ca-dong" type="submit">Gửi đơn</button>
<p class="ghi">Admin sẽ nhận thông báo. Duyệt xong, ngày nghỉ hiện trên lịch.</p></form>`);
  updRem();
}
function updRem() { const el = $('#lRem'); if (!el) return; const sid = $('#lStaff').value; if ($('#lType').value !== 'Nghỉ phép năm') { el.textContent = ''; return; } const yr = ($('#lFrom').value || todayS).slice(0, 4); el.textContent = `${nameOf(sid)} còn ${remain(sid, yr)} ngày phép năm ${yr}.`; }

function sheetSwap() {
  const who = canActFor(), staff = activeStaff(); if (!who.length || staff.length < 2) { toast('Chưa gửi được: tài khoản chưa gắn với nhân viên'); return; }
  const a0 = store.isMgr ? who[0].id : store.meId;
  openSheet('Xin đổi ca', `<form id="swForm" class="form">
<label class="truong">Người xin đổi<select id="wA">${staffOpts(who, a0)}</select></label>
<label class="truong">Ngày của mình<input type="date" id="wDa" required value="${addD(todayS, 1)}"></label>
<label class="truong">Đổi với<select id="wB">${staffOpts(staff.filter(p => p.id !== a0 || store.isMgr), (staff.find(p => p.id !== a0) || {}).id)}</select></label>
<label class="truong">Ngày của người kia<input type="date" id="wDb" required value="${addD(todayS, 1)}"></label>
<p class="ghi" id="wPrev"></p>
<label class="truong">Lý do<input id="wWhy" maxlength="200" placeholder="Ví dụ: bận việc gia đình buổi sáng"></label>
<button class="nut-chinh ca-dong" type="submit">Gửi yêu cầu</button></form>`);
  updSwapPrev();
}
function updSwapPrev() { const el = $('#wPrev'); if (!el) return; const w = { a: $('#wA').value, b: $('#wB').value, da: $('#wDa').value, db: $('#wDb').value }; if (!w.da || !w.db || w.a === w.b) { el.textContent = ''; return; } el.innerHTML = swapLines(w).concat(khacTeam(w) ? [khacTeam(w)] : []).map(esc).join('<br>'); }

function sheetCell(sid, ds) {
  const cur = codeOn(sid, ds), ps = parseShifts(cur), lv = (leaveMap()[sid] || {})[ds];
  UI.cell = { sid, ds };
  const pre = D().cfg.presets || [];
  openSheet(`${nameOf(sid)} · ${WD[wdS(ds)]} ${fmtDs(ds)}`, `<form id="cellForm" class="form">
${lv ? `<p class="bao do">Người này đã được duyệt nghỉ ngày này (${esc(lv.type)}).</p>` : ''}
<div class="mau-gio">${pre.map(s => `<button type="button" class="chip t-${tone(s)}" data-pre="${esc(s)}">${esc(shiftLong(s))}</button>`).join('')}</div>
<div id="khoang">${(ps.length ? ps : [{ a: '', b: '' }]).map(khoangRow).join('')}</div>
<button type="button" class="nut-phu" data-a="addRange" ${ps.length >= 3 ? 'hidden' : ''}>+ Thêm khoảng giờ (ca gãy)</button>
${(p => teams().length > 1 && p ? `<label class="truong">Làm ở team<select id="cellTeam">${teams().map(t => `<option value="${esc(t.id)}" ${t.id === (coverOf(cur) || p.teamId) ? 'selected' : ''}>${esc(t.name)}${t.id === p.teamId ? ' (team mình)' : ' – làm thay'}</option>`).join('')}</select></label>` : '')(staffById(sid))}
<label class="chk"><input type="checkbox" id="cellWeek"> Áp dụng cho mọi ${WDL[wdS(ds)].toLowerCase()} trong tháng</label>
<button class="nut-chinh ca-dong" type="submit">Lưu ca</button>
<div class="hang-nut"><button type="button" class="nut-phu" data-a="cellOff">Nghỉ tuần</button><button type="button" class="nut-phu do" data-a="cellClear">Xoá ca</button></div></form>`);
}
function khoangRow(p, i) {
  return `<div class="khoang-gio"><label class="truong">Từ<input type="time" step="900" class="kA" value="${esc(p.a)}"></label><span class="gach">–</span><label class="truong">Đến<input type="time" step="900" class="kB" value="${esc(p.b)}"></label><button type="button" class="xoa-kh" data-a="delRange" aria-label="Bỏ khoảng giờ này" ${i ? '' : 'hidden'}>×</button></div>`;
}
function setRanges(list) {
  const box = $('#khoang'); if (!box) return;
  box.innerHTML = (list.length ? list : [{ a: '', b: '' }]).map(khoangRow).join('');
  const add = document.querySelector('[data-a="addRange"]'); if (add) add.hidden = box.children.length >= 3;
}
const readRanges = () => [...document.querySelectorAll('#khoang .khoang-gio')].map(r => ({ a: r.querySelector('.kA').value, b: r.querySelector('.kB').value }));
function saveCell(code) {
  const { sid, ds } = UI.cell, ym = ymOf(ds), d = Number(ds.slice(8));
  if (code && code !== OFF && $('#cellTeam')) code = withCover(code, $('#cellTeam').value, (staffById(sid) || {}).teamId);
  const cells = JSON.parse(JSON.stringify(D().sched[ym] || {})), r = cells[sid] || (cells[sid] = {});
  if ($('#cellWeek') && $('#cellWeek').checked) { const wd = wdOf(ym, d); for (let x = 1; x <= dim(ym); x++) if (wdOf(ym, x) === wd) { if (code) r[x] = code; else delete r[x]; } toast(`Đã áp dụng cho mọi ${WDL[wd].toLowerCase()} trong tháng`); }
  else { if (code) r[d] = code; else delete r[d]; }
  closeSheet(); saveMonth(ym, cells, 'sua');
}

function sheetStaff(id) {
  const ed = staffById(id);
  openSheet(ed ? ed.name : 'Thêm nhân viên', `<form id="stForm" class="form" data-id="${esc(id || '')}">
<div class="truong" role="radiogroup" aria-label="Loại tài khoản">Loại tài khoản<div class="chips">${[['nv', 'Nhân viên có lịch làm'], ['ctv', 'Cộng tác viên']].map(([k, ten]) => `<label class="chip vk-chip"><input type="radio" name="sLoai" value="${k}" ${(ed && ed.ctv ? 'ctv' : 'nv') === k ? 'checked' : ''}>${ten}</label>`).join('')}</div></div>
<p class="ghi chi-ctv">Cộng tác viên chỉ nhận việc: đăng nhập bằng tên và mã PIN, chỉ thấy việc và KPI của mình. Không có trong lịch làm, nghỉ phép, đổi ca và bảng tin.</p>
<label class="truong">Họ tên<input id="sName" required maxlength="60" value="${esc(ed ? ed.name : '')}"></label>
<div class="hai-cot"><label class="truong">Team<select id="sTeam">${teams().map(t => `<option value="${esc(t.id)}" ${(ed ? ed.teamId : UI.team || (teams()[0] || {}).id) === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>
<label class="truong">Vị trí<input id="sPos" maxlength="40" value="${esc(ed ? ed.position || '' : '')}" placeholder="Trưởng ca"></label></div>
<label class="truong chi-nv">Gmail đăng nhập<input id="sEmail" type="email" inputmode="email" autocapitalize="off" maxlength="100" value="${esc(ed ? ed.email || '' : '')}" placeholder="tenban@gmail.com"></label>
<div class="hai-cot"><label class="truong">Điện thoại<input id="sPhone" type="tel" inputmode="tel" maxlength="20" value="${esc(ed ? ed.phone || '' : '')}"></label>
<label class="truong chi-nv">Ngày phép/năm<input id="sAnn" type="number" inputmode="numeric" min="0" max="60" value="${esc(ed && ed.annual != null ? ed.annual : '')}" placeholder="${esc(D().cfg.annual)}"></label></div>
${ed ? `<div class="hai-cot"><label class="truong">Mã PIN mới (4 số)<input id="sPin" type="text" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="new-password" placeholder="Để trống: giữ nguyên"></label><div class="pin-tt"><span>Hiện tại</span><b>${pinDaDoi(ed) ? 'Đã đổi' : 'Mặc định 0000'}</b>${pinDaDoi(ed) ? `<button type="button" class="nut-phu nho do" data-pinreset="${esc(ed.id)}">Về 0000</button>` : ''}</div></div>` : ''}
<label class="chk chi-nv"><input type="checkbox" id="sMgr" ${ed && ed.isManager ? 'checked' : ''}> Là Admin (xếp lịch, duyệt đơn)</label>
<button class="nut-chinh ca-dong" type="submit">${ed ? 'Lưu' : 'Thêm'}</button>
${ed ? `<div class="hang-nut"><button type="button" class="nut-phu" data-toggle="${esc(ed.id)}">${ed.active === false ? 'Cho làm lại' : 'Ẩn (đã nghỉ việc)'}</button><button type="button" class="nut-phu" data-up="${esc(ed.id)}">Đưa lên trên</button><button type="button" class="nut-phu do" data-delst="${esc(ed.id)}">Xoá hẳn</button></div><p class="ghi">"Ẩn" giữ lịch cũ nhưng người đó không vào app được nữa.</p>` : ''}</form>`);
}
function sheetTeam(id) {
  const et = teamOf(id);
  openSheet(et ? et.name : 'Thêm team', `<form id="tmForm" class="form" data-id="${esc(id || '')}">
<label class="truong">Tên team<input id="tName" required maxlength="40" value="${esc(et ? et.name : '')}"></label>
<div class="hai-cot"><label class="truong">Tối thiểu mỗi ngày<input id="tMin" type="number" inputmode="numeric" min="0" max="50" value="${esc(et ? et.minStaff ?? 1 : 1)}"></label>
<label class="truong">Màu<input id="tColor" type="color" value="${esc(et ? et.color || '#2c6e8f' : '#2c6e8f')}" style="padding:4px;height:48px"></label></div>
<button class="nut-chinh ca-dong" type="submit">${et ? 'Lưu team' : 'Thêm team'}</button>
${et ? `<div class="hang-nut"><button type="button" class="nut-phu" data-tup="${esc(et.id)}">Đưa lên trên</button><button type="button" class="nut-phu do" data-tdel="${esc(et.id)}">Xoá team</button></div>` : ''}</form>`);
}
function sheetCfg() {
  openSheet('Cài đặt', `<form id="cfgForm" class="form">
<label class="truong">Ngày phép năm mặc định<input id="cAnn" type="number" inputmode="numeric" min="0" max="60" value="${esc(D().cfg.annual)}"></label>
<label class="truong">Mẫu giờ ca hay dùng<input id="cPre" value="${esc((D().cfg.presets || []).join(', '))}" placeholder="08:00-16:00, 14:00-22:00"></label>
<p class="ghi">Các mẫu cách nhau bằng dấu phẩy. Ca gãy nối bằng dấu +, ví dụ 08:00-12:00+17:00-21:00. Các mẫu này hiện thành nút bấm nhanh khi xếp ca.</p>
${store.mode === 'firebase' ? `<label class="truong">Email của Hương<input id="cOwn" type="email" autocomplete="off" value="${esc(((D().access || {}).owners || []).join(', '))}" placeholder="email tài khoản Google của chủ Naia"></label>
<p class="ghi">Hương dùng email này đăng nhập Google ở tab Nhân sự của app Naia Retreat để xem, sửa lịch, duyệt đơn và gửi thông báo. Để trống = không ai có quyền của Hương.</p>` : ''}
<button class="nut-chinh ca-dong" type="submit">Lưu cài đặt</button></form>`);
}
function sheetNote(id, ds) {
  const n = D().notes.find(x => x.id === id);
  openSheet(n ? 'Sửa ghi chú' : 'Ghi chú ngày', `<form id="noteForm" class="form" data-id="${esc(n ? n.id : '')}">
<label class="truong">Ngày<input type="date" id="gDate" required value="${esc(n ? n.date : ds || UI.day)}"></label>
<label class="truong">Dành cho<select id="gTeam"><option value="">Tất cả các team</option>${teams().map(t => `<option value="${esc(t.id)}" ${(n ? n.teamId : UI.team) === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>
<label class="truong">Nội dung<textarea id="gText" required maxlength="200" placeholder="Ví dụ: Đoàn khách 20 người check-in 14:00">${esc(n ? n.text : '')}</textarea></label>
<label class="chk"><input type="checkbox" id="gNotify" ${n ? '' : 'checked'}> Báo cho những người liên quan</label>
<button class="nut-chinh ca-dong" type="submit">Lưu ghi chú</button>
${n ? `<div class="hang-nut"><button type="button" class="nut-phu do" data-delnote="${esc(n.id)}">Xoá ghi chú</button></div>` : ''}</form>`);
}
const nhacBox = (id, attrs) => `<div class="co-nhac"><textarea id="${id}" data-nhac ${attrs}></textarea><div class="goi-y" hidden></div></div>`;
function sheetPost() {
  if (!store.isMgr) return;
  openSheet('Đăng thông báo', `<form id="postForm" class="form">
${nhacBox('pText', 'required maxlength="1000" rows="5" placeholder="Nội dung thông báo… Gõ @ để nhắc tên ai đó"')}
${store.isMgr ? '<label class="chk"><input type="checkbox" id="pPin"> Ghim lên đầu (thông báo quan trọng)</label>' : ''}
<label class="chk"><input type="checkbox" id="pAll" checked> Báo cho mọi người</label>
<button class="nut-chinh ca-dong" type="submit">Đăng thông báo</button>
<p class="ghi">Người được @nhắc tên sẽ nhận thông báo riêng.</p></form>`);
}
function sheetLogs() {
  const list = [...D().logs].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 100);
  const one = c => { const ds = `${c.ym || ''}-${pad(c.d)}`; return `<li><b>${esc(nameOf(c.s))}</b> · ${WD[wdS(ds)]} ${esc(fmtDs(ds))}: <s>${esc(codeLbl(c.f))}</s> → <b>${esc(codeLbl(c.t))}</b></li>`; };
  openSheet('Lịch sử sửa lịch', list.length ? `<p class="ghi" style="margin:-6px 0 10px">Ai sửa lịch, sửa gì, lúc nào. Chỉ Admin xem được.</p><div class="ls-ds">${list.map(g => `<div class="ls"><div class="ls-dau"><b>${esc(g.byName || 'Admin')}</b><span>${esc(WHY[g.why] || 'Sửa ca')} · ${esc(ago(g.at))}</span></div><ul>${(g.changes || []).slice(0, 6).map(c => one({ ...c, ym: g.ym })).join('')}</ul>${(g.n || 0) > 6 ? `<p class="ghi">và ${g.n - 6} ô khác trong ${esc(ymLabel(g.ym).toLowerCase())}</p>` : ''}</div>`).join('')}</div>` : `<p class="trong">Chưa có thay đổi nào được ghi lại.</p>`);
}
function sheetAccount() {
  const me = staffById(store.meId);
  if (!store.isMgr) { // nhân viên: chỉ tên + đổi tài khoản
    openSheet('Tài khoản', `<div class="tk-gon">${avt(me)}<b>${esc(me ? me.name : '')}</b></div><button class="nut-chinh ca-dong" data-a="${store.mode === 'demo' ? 'logoutAcc' : 'signout'}">Đổi tài khoản</button>`);
    return;
  }
  let b = `<div class="ds"><div class="dong">${avt(me)}<div class="giua"><b>${esc(me ? me.name : store.auth.email || 'Admin')}</b><span>Admin${me && teamOf(me.teamId) ? ' · ' + esc(teamOf(me.teamId).name) : ''}</span></div></div></div>`;
  if (store.mode === 'demo') {
    b += `<p class="bao" style="margin-top:12px"><b>Đang dùng thử:</b> dữ liệu chỉ lưu trên máy này.</p><div class="hang-nut"><button class="nut-phu" data-a="logoutAcc">Đổi tài khoản</button></div>
${store.isMgr ? '<div class="hang-nut"><button class="nut-phu nho do" data-a="resetDemo">Xoá dữ liệu dùng thử</button></div>' : ''}`;
  } else b += `<div class="hang-nut"><button class="nut-phu do" data-a="signout">Đăng xuất</button></div>`;
  b += `<p class="ghi" style="margin-top:14px"><b>Cài app lên màn hình chính:</b> iPhone mở bằng Safari, bấm nút Chia sẻ rồi chọn "Thêm vào MH chính". Android mở bằng Chrome, bấm dấu ⋮ rồi chọn "Thêm vào màn hình chính".</p>`;
  openSheet('Tài khoản', b);
}

/* ======================= từ chối + bình luận ======================= */
const cmtsOf = (col, id) => D().comments.filter(c => c.target === `${col}/${id}`).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
const cmtBtn = (col, id) => { const n = cmtsOf(col, id).length; return `<button class="nut-phu nho" data-cmt="${col}|${esc(id)}"><svg class="ve sf" viewBox="0 0 56 56" aria-hidden="true" style="width:18px;height:18px"><path d="M19.504 43.53a8.5 8.5 0 0 1 4.611-.288a28 28 0 0 0 3.885.273c12.462 0 22.281-8.24 22.281-17.977S40.461 7.562 28 7.562c-12.463 0-22.281 8.24-22.281 17.976c0 5.027 2.605 9.786 7.173 13.19a39 39 0 0 0 1.007.703c-.02-.013.055.037-.047-.024l.19.113l.178.131c1.822 1.342 2.692 3.139 2.814 5.098c.978-.543 1.917-1.03 2.47-1.22M2.17 25.56C2.17 13.59 13.733 3.885 28 3.885c14.265 0 25.83 9.704 25.83 21.673c0 11.971-11.565 21.676-25.83 21.676c-1.549 0-3.063-.115-4.537-.333l-.009-.002c-3.489-.832-4.966 3.048-12.917 5.06c-1.633.414-1.83.002-.579-1.325c2.264-2.396 4.446-6.302 2.178-7.972c-.07-.04-.944-.644-1.277-.888c-5.33-3.97-8.689-9.767-8.689-16.216"/></svg>${n ? `Bình luận (${n})` : 'Bình luận'}</button>`; };
function sheetReject(col, id) {
  const x = D()[col].find(o => o.id === id); if (!x) return;
  const what = col === 'leaves' ? `đơn nghỉ ${range(x)} của ${nameOf(x.staffId)}` : `yêu cầu đổi ca ${nameOf(x.a)} ⇄ ${nameOf(x.b)}`;
  openSheet('Từ chối', `<form id="rjForm" class="form" data-col="${col}" data-id="${esc(id)}">
<p class="ghi" style="font-size:15px">Từ chối ${esc(what)}. Người gửi sẽ nhận thông báo kèm lý do.</p>
<label class="truong">Lý do từ chối (bắt buộc)<textarea id="rjWhy" required minlength="3" maxlength="300" placeholder="Ví dụ: Ngày này đã có 2 người Lễ Tân nghỉ, em chọn ngày khác nhé"></textarea></label>
<button class="nut-chinh ca-dong" type="submit" style="background:var(--gap)">Từ chối</button></form>`);
}
let cmtOpen = null;
function cmtListHtml(col, id) {
  const list = cmtsOf(col, id);
  if (!list.length) return `<p class="trong">Chưa có bình luận. Hãy hỏi hoặc trao đổi về đơn này tại đây.</p>`;
  return list.map(c => { const p = staffById(c.by); const mine = (c.by && c.by === store.meId) || (store.mode === 'firebase' && c.byEmail === lower(store.auth.email));
    return `<div class="bl ${mine ? 'cua-toi' : ''}">${c.byOwner ? avtOwner : avt(p)}<div class="bl-giua"><div class="bl-ten"><b class="${c.byOwner ? 'ten-owner' : ''}">${esc(c.byOwner ? 'Hương' : p ? p.name : 'Admin')}</b>${c.byOwner ? '' : c.byMgr ? ' <span class="nhan n-ql">Admin</span>' : ''} <span>${esc(ago(c.createdAt))}</span></div><div class="bl-chu">${richText(c.text)}</div>${mine || store.isMgr ? `<button class="bl-xoa" data-cmdel="${esc(c.id)}">Xoá</button>` : ''}</div></div>`; }).join('');
}
function sheetComments(col, id) {
  const x = D()[col].find(o => o.id === id); if (!x) return;
  cmtOpen = { col, id };
  const title = col === 'leaves' ? `Đơn nghỉ · ${nameOf(x.staffId)}` : col === 'swaps' ? `Đổi ca · ${nameOf(x.a)} ⇄ ${nameOf(x.b)}` : `Bài của ${postBy(x)}`;
  const sub = col === 'leaves' ? `${range(x)} · ${x.type} · ${ST[x.status]}` : col === 'swaps' ? `${fmtDs(x.da)}${x.db !== x.da ? ' và ' + fmtDs(x.db) : ''} · ${ST[x.status]}` : clip(x.text, 120);
  openSheet(title, `<p class="ghi" style="margin:-6px 0 12px">${esc(sub)}</p><div id="cmList">${cmtListHtml(col, id)}</div>
<form id="cmForm" class="cm-form" data-col="${col}" data-id="${esc(id)}">${nhacBox('cmText', 'rows="1" maxlength="500" placeholder="Viết bình luận… (@ để nhắc tên)" aria-label="Bình luận"')}<button class="nut-chinh" type="submit" aria-label="Gửi"><svg class="ve sf gui" viewBox="0 0 56 56" aria-hidden="true"><path d="M27.988 50.137c1.22 0 2.11-.844 2.11-2.063V17.207l-.188-4.992l7.008 7.687l5.344 5.25c.375.375.937.563 1.476.563c1.172 0 2.04-.89 2.04-2.04c0-.562-.212-1.054-.657-1.523L29.56 6.566c-.446-.468-.985-.703-1.57-.703c-.563 0-1.102.235-1.548.703L10.88 22.152c-.445.47-.656.961-.656 1.524c0 1.148.867 2.039 2.015 2.039c.563 0 1.125-.188 1.5-.563l5.32-5.25l7.032-7.71l-.188 5.015v30.867c0 1.219.867 2.063 2.086 2.063"/></svg></button></form>`);
  const l = $('#cmList'); l.scrollTop = l.scrollHeight;
}
$('#sheet').addEventListener('close', () => { cmtOpen = null; PIN = null; });
function refreshComments() { if (!cmtOpen || !$('#cmList')) return; $('#cmList').innerHTML = cmtListHtml(cmtOpen.col, cmtOpen.id); const s = $('#sheet'); s.scrollTop = s.scrollHeight; }
// Báo cho chủ đơn/bài, những người đã bình luận trước, và người được @nhắc tên (mỗi người một thông báo).
function notifyComment(col, id, text) {
  const x = D()[col].find(o => o.id === id); if (!x) return;
  const owners = col === 'leaves' ? [x.staffId] : col === 'swaps' ? [x.a, x.b] : [x.by];
  const about = col === 'leaves' ? `đơn nghỉ ${range(x)} của ${nameOf(x.staffId)}` : col === 'swaps' ? `đổi ca ${nameOf(x.a)} ⇄ ${nameOf(x.b)}` : `bài của ${postBy(x)} trên bảng tin`;
  const view = { leaves: 'nghi', swaps: 'doica', posts: 'tin' }[col];
  const men = notifyMentions(text, `ở ${about}`, view);
  const others = cmtsOf(col, id).map(c => c.by).filter(Boolean);
  const to = [...new Set([...owners, ...others])].filter(t => t && t !== store.meId && !men.includes(t));
  const msg = `${myName()} bình luận ở ${about}: ${clip(text)}`;
  to.forEach(t => notify(t, msg, view));
  if (!store.isMgr && col !== 'posts') notify('mgr', msg, view);
}

/* ======================= văn bản gửi Zalo ======================= */
function textFor(p) {
  const ym = UI.month, n = dim(ym), r = (D().sched[ym] || {})[p.id] || {}, lm = leaveMap()[p.id] || {};
  const lines = [`${p.name} – ${ymLabel(ym)}`];
  for (let d = 1; d <= n; d++) { const ds = `${ym}-${pad(d)}`, c = r[d], lv = lm[ds]; if (!c && !lv) continue; lines.push(`${WD[wdOf(ym, d)]} ${pad(d)}/${ym.slice(5)}: ${lv ? lv.type : shiftLong(c)}${!lv && teamOf(coverOf(c)) ? ` (làm thay ${teamOf(coverOf(c)).name})` : ''}`); }
  return lines.join('\n');
}
function shareText(txt) {
  openSheet('Gửi lịch', `<textarea id="cpyTxt" readonly style="width:100%;min-height:240px;border:0;border-radius:12px;background:var(--the);padding:12px;font-size:15px">${esc(txt)}</textarea><div class="hang-nut">${navigator.share ? '<button class="nut-chinh" data-a="share">Chia sẻ…</button>' : ''}<button class="nut-phu" data-a="copy">Sao chép</button></div>`);
}

/* ======================= hành động ======================= */
function setCell(sid, d, code) { const ym = UI.month, cells = JSON.parse(JSON.stringify(D().sched[ym] || {})); const r = cells[sid] || (cells[sid] = {}); if (code) r[d] = code; else delete r[d]; saveMonth(ym, cells, 'to'); }

/* ======================= lưu lịch: ghi lịch sử + báo người bị đổi ca ======================= */
const codeLbl = c => !c ? 'trống' : c === OFF ? 'Nghỉ tuần' : shiftShort(c);
const WHY = { sua: 'Sửa ca', to: 'Tô nhanh', lap: 'Lặp tuần cuối tháng trước', doica: 'Đổi ca được xác nhận' };
function diffMonth(old, cells) {
  const out = [];
  for (const sid of new Set([...Object.keys(old || {}), ...Object.keys(cells || {})])) {
    const a = (old || {})[sid] || {}, b = (cells || {})[sid] || {};
    for (const d of new Set([...Object.keys(a), ...Object.keys(b)])) if ((a[d] || '') !== (b[d] || '')) out.push({ s: sid, d: Number(d), f: a[d] || '', t: b[d] || '' });
  }
  return out.sort((x, y) => x.d - y.d);
}
let pendingChg = {}, chgTimer = null;
function saveMonth(ym, cells, why, old, silent) {
  const ch = diffMonth(old || D().sched[ym] || {}, cells);
  setMonth(ym, cells);
  if (!ch.length) return;
  put('logs', { id: uid('h'), at: new Date().toISOString(), by: store.meId || '', byName: myName(), byEmail: lower(store.auth.email), ym, why: why || 'sua', n: ch.length, changes: ch.slice(0, 120) });
  if (silent) return;
  for (const c of ch) (pendingChg[c.s] || (pendingChg[c.s] = [])).push({ ym, ...c });
  clearTimeout(chgTimer); chgTimer = setTimeout(flushChg, 8000); // gom các lần tô liên tiếp thành 1 thông báo
}
function flushChg() {
  clearTimeout(chgTimer); const all = pendingChg; pendingChg = {};
  for (const [sid, list] of Object.entries(all)) {
    if (sid === store.meId || !staffById(sid)) continue;
    const m = new Map(); for (const c of list) { const k = c.ym + '-' + pad(c.d); const o = m.get(k); m.set(k, { ds: k, f: o ? o.f : c.f, t: c.t }); }
    const real = [...m.values()].filter(c => c.f !== c.t).sort((a, b) => a.ds.localeCompare(b.ds)); if (!real.length) continue;
    const txt = real.length <= 3 ? real.map(c => `${WD[wdS(c.ds)]} ${fmtDs(c.ds)}: ${codeLbl(c.f)} → ${codeLbl(c.t)}`).join('; ') : `${real.length} ngày (từ ${fmtDs(real[0].ds)} đến ${fmtDs(real[real.length - 1].ds)})`;
    notify(sid, `${myName()} đã sửa lịch làm của bạn: ${txt}.`, 'toi');
  }
}
window.addEventListener('pagehide', flushChg);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushChg(); });

/* ======================= nhắc trước giờ vào ca ======================= */
function sysNotify(text, tag) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const opt = { body: text, tag, icon: 'icons/icon-192.png' };
  const fallback = () => { try { new Notification('Lịch làm việc và Thông báo', opt); } catch (e) {} };
  if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then(r => r.showNotification('Lịch làm việc và Thông báo', opt)).catch(fallback); else fallback();
}
function nextStart(sid) { // khoảng giờ sắp bắt đầu hôm nay (phút còn lại), bỏ qua ngày nghỉ phép
  const now = new Date(), ds = toS(now); if ((leaveMap()[sid] || {})[ds]) return null;
  for (const r of parseShifts(codeOn(sid, ds))) { const [h, m] = r.a.split(':').map(Number); const st = new Date(now); st.setHours(h, m, 0, 0); const left = Math.round((st - now) / 60000); if (left > 0) return { ds, a: r.a, b: r.b, left }; }
  return null;
}
function checkShiftSoon() {
  if (store.auth.state !== 'ok' || !store.ready || !store.meId || store.isCtv) return;
  const n = nextStart(store.meId); if (!n || n.left > 60) return;
  const key = `naia-nhac-${n.ds}-${n.a}`; try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch (e) { return; }
  const text = `Ca của bạn bắt đầu lúc ${n.a} (còn ${n.left} phút), làm đến ${n.b}.`;
  toast(text); sysNotify(text, key);
}
setInterval(() => { checkShiftSoon(); if (store.auth.state === 'ok' && view() === 'toi' && !$('#sheet').open) render(); }, 60000); // cập nhật "Vào ca sau …"
function moveUp(col, arr, id) {
  const all = [...arr].sort((a, b) => (a.order || 0) - (b.order || 0)); const i = all.findIndex(x => x.id === id); if (i <= 0) { toast('Đã ở trên cùng'); return; }
  all.forEach((x, k) => x.order = k + 1); const a = all[i - 1], b = all[i]; [a.order, b.order] = [b.order, a.order];
  put(col, { ...a }); put(col, { ...b }); toast('Đã đưa lên');
}
async function repeatWeek() {
  const prev = shiftYm(UI.month, -1); let pc; try { pc = await getMonth(prev); } catch (x) { pc = {}; }
  const pn = dim(prev), n = dim(UI.month), cur = JSON.parse(JSON.stringify(D().sched[UI.month] || {})); let added = 0;
  for (const p of activeStaff().filter(p => !UI.team || p.teamId === UI.team)) {
    const src = pc[p.id] || {}, pat = {}; for (let d = pn - 6; d <= pn; d++) if (src[d]) pat[wdOf(prev, d)] = src[d];
    if (!Object.keys(pat).length) continue; const row = cur[p.id] || (cur[p.id] = {});
    for (let d = 1; d <= n; d++) { const c = pat[wdOf(UI.month, d)]; if (c && !row[d]) { row[d] = c; added++; } }
  }
  if (!added) { toast('Tuần cuối tháng trước chưa có ca nào để lặp'); return; }
  if (await ask(`Điền ${added} ô trống của ${ymLabel(UI.month)} theo tuần cuối tháng trước? Ô đã có ca sẽ giữ nguyên.`)) saveMonth(UI.month, cur, 'lap');
}
function swapDay(cells, a, b, d) { const pa = staffById(a), pb = staffById(b), ca0 = codeAt(cells, a, d), cb0 = codeAt(cells, b, d);
  // khác team: người nhận ca sẽ làm ở team của chủ ca cũ
  const ca = pa && pb ? withCover(ca0, effTeam(pa, ca0), pb.teamId) : ca0, cb = pa && pb ? withCover(cb0, effTeam(pb, cb0), pa.teamId) : cb0; const ra = cells[a] || (cells[a] = {}), rb = cells[b] || (cells[b] = {}); if (cb) ra[d] = cb; else delete ra[d]; if (ca) rb[d] = ca; else delete rb[d]; }
async function applySwap(w) {
  const ma = ymOf(w.da), mb = ymOf(w.db); const A = await getMonth(ma); const B = ma === mb ? A : await getMonth(mb);
  const oA = JSON.parse(JSON.stringify(A)), oB = JSON.parse(JSON.stringify(B));
  swapDay(A, w.a, w.b, Number(w.da.slice(8))); if (w.db !== w.da) swapDay(B, w.a, w.b, Number(w.db.slice(8)));
  saveMonth(ma, A, 'doica', oA, true); if (mb !== ma) saveMonth(mb, B, 'doica', oB, true);
}
const range = l => fmtDs(l.from) + (l.to !== l.from ? '–' + fmtDs(l.to) : '');
const goMonth = ym => { UI.month = ym; watchMonth(ym); };

document.addEventListener('click', async e => {
  const t = e.target.closest('button,td.c'); if (!t || t.closest('#dlg')) return; const ds = t.dataset;
  if ((ds.a && ds.a.startsWith('vk')) || ds.vk) { await viecClick(ds.a, t); return; }
  switch (ds.a) {
    case 'reloadNames': loadNames(); return;
    case 'signin': try { await signIn(); } catch (x) { toast('Đăng nhập không thành công: ' + (x.code || x.message)); } return;
    case 'signout': closeSheet(); signOut(); return;
    case 'logoutAcc': closeSheet(); seen = null; setDemoAs(null); return;
    case 'resetDemo': if (await ask('Xoá toàn bộ dữ liệu dùng thử trên máy này?')) resetDemo(); return;
    case 'bell': location.hash = '#thongbao'; return;
    case 'account': sheetAccount(); return;
    case 'closeSheet': xinDong(); return;
    case 'prev': case 'next': goMonth(shiftYm(UI.month, ds.a === 'prev' ? -1 : 1)); render(); return;
    case 'now': goMonth(ymOf(todayS)); UI.day = todayS; render(); return;
    case 'xinnghi': sheetLeave(); return;
    case 'xindoi': sheetSwap(); return;
    case 'viet': sheetPost(); return;
    case 'addstaff': sheetStaff(null); return;
    case 'addteam': sheetTeam(null); return;
    case 'cfg': sheetCfg(); return;
    case 'logs': sheetLogs(); return;
    case 'repeat': repeatWeek(); return;
    case 'announce': notify('all', `Lịch làm việc ${ymLabel(UI.month).toLowerCase()} đã được cập nhật. Mọi người vào xem nhé.`, 'toi'); toast('Đã báo cho mọi người'); return;
    case 'copyall': if (!store.isMgr) return; shareText(activeStaff().filter(p => !UI.team || p.teamId === UI.team).map(textFor).join('\n\n')); return;
    case 'copyme': { if (!store.isMgr) return; const p = staffById(store.meId); if (p) shareText(textFor(p)); return; }
    case 'copy': { const x = $('#cpyTxt').value; navigator.clipboard.writeText(x).then(() => toast('Đã sao chép')).catch(() => { $('#cpyTxt').select(); toast('Hãy bôi đen rồi sao chép'); }); return; }
    case 'share': navigator.share({ text: $('#cpyTxt').value }).catch(() => {}); return;
    case 'perm': try { const r = await Notification.requestPermission(); toast(r === 'granted' ? 'Đã bật thông báo' : 'Trình duyệt chưa cho phép thông báo'); } catch (x) { toast('Trình duyệt này chưa hỗ trợ'); } render(); return;
    case 'cellOff': saveCell(OFF); return;
    case 'addRange': { const l = readRanges(); const last = l[l.length - 1] || {}; l.push({ a: last.b ? addMin(last.b, 240) : '', b: '' }); setRanges(l); const ins = document.querySelectorAll('#khoang .kA'); if (ins.length) ins[ins.length - 1].focus(); return; }
    case 'delRange': { const row = t.closest('.khoang-gio'), all = [...document.querySelectorAll('#khoang .khoang-gio')]; const l = readRanges(); l.splice(all.indexOf(row), 1); setRanges(l); return; }
    case 'cellClear': saveCell(''); return;
  }
  if (ds.pick) { pickMention(t); return; }
  if (ds.acc) { sheetPin(ds.acc); return; }
  if (ds.so) { pinDigit(ds.so); return; }
  if (ds.pinreset) { const p = staffById(ds.pinreset); if (p && await ask(`Đưa mã PIN của ${p.name} về mặc định 0000?`)) { closeSheet(); if (store.mode === 'firebase') setPinHash(p.id, null); else { const o = { ...p }; delete o.pinHash; put('staff', o); } toast('Mã PIN đã về 0000'); } return; }
  if (ds.go) { location.hash = '#' + ds.go; return; }
  if ('addnote' in ds) { sheetNote(null, ds.addnote || (UI.lichMode === 'thang' && ymOf(UI.day) !== UI.month ? `${UI.month}-01` : UI.day)); return; }
  if (ds.note) { sheetNote(ds.note); return; }
  if (ds.delnote) { if (await ask('Xoá ghi chú này?')) { closeSheet(); del('notes', ds.delnote); } return; }
  if (ds.ack) { const x = D().posts.find(o => o.id === ds.ack); if (x && store.meId) { put('posts', { ...x, reads: { ...(x.reads || {}), [store.meId]: new Date().toISOString() } }); toast('Đã xác nhận đã đọc'); } return; }
  if (ds.reads) { sheetReads(ds.reads); return; }
  if (ds.pin) { const x = D().posts.find(o => o.id === ds.pin); if (x) { put('posts', { ...x, pinned: !x.pinned }); toast(x.pinned ? 'Đã bỏ ghim' : 'Đã ghim lên đầu'); } return; }
  if (ds.delpost) { if (await ask('Xoá bài này?')) { del('posts', ds.delpost); D().comments.filter(c => c.target === 'posts/' + ds.delpost).forEach(c => del('comments', c.id)); } return; }
  if (ds.pre) { setRanges(parseShifts(ds.pre)); return; }
  if ('mode' in ds) { UI.lichMode = ds.mode; try { localStorage.setItem('naia-lich-mode', ds.mode); } catch (x) {} render(); return; }
  if ('team' in ds) { UI.team = ds.team; render(); return; }
  if (ds.day) { UI.day = ds.day; render(); return; }
  if (ds.goday) { UI.day = ds.goday; UI.lichMode = 'ngay'; goMonth(ymOf(ds.goday)); location.hash = '#lich'; render(); return; }
  if ('brush' in ds) { UI.brush = ds.brush; render(); return; }
  if (ds.editCell) { const [sid, d] = ds.editCell.split('|'); sheetCell(sid, d); return; }
  if (t.matches('td.c')) { if (!store.isMgr) return; const sid = ds.sid, d = Number(ds.d); if (UI.brush) { const cur = codeAt(D().sched[UI.month], sid, d), cv = coverOf(cur); setCell(sid, d, bareCode(cur) === UI.brush ? '' : UI.brush === OFF || !cv ? UI.brush : `${UI.brush}@${cv}`); } else sheetCell(sid, `${UI.month}-${pad(d)}`); return; }
  if (ds.lvtab) { UI.lvTab = ds.lvtab; render(); return; }
  const L = id => D().leaves.find(x => x.id === id), W = id => D().swaps.find(x => x.id === id);
  if (ds.ok) { const l = L(ds.ok); if (!l) return; put('leaves', { ...l, status: 'duyet', decidedAt: new Date().toISOString() }); notify(l.staffId, `Đơn nghỉ ${range(l)} của bạn đã được duyệt.`, 'nghi'); toast('Đã duyệt'); return; }
  if (ds.no) { sheetReject('leaves', ds.no); return; }
  if (ds.back) { const l = L(ds.back); if (l) put('leaves', { ...l, status: 'cho' }); return; }
  if (ds.dellv) { if (await ask(store.isMgr ? 'Xoá đơn này?' : 'Huỷ đơn xin nghỉ này?')) del('leaves', ds.dellv); return; }
  if (ds.swok) { const w = W(ds.swok); if (!w) return; try { await applySwap(w); } catch (x) { toast('Không đọc được lịch để đổi, thử lại'); return; } put('swaps', { ...w, status: 'duyet', decidedAt: new Date().toISOString() }); const m = `Đổi ca ${nameOf(w.a)} ⇄ ${nameOf(w.b)} (${fmtDs(w.da)}${w.db !== w.da ? ', ' + fmtDs(w.db) : ''}) đã được xác nhận. Lịch đã cập nhật.`; notify(w.a, m, 'toi'); notify(w.b, m, 'toi'); toast('Đã đổi ca trên lịch'); return; }
  if (ds.swno) { sheetReject('swaps', ds.swno); return; }
  if (ds.cmt) { const [col, id] = ds.cmt.split('|'); sheetComments(col, id); return; }
  if (ds.cmdel) { if (await ask('Xoá bình luận này?')) { del('comments', ds.cmdel); refreshComments(); } return; }
  if (ds.swdel) { if (await ask('Xoá yêu cầu đổi ca này? Lịch đã đổi sẽ không tự đổi lại.')) del('swaps', ds.swdel); return; }
  if (ds.edit) { sheetStaff(ds.edit); return; }
  if (ds.toggle) { const p = staffById(ds.toggle); if (p) { closeSheet(); put('staff', { ...p, active: p.active === false }); syncAccess(); } return; }
  if (ds.up) { const p = staffById(ds.up); moveUp('staff', D().staff.filter(x => x.teamId === (p || {}).teamId), ds.up); return; }
  if (ds.delst) { const p = staffById(ds.delst); if (p && await ask(`Xoá hẳn ${p.name}? Nên dùng "Ẩn" nếu muốn giữ lịch cũ.`)) { closeSheet(); del('staff', p.id); syncAccess(); } return; }
  if (ds.tedit) { sheetTeam(ds.tedit); return; }
  if (ds.tup) { moveUp('teams', D().teams, ds.tup); return; }
  if (ds.tdel) { const tm = teamOf(ds.tdel), n = D().staff.filter(p => p.teamId === ds.tdel).length; if (n) { toast(`Team còn ${n} người, chuyển họ sang team khác trước`); return; } if (tm && await ask(`Xoá team ${tm.name}?`)) { closeSheet(); del('teams', tm.id); } return; }
});
function mentionQuery(ta) { const m = ta.value.slice(0, ta.selectionStart).match(/(^|\s)@([^@\n]{0,25})$/); return m ? m[2] : null; }
function updMention(ta) {
  const box = ta.parentElement.querySelector('.goi-y'); if (!box) return;
  const q = mentionQuery(ta), fq = fold(q || '').trim();
  const list = q === null ? [] : activeStaff().filter(p => !fq || fold(p.name).includes(fq)).slice(0, 5);
  if (q && /\s$/.test(q) && activeStaff().some(p => fold(p.name) === fq)) list.length = 0; // vừa chọn xong tên
  box.hidden = !list.length;
  box.innerHTML = list.map(p => `<button type="button" data-pick="${esc(p.id)}">${avt(p)}<span><b>${esc(p.name)}</b><small>${esc((teamOf(p.teamId) || {}).name || '')}</small></span></button>`).join('');
}
function pickMention(btn) {
  const box = btn.closest('.goi-y'), ta = box.parentElement.querySelector('textarea'), p = staffById(btn.dataset.pick); if (!p) return;
  const pos = ta.selectionStart, before = ta.value.slice(0, pos).replace(/@([^@\n]{0,25})$/, '@' + p.name + ' ');
  ta.value = before + ta.value.slice(pos); ta.focus(); ta.setSelectionRange(before.length, before.length); box.hidden = true;
}
document.addEventListener('input', e => {
  if (e.target.id === 'timTen') { const q = fold(e.target.value).trim(); let any = false;
    document.querySelectorAll('[data-acc]').forEach(b => { const ok = !q || b.dataset.ten.includes(q); b.hidden = !ok; if (ok) any = true; });
    document.querySelectorAll('.nhom-tk').forEach(g => { g.hidden = ![...g.querySelectorAll('[data-acc]')].some(b => !b.hidden); });
    $('#khongThay').hidden = any; return; } if (e.target.matches('textarea[data-nhac]')) updMention(e.target); });
document.addEventListener('keydown', e => {
  if (e.target.matches('textarea[data-nhac]') && e.key === 'Enter' && !e.isComposing) {
    const box = e.target.parentElement.querySelector('.goi-y'), first = box && !box.hidden && box.querySelector('button');
    if (first) { e.preventDefault(); pickMention(first); return; }
    if (e.target.id === 'cmText' && !e.shiftKey) { e.preventDefault(); $('#cmForm').requestSubmit(); }
  }
  if (e.target.matches('textarea[data-nhac]') && e.key === 'Escape') { const box = e.target.parentElement.querySelector('.goi-y'); if (box && !box.hidden) { e.preventDefault(); box.hidden = true; } }
});
document.addEventListener('keydown', e => { if (PIN && $('#sheet').open && /^[0-9]$|^Backspace$/.test(e.key) && !e.target.matches('input,textarea')) { e.preventDefault(); pinDigit(e.key === 'Backspace' ? 'x' : e.key); } });
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('td.c')) { e.preventDefault(); e.target.click(); } });
document.addEventListener('change', e => {
  const id = e.target.id;
  if (id === 'lFrom' && $('#lTo') && $('#lTo').value < e.target.value) $('#lTo').value = e.target.value;
  if (['lStaff', 'lType', 'lFrom'].includes(id)) updRem();
  if (id === 'wDa' && $('#wDb')) $('#wDb').value = e.target.value;
  if (['wA', 'wB', 'wDa', 'wDb'].includes(id)) updSwapPrev();
});
document.addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, id = f.id;
  if (id.startsWith('vk') && viecSubmit(f)) return;
  if (id === 'setupForm') { try { await setupFirst($('#setupName').value.trim()); } catch (x) { toast('Thiết lập không thành công: ' + (x.code || x.message)); } return; }
  if (id === 'rjForm') {
    const note = $('#rjWhy').value.trim(); if (note.length < 3) { toast('Hãy ghi lý do từ chối'); return; }
    const col = f.dataset.col, x = D()[col].find(o => o.id === f.dataset.id); if (!x) { closeSheet(); return; }
    closeSheet(); put(col, { ...x, status: 'tuchoi', note, decidedAt: new Date().toISOString() });
    if (col === 'leaves') notify(x.staffId, `Đơn nghỉ ${range(x)} của bạn bị từ chối. Lý do: ${note}`, 'nghi');
    else { const m = `Yêu cầu đổi ca ${nameOf(x.a)} ⇄ ${nameOf(x.b)} (${fmtDs(x.da)}) bị từ chối. Lý do: ${note}`; notify(x.a, m, 'doica'); notify(x.b, m, 'doica'); }
    toast('Đã từ chối và báo cho người gửi'); return;
  }
  if (id === 'cmForm') {
    const text = $('#cmText').value.trim(); if (!text) return;
    const col = f.dataset.col, tid = f.dataset.id;
    put('comments', { id: uid('c'), target: `${col}/${tid}`, by: store.meId || '', byEmail: lower(store.auth.email), byMgr: store.isMgr, text: text.slice(0, 500), createdAt: new Date().toISOString() });
    notifyComment(col, tid, text);
    $('#cmText').value = ''; const gy = f.querySelector('.goi-y'); if (gy) gy.hidden = true; refreshComments(); return;
  }
  if (id === 'noteForm') {
    const text = $('#gText').value.trim(), date = $('#gDate').value, teamId = $('#gTeam').value; if (!text || !date) return;
    const old = D().notes.find(x => x.id === f.dataset.id);
    closeSheet(); put('notes', { ...(old || { id: uid('g'), by: store.meId || '', byEmail: lower(store.auth.email), createdAt: new Date().toISOString() }), date, teamId, text: text.slice(0, 200) });
    if ($('#gNotify') && $('#gNotify').checked) {
      const m = `Ghi chú ${WD[wdS(date)]} ${fmtDs(date)}${teamOf(teamId) ? ' (' + teamOf(teamId).name + ')' : ''}: ${text}`;
      if (!teamId) notify('all', m, 'lich'); else activeStaff().filter(p => p.teamId === teamId && p.id !== store.meId).forEach(p => notify(p.id, m, 'lich'));
    }
    if (ymOf(date) !== UI.month) goMonth(ymOf(date)); UI.day = date; render(); toast('Đã lưu ghi chú'); return;
  }
  if (id === 'postForm') {
    if (!store.isMgr) { closeSheet(); return; }
    const text = $('#pText').value.trim(); if (!text) return;
    const pinned = !!(store.isMgr && $('#pPin') && $('#pPin').checked), all = $('#pAll').checked;
    closeSheet(); put('posts', { id: uid('p'), text: text.slice(0, 1000), by: store.meId || '', byEmail: lower(store.auth.email), byMgr: store.isMgr, pinned, createdAt: new Date().toISOString() });
    if (!all) notifyMentions(text, 'trong bài đăng', 'tin'); // đã báo mọi người thì không báo trùng
    if (all) notify('all', `${myName()} đăng thông báo trên bảng tin: ${clip(text)}`, 'tin');
    if (view() !== 'tin') location.hash = '#tin'; toast('Đã đăng'); return;
  }
  if (id === 'cellForm') {
    const rs = readRanges().filter(r => r.a || r.b).map(r => ({ a: normTime(r.a), b: normTime(r.b) }));
    if (!rs.length || rs.some(r => !r.a || !r.b)) { toast('Chọn đủ giờ bắt đầu và kết thúc'); return; }
    if (rs.some(r => r.a === r.b)) { toast('Giờ bắt đầu và kết thúc phải khác nhau'); return; }
    rs.sort((x, y) => x.a.localeCompare(y.a));
    for (let i = 1; i < rs.length; i++) if (rs[i - 1].b > rs[i - 1].a && rs[i].a < rs[i - 1].b) { toast(`Hai khoảng giờ bị chồng nhau (${rs[i - 1].a}–${rs[i - 1].b} và ${rs[i].a}–${rs[i].b})`); return; }
    saveCell(rs.map(r => `${r.a}-${r.b}`).join('+')); return;
  }
  if (id === 'lvForm') {
    let from = $('#lFrom').value, to = $('#lTo').value; if (!from || !to) return; if (to < from) [from, to] = [to, from];
    if (daysBetween(from, to).length > 60) { toast('Mỗi đơn tối đa 60 ngày'); return; }
    const sid = $('#lStaff').value, type = $('#lType').value;
    closeSheet();
    put('leaves', { id: uid('l'), staffId: sid, from, to, type, reason: $('#lWhy').value.trim().slice(0, 300), status: 'cho', createdAt: new Date().toISOString(), byEmail: lower(store.auth.email) });
    notify('mgr', `${nameOf(sid)} xin nghỉ ${fmtDs(from)}${to !== from ? '–' + fmtDs(to) : ''} (${type}).`, 'nghi');
    UI.lvTab = 'cho'; const go = store.isMgr ? 'nghi' : 'toi'; if (view() !== go) location.hash = '#' + go; else render(); toast('Đã gửi đơn, chờ Admin duyệt'); return;
  }
  if (id === 'swForm') {
    const a = $('#wA').value, b = $('#wB').value, da = $('#wDa').value, db = $('#wDb').value, why = $('#wWhy').value.trim().slice(0, 200);
    if (a === b) { toast('Chọn hai người khác nhau'); return; } if (!da || !db) return;
    closeSheet();
    put('swaps', { id: uid('w'), a, b, da, db, reason: why, status: 'cho', createdAt: new Date().toISOString(), byEmail: lower(store.auth.email) });
    const m = `${nameOf(a)} xin đổi ca với ${nameOf(b)} (${fmtDs(da)}${db !== da ? ' ⇄ ' + fmtDs(db) : ''}).`;
    notify('mgr', m, 'doica'); notify(b, m, 'doica');
    const go = store.isMgr ? 'doica' : 'toi'; if (view() !== go) location.hash = '#' + go; else render(); toast('Đã gửi, chờ Admin xác nhận'); return;
  }
  if (id === 'stForm') {
    const name = $('#sName').value.trim(); if (!name) return; const eid = f.dataset.id, email = lower($('#sEmail').value);
    if (email && D().staff.some(x => x.id !== eid && lower(x.email) === email)) { toast('Gmail này đã gắn với người khác'); return; }
    const ed = staffById(eid);
    const o = ed ? { ...ed } : { id: uid('s'), order: D().staff.reduce((m, x) => Math.max(m, x.order || 0), 0) + 1, active: true };
    const an = $('#sAnn').value.trim();
    Object.assign(o, { name, teamId: $('#sTeam').value, position: $('#sPos').value.trim(), email, phone: $('#sPhone').value.trim(), isManager: $('#sMgr').checked });
    if (f.querySelector('input[name="sLoai"]:checked').value === 'ctv') {
      if (eid && eid === store.meId) { toast('Không tự chuyển tài khoản của mình thành cộng tác viên được'); return; }
      Object.assign(o, { ctv: true, isManager: false });
    } else delete o.ctv;
    if (an === '') delete o.annual; else o.annual = Math.max(0, Math.min(60, Number(an) || 0));
    const np = $('#sPin') ? $('#sPin').value.trim() : '';
    if (np && !/^\d{4}$/.test(np)) { toast('Mã PIN phải đúng 4 chữ số'); return; }
    if (np && store.mode === 'firebase') { delete o.pinHash; setPinHash(o.id, np === PIN_MACDINH ? null : await hashPin(o.id, np)); } // PIN lưu riêng ở pins/{id}, nhân viên không đọc được
    else if (np) { if (np === PIN_MACDINH) delete o.pinHash; else o.pinHash = await hashPin(o.id, np); }
    if (ed && ed.id === store.meId && ed.isManager && !o.isManager && !(await ask('Bạn đang bỏ quyền Admin của chính mình. Tiếp tục?'))) return;
    closeSheet(); put('staff', o); syncAccess(); toast(ed ? (np ? `Đã lưu, mã PIN mới của ${name} là ${np}` : 'Đã lưu') : 'Đã thêm ' + name + ' (mã PIN 0000)'); return;
  }
  if (id === 'tmForm') {
    const name = $('#tName').value.trim(); if (!name) return; const et = teamOf(f.dataset.id);
    const o = et ? { ...et } : { id: uid('t'), order: D().teams.reduce((m, x) => Math.max(m, x.order || 0), 0) + 1 };
    Object.assign(o, { name, minStaff: Math.max(0, Math.min(50, Number($('#tMin').value) || 0)), color: $('#tColor').value });
    closeSheet(); put('teams', o); toast('Đã lưu team'); return;
  }
  if (id === 'cfgForm') {
    const pre = $('#cPre').value.split(',').map(s => s.trim()).filter(Boolean).map(s => { const parts = s.split('+').map(x => { const [a, b] = x.split('-'); const A = normTime(a), B = normTime(b); return A && B && A !== B ? `${A}-${B}` : null; }); return parts.includes(null) ? null : parts.join('+'); });
    if (pre.includes(null)) { toast('Mẫu giờ chưa đúng, ví dụ: 08:00-16:00'); return; }
    const ann = Math.max(0, Math.min(60, Number($('#cAnn').value) || 0));
    const own = $('#cOwn') ? $('#cOwn').value.split(/[,\s]+/).map(s => s.trim()).filter(Boolean) : null;
    if (own && own.some(e => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))) { toast('Email của Hương chưa đúng'); return; }
    closeSheet(); setCfg({ annual: ann, presets: [...new Set(pre)].slice(0, 12) }); if (own) setOwners(own); toast('Đã lưu cài đặt');
  }
});
window.addEventListener('hashchange', () => { xinDong(); render(); window.scrollTo(0, 0); });
window.addEventListener('scroll', () => document.body.classList.toggle('da-cuon', window.scrollY > 30), { passive: true });
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  const coSW = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(() => {});
  // Có bản app mới: tải lại khi không đang nhập dở (không có bảng nào đang mở), hoặc lần sau mở lại app
  let canTai = false;
  const taiLai = () => { if (!canTai) return; if (nhapDo() || (document.querySelector('dialog[open]') && !document.hidden)) return; canTai = false; location.reload(); };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!coSW) return; canTai = true; taiLai(); });
  document.addEventListener('visibilitychange', taiLai);
  document.addEventListener('close', taiLai, true);
}

init(() => { render(); pushNew(); if (cmtOpen) refreshComments(); checkShiftSoon(); });
watchMonth(UI.month);

/* Máy tính: lăn chuột dọc trên dải ngày / dải team thì cuộn ngang */
document.addEventListener('wheel', e => {
  const k = e.target.closest('.dai-ngay, .ke-ngang'); if (!k || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  if (k.scrollWidth <= k.clientWidth) return;
  k.scrollLeft += e.deltaY; e.preventDefault();
}, { passive: false });

// Giao diện "kiểu Apple" (chuyển động lò xo, vuốt để đóng, màn Lịch màu team…): giao diện chính từ 18/12.
import('./apple.js');
