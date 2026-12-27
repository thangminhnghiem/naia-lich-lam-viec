// Việc Hương giao + KPI đúng hạn (21/12/2026) — phần của người được giao (Thắng, team Marketing).
// Hương thường giao việc bằng tin nhắn, nên người nhận tự ghi việc vào đây; Hương xác nhận hạn, duyệt "Đạt" / "Trả lại"
// ở app Naia Retreat (Quản lý, chế độ Hương, viec_owner.js). Dữ liệu: Firestore 'viec' (loai 'giao', kpi: true).
// viec {loai:'giao', kpi:true, to: staffId, toEmail, toName, text, nguon (tin nhắn gốc), giaoNgay 'YYYY-MM-DD',
//       han / hanGoc 'YYYY-MM-DDTHH:MM', uuTien '' | 'gap', lap '' | 'tuan' | 'thang',
//       tt 'choxn' (chờ Hương xác nhận) | 'nhan' (đang làm) | 'choduyet' | 'xong' (Hương bấm Đạt),
//       tao 'nv' | 'owner', by, byEmail, createdAt, xnLuc, tuXn, xinDoi {han, lyDo, at} | null, soDoi,
//       ketQua {link, note}, baoXongLuc, traLai, xongLuc, dungHan, bl [{ai, ten, text, at}], lichSu [{at, text}]}
// Quá 24 giờ Hương chưa xác nhận → coi như đồng ý (Apps Script file Sheet Lịch ghi tt 'nhan', tuXn).
import { store, put, del, lower, saveDevice, removeDevice } from './store.js';
import { firebaseConfig, vapidKey } from './config.js';

let H = null; // tiện ích của app.js: esc, openSheet, closeSheet, toast, ask, render, me
export function setupViec(h) { H = h; }

const pad = n => String(n).padStart(2, '0');
const giaTri = t => `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}T${pad(t.getHours())}:${pad(t.getMinutes())}`;
const bayGio = () => giaTri(new Date());
const uid = () => 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const THU = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const NGAY = 864e5;
export const TU_XN_GIO = 24;

// Trạng thái thực: việc chờ xác nhận quá 24 giờ → coi như Hương đã đồng ý.
export const ttCua = x => x.tt === 'choxn' && Date.now() - new Date(x.createdAt).getTime() > TU_XN_GIO * 3600e3 ? 'nhan' : x.tt;
const xong = x => x.tt === 'xong';
const mo = x => !xong(x);
export const quaHan = x => mo(x) && ttCua(x) !== 'choduyet' && x.han && x.han < bayGio();
const conNgay = x => x.han ? (new Date(x.han) - Date.now()) / NGAY : Infinity;
const sapHan = x => mo(x) && !quaHan(x) && ttCua(x) === 'nhan' && conNgay(x) <= 2;

export function nhanHan(h) {
  if (!h) return '';
  const t = new Date(h), hom = new Date(); hom.setHours(0, 0, 0, 0);
  const k = Math.round((new Date(t.getFullYear(), t.getMonth(), t.getDate()) - hom) / NGAY);
  const ngay = k === 0 ? 'Hôm nay' : k === 1 ? 'Mai' : k === -1 ? 'Hôm qua' : `${THU[t.getDay()]} ${t.getDate()}/${t.getMonth() + 1}`;
  return `${ngay} ${pad(t.getHours())}:${pad(t.getMinutes())}`;
}
const gioLuc = iso => { const t = new Date(iso); return isNaN(t) ? '' : `${pad(t.getHours())}:${pad(t.getMinutes())} ${t.getDate()}/${t.getMonth() + 1}`; };
const soNgayTre = (tu, den) => Math.max(1, Math.ceil((new Date(den) - new Date(tu)) / NGAY));

// KPI của 1 tháng (ym 'YYYY-MM') cho 1 danh sách việc: chỉ tính việc đã xác nhận có hạn trong tháng.
export function kpi(ds, ym) {
  const k = { giao: 0, dung: 0, tre: 0, ngayTre: 0, traLai: 0, choHan: 0 };
  const nay = bayGio();
  ds.filter(x => x.kpi && x.han && x.han.slice(0, 7) === ym && ttCua(x) !== 'choxn').forEach(x => {
    k.giao++; k.traLai += Number(x.traLai) || 0;
    if (xong(x)) { if (x.dungHan) k.dung++; else { k.tre++; k.ngayTre += soNgayTre(x.han, x.baoXongLuc || x.xongLuc); } }
    else if (x.han < nay && !(ttCua(x) === 'choduyet' && x.baoXongLuc && new Date(x.baoXongLuc) <= new Date(x.han))) { k.tre++; k.ngayTre += soNgayTre(x.han, new Date()); }
    else k.choHan++;
  });
  k.tinh = k.dung + k.tre;
  k.tiLe = k.tinh ? Math.round(k.dung * 100 / k.tinh) : null;
  k.tbTre = k.tre ? Math.round(k.ngayTre * 10 / k.tre) / 10 : 0;
  return k;
}

const myTasks = () => (store.data.viec || []).filter(x => x.kpi && x.loai === 'giao' && x.to === store.meId);
// Tab Việc hiện với người có việc, team Marketing, Admin và cộng tác viên.
export const showViecTab = () => !!store.meId && (myTasks().length > 0 || store.isMgr || store.isCtv || (store.data.staff.find(p => p.id === store.meId) || {}).teamId === 'mkt');
// Số đỏ trên tab: quá hạn + sắp hạn + bị trả lại / Hương mới trả lời chưa xem.
const KHOA_XEM = 'naia-viec-xem';
export function soViec() {
  const moc = localStorage.getItem(KHOA_XEM) || '';
  return myTasks().filter(x => mo(x) && (quaHan(x) || sapHan(x) || (x.bl || []).some(c => (c.ai === 'owner' || c.ai === 'admin') && String(c.at) > moc))).length;
}
export function daXemViec() { try { localStorage.setItem(KHOA_XEM, new Date().toISOString()); } catch (e) {} }

/* ---------------- giao diện ---------------- */
const UIV = { tab: 'mo' };
const N = (cls, t) => `<span class="nhan ${cls}">${t}</span>`;
function nhanTt(x) {
  const t = ttCua(x);
  if (xong(x)) return x.dungHan ? N('ok', 'Đạt') : N('cam', 'Đạt · trễ');
  if (t === 'choduyet') return N('tim', 'Chờ duyệt');
  if (quaHan(x)) return N('do', 'Quá hạn');
  if (t === 'choxn') return N('xam', 'Chờ xác nhận');
  if (x.xinDoi) return N('cam', 'Xin dời hạn');
  const c = conNgay(x);
  if (c <= 2) return N('cam', c < 1 ? 'Còn dưới 1 ngày' : `Còn ${Math.floor(c)} ngày`);
  return N('xanh', 'Đang làm');
}
function phu(x) {
  const e = H.esc, a = [];
  if (x.han) a.push((quaHan(x) ? `Hạn ${e(nhanHan(x.han))} · trễ ${soNgayTre(x.han, new Date())} ngày` : `Hạn ${e(nhanHan(x.han))}`));
  if (x.tao === 'admin') a.push('Admin giao');
  if (x.uuTien === 'gap') a.push('Gấp');
  if (x.lap) a.push(x.lap === 'tuan' ? 'lặp mỗi tuần' : 'lặp mỗi tháng');
  if (ttCua(x) === 'choxn') a.push('chờ Hương xác nhận hạn');
  if (ttCua(x) === 'choduyet' && x.baoXongLuc) a.push(`báo xong ${e(gioLuc(x.baoXongLuc))}`);
  if (x.traLai && ttCua(x) === 'nhan') a.push(`bị trả lại ${x.traLai} lần`);
  return a.join(' · ');
}
const dong = x => `<button class="dong" data-vk="${H.esc(x.id)}"><div class="giua"><b>${H.esc(x.text)}</b><span class="${quaHan(x) ? 'do' : ''}">${phu(x)}</span></div><div class="phai">${nhanTt(x)}</div><span class="mui" aria-hidden="true">›</span></button>`;
const nhom = (tieu, ds) => ds.length ? `<div class="dau-nhom"><h2>${tieu}<small class="vk-so">${ds.length}</small></h2></div><div class="the ds vk-ds">${ds.map(dong).join('')}</div>` : '';
const theoHan = (a, b) => String(a.han || '9').localeCompare(String(b.han || '9'));

export function vViec() {
  daXemViec();
  const ds = myTasks(), ym = bayGio().slice(0, 7), k = kpi(ds, ym), th = Number(ym.slice(5));
  const p = k.tiLe == null ? 0 : k.tiLe;
  const oKpi = `<div class="the vk-kpi"><div class="vk-vong" style="--p:${p}" role="img" aria-label="Đúng hạn ${k.tiLe == null ? 'chưa có' : p + '%'}"><i>${k.tiLe == null ? '–' : p + '%'}</i></div>
<div><p class="vk-lon">Đúng hạn tháng ${th}</p><p class="mo nho">${k.tinh ? `${k.dung} / ${k.tinh} việc xong đúng hạn${k.tre ? ` · trễ ${k.tre}` : ''}` : 'Chưa có việc đến hạn trong tháng'}${k.traLai ? ` · trả lại ${k.traLai} lần` : ''}</p></div></div>`;
  let h = store.isCtv ? '' : oKpi; // cộng tác viên: việc trước, KPI ở cuối
  const dangMo = ds.filter(mo), daXong = ds.filter(xong).sort((a, b) => String(b.xongLuc).localeCompare(String(a.xongLuc)));
  h += `<div class="phan-doan" role="tablist"><button role="tab" class="${UIV.tab === 'mo' ? 'chon' : ''}" data-a="vkTab" data-t="mo">Đang mở · ${dangMo.length}</button><button role="tab" class="${UIV.tab === 'xong' ? 'chon' : ''}" data-a="vkTab" data-t="xong">Đã xong · ${daXong.length}</button></div>`;
  if (UIV.tab === 'mo') {
    const qh = dangMo.filter(quaHan).sort(theoHan), sh = dangMo.filter(sapHan).sort(theoHan);
    const cho = dangMo.filter(x => ['choxn', 'choduyet'].includes(ttCua(x))).sort(theoHan);
    const lam = dangMo.filter(x => !qh.includes(x) && !sh.includes(x) && !cho.includes(x)).sort(theoHan);
    h += nhom('Quá hạn', qh) + nhom('Sắp đến hạn', sh) + nhom('Đang làm', lam) + nhom('Chờ Hương', cho);
    if (!dangMo.length) h += `<p class="trong">Không có việc nào đang mở. Khi Hương nhắn giao việc, bấm nút bên dưới để ghi lại.</p>`;
  } else {
    h += daXong.length ? `<div class="the ds vk-ds" style="margin-top:6px">${daXong.slice(0, 60).map(dong).join('')}</div>` : `<p class="trong">Chưa có việc nào được Hương bấm Đạt.</p>`;
  }
  if (store.isCtv) h += `<div class="vk-kpi-cuoi">${oKpi}</div>`;
  h += oThongBao();
  h += `<div class="vk-cach"></div><button class="nut-chinh ca-dong vk-them" data-a="vkMoi">+ Ghi việc Hương giao</button>`;
  return h;
}

/* ---------------- bảng trượt ---------------- */
function sheetGhi(x) {
  const e = H.esc, sua = !!x, han = x && x.han ? x.han.split('T') : ['', '17:00'];
  const chip = (ten, gt, cur, nhan) => `<label class="chip vk-chip"><input type="radio" name="${ten}" value="${gt}" ${cur === gt ? 'checked' : ''}>${nhan}</label>`;
  H.openSheet(sua ? 'Sửa việc' : 'Ghi việc Hương giao', `<form id="vkForm" class="form" data-id="${e(x ? x.id : '')}">
<label class="truong">Tin nhắn của Hương (dán vào, không bắt buộc)<textarea id="vkNguon" maxlength="1500" placeholder="Dán tin nhắn giao việc của Hương…">${e(x ? x.nguon : '')}</textarea></label>
<label class="truong">Việc cần làm<input id="vkText" required maxlength="200" value="${e(x ? x.text : '')}" placeholder="Ví dụ: Bài Facebook ưu đãi Tết" autocomplete="off"></label>
<div class="vk-2"><label class="truong">Hương giao ngày<input type="date" id="vkGiao" value="${e(x ? x.giaoNgay : bayGio().slice(0, 10))}"></label>
<label class="truong">Hạn chót<input type="date" id="vkNgay" required value="${e(han[0])}"></label></div>
<label class="truong">Giờ hạn chót<input type="time" id="vkGio" value="${e(han[1] || '17:00')}"></label>
<div class="truong">Mức độ<div class="chips">${chip('vkUt', '', x ? x.uuTien || '' : '', 'Thường')}${chip('vkUt', 'gap', x ? x.uuTien || '' : '', 'Gấp')}</div></div>
<div class="truong">Lặp lại<div class="chips">${chip('vkLap', '', x ? x.lap || '' : '', 'Không')}${chip('vkLap', 'tuan', x ? x.lap || '' : '', 'Mỗi tuần')}${chip('vkLap', 'thang', x ? x.lap || '' : '', 'Mỗi tháng')}</div></div>
<p class="ghi">Hương sẽ nhận thông báo để xác nhận nội dung và hạn chót. Nếu sau ${TU_XN_GIO} giờ Hương chưa bấm, app coi như Hương đã đồng ý. Hạn đã xác nhận mới được tính KPI.</p>
<button class="nut-chinh ca-dong" type="submit">${sua ? 'Lưu' : 'Gửi Hương xác nhận'}</button>
${sua ? '<button class="nut-phu do" type="button" data-a="vkXoa">Xoá việc này</button>' : ''}</form>`);
}

function sheetMo(id) {
  const x = myTasks().find(o => o.id === id); if (!x) return;
  const e = H.esc, t = ttCua(x);
  const buoc = ['Đã ghi', x.tao === 'admin' ? 'Admin giao' : 'Hương xác nhận', 'Đang làm', 'Chờ duyệt', 'Đạt'];
  const toi = xong(x) ? 5 : t === 'choduyet' ? 3 : t === 'nhan' ? 2 : 1;
  let b = `<ol class="vk-buoc" aria-label="Tiến độ">${buoc.map((s, i) => `<li class="${i < toi ? 'xong' : i === toi ? 'nay' : ''}">${s}</li>`).join('')}</ol>`;
  if (x.nguon) b += `<div class="vk-goc"><small>Hương nhắn${x.giaoNgay ? ' · ' + e(x.giaoNgay.slice(8) + '/' + x.giaoNgay.slice(5, 7)) : ''}</small>${e(x.nguon)}</div>`;
  b += `<p class="vk-tt"><b>Hạn:</b> ${e(nhanHan(x.han))}${x.hanGoc && x.hanGoc !== x.han ? ` <span class="mo">(hạn đầu ${e(nhanHan(x.hanGoc))})</span>` : ''} · <b>Mức độ:</b> ${x.uuTien === 'gap' ? 'Gấp' : 'Thường'}${x.lap ? ' · ' + (x.lap === 'tuan' ? 'Lặp mỗi tuần' : 'Lặp mỗi tháng') : ''}</p>`;
  if (t === 'choxn') b += `<p class="bao">Đang chờ Hương xác nhận hạn. Bạn vẫn sửa được nội dung và hạn chót.</p>`;
  if (x.xinDoi) b += `<p class="bao">Đã xin dời hạn sang <b>${e(nhanHan(x.xinDoi.han))}</b>, chờ Hương đồng ý.</p>`;
  if (x.ketQua && (x.ketQua.link || x.ketQua.note)) b += `<div class="vk-goc"><small>Kết quả đã báo</small>${x.ketQua.link ? `<a href="${e(/^https?:\/\//.test(x.ketQua.link) ? x.ketQua.link : 'https://' + x.ketQua.link)}" target="_blank" rel="noopener">${e(x.ketQua.link)}</a><br>` : ''}${e(x.ketQua.note || '')}</div>`;
  if (mo(x) && t !== 'choduyet') {
    b += `<form id="vkXong" class="form" data-id="${e(x.id)}" style="margin-top:12px">
<label class="truong">Link kết quả (bài đăng, Drive, Canva…)<input id="vkLink" inputmode="url" autocomplete="off" placeholder="https://" value="${e(x.ketQua ? x.ketQua.link : '')}"></label>
<label class="truong">Ghi chú cho Hương<textarea id="vkNote" maxlength="800">${e(x.ketQua ? x.ketQua.note : '')}</textarea></label>
<button class="nut-chinh ca-dong" type="submit">Báo xong, gửi Hương duyệt</button></form>
<div class="hang-nut vk-2nut">${t === 'choxn' ? `<button class="nut-phu" data-a="vkSua" data-id="${e(x.id)}">Sửa việc</button>` : x.xinDoi ? '' : `<button class="nut-phu" data-a="vkDoi" data-id="${e(x.id)}">Xin dời hạn</button>`}</div>`;
  }
  if (t === 'choduyet') b += `<p class="bao">Đã báo xong lúc ${e(gioLuc(x.baoXongLuc))}${new Date(x.baoXongLuc) <= new Date(x.han) ? ' (đúng hạn)' : ''}. Chờ Hương duyệt.</p>`;
  if (xong(x)) b += `<p class="bao">${e(x.boi || 'Hương')} bấm <b>Đạt</b> lúc ${e(gioLuc(x.xongLuc))}. ${x.dungHan ? 'Tính là đúng hạn.' : 'Tính là trễ hạn.'}</p>`;
  const bl = (x.bl || []).map(c => `<div class="vk-bl ${c.ai === 'owner' || c.ai === 'admin' ? 'huong' : ''}"><b>${e(c.ai === 'owner' ? 'Hương' : c.ai === 'admin' ? 'Admin' : c.ten || 'Bạn')}</b> <span class="mo">${e(gioLuc(c.at))}</span><div>${e(c.text)}</div></div>`).join('');
  b += `<div class="dau-nhom" style="margin-top:20px"><h2 style="font-size:18px">Trao đổi với Hương</h2></div>${bl || '<p class="trong">Chưa có trao đổi.</p>'}
<form id="vkBl" class="form" data-id="${e(x.id)}" style="margin-top:8px"><label class="truong">Viết cho Hương<textarea id="vkBlText" maxlength="500"></textarea></label><button class="nut-phu" type="submit">Gửi</button></form>`;
  const ls = (x.lichSu || []).slice(-12).reverse();
  if (ls.length) b += `<details class="vk-ls"><summary>Lịch sử (${(x.lichSu || []).length})</summary>${ls.map(l => `<p><span class="mo">${e(gioLuc(l.at))}</span> ${e(l.text)}</p>`).join('')}</details>`;
  H.openSheet(x.text, b);
}

function sheetDoi(id) {
  const x = myTasks().find(o => o.id === id); if (!x) return;
  const [d, g] = (x.han || '').split('T');
  H.openSheet('Xin dời hạn', `<form id="vkDoiForm" class="form" data-id="${H.esc(x.id)}"><p class="ghi">Hạn hiện tại: <b>${H.esc(nhanHan(x.han))}</b>. Hương đồng ý thì hạn mới có hiệu lực, app vẫn ghi lại số lần dời.</p>
<div class="vk-2"><label class="truong">Ngày mới<input type="date" id="vkDoiNgay" required value="${H.esc(d || '')}"></label><label class="truong">Giờ<input type="time" id="vkDoiGio" value="${H.esc(g || '17:00')}"></label></div>
<label class="truong">Lý do<textarea id="vkDoiLyDo" required maxlength="300"></textarea></label><button class="nut-chinh ca-dong" type="submit">Gửi Hương</button></form>`);
}

const meName = () => (store.data.staff.find(p => p.id === store.meId) || {}).name || '';
const them = (x, text) => { x.lichSu = (x.lichSu || []).concat([{ at: new Date().toISOString(), text }]).slice(-40); return x; };

export async function viecClick(a, t) {
  switch (a) {
    case 'vkTab': UIV.tab = t.dataset.t; H.render(); return true;
    case 'vkMoi': sheetGhi(null); return true;
    case 'vkSua': if (await H.boNhapDo()) sheetGhi(myTasks().find(o => o.id === t.dataset.id)); return true;
    case 'vkDoi': if (await H.boNhapDo()) sheetDoi(t.dataset.id); return true;
    case 'vkXoa': {
      const id = document.querySelector('#vkForm').dataset.id, x = myTasks().find(o => o.id === id);
      if (!x || x.tt !== 'choxn') { H.toast('Chỉ xoá được việc chưa được Hương xác nhận'); return true; }
      if (await H.ask('Xoá việc này?')) { del('viec', id); H.closeSheet(); H.toast('Đã xoá'); }
      return true;
    }
    case 'vkTbBat': await batThongBao(); H.render(); return true;
    case 'vkTbTat': await tatThongBao(); H.render(); return true;
  }
  if (t.dataset.vk) { sheetMo(t.dataset.vk); return true; }
  return false;
}

export function viecSubmit(f) {
  const v = s => (f.querySelector(s) || {}).value || '';
  const now = new Date().toISOString();
  if (f.id === 'vkForm') {
    const text = v('#vkText').trim(), ngay = v('#vkNgay');
    if (!text || !ngay) { H.toast('Ghi tên việc và hạn chót'); return true; }
    const han = `${ngay}T${v('#vkGio') || '17:00'}`;
    const ut = (f.querySelector('input[name="vkUt"]:checked') || {}).value || '', lap = (f.querySelector('input[name="vkLap"]:checked') || {}).value || '';
    const cu = myTasks().find(o => o.id === f.dataset.id);
    if (cu && cu.tt !== 'choxn') { H.toast('Việc đã được xác nhận, không sửa được nữa'); return true; }
    const me = store.data.staff.find(p => p.id === store.meId) || {};
    const x = cu ? { ...cu } : { id: uid(), loai: 'giao', kpi: true, tt: 'choxn', tao: 'nv', to: store.meId, toEmail: lower(me.email || (store.mode === 'firebase' ? store.auth.email : '')), toName: me.name || '', by: store.meId, byEmail: store.mode === 'firebase' ? lower(store.auth.email) : '', createdAt: now, bl: [], lichSu: [], traLai: 0, soDoi: 0, xinDoi: null, ketQua: null, baoXongLuc: '', xongLuc: '', dungHan: false, xnLuc: '', tuXn: false, hanGoc: '' };
    Object.assign(x, { text: text.slice(0, 200), nguon: v('#vkNguon').trim().slice(0, 1500), giaoNgay: v('#vkGiao'), han, uuTien: ut, lap });
    them(x, cu ? `${meName()} sửa việc (hạn ${nhanHan(han)})` : `${meName()} ghi việc, hạn ${nhanHan(han)}`);
    put('viec', x); H.closeSheet(); H.toast(cu ? 'Đã lưu' : 'Đã gửi Hương xác nhận'); return true;
  }
  if (f.id === 'vkXong') {
    const x = myTasks().find(o => o.id === f.dataset.id); if (!x) return true;
    const link = v('#vkLink').trim().slice(0, 500), note = v('#vkNote').trim().slice(0, 800);
    if (!link && !note) { H.toast('Dán link kết quả hoặc viết ghi chú cho Hương'); return true; }
    const m = them({ ...x, tt: 'choduyet', ketQua: { link, note }, baoXongLuc: now, xinDoi: null }, `${meName()} báo xong${new Date(now) <= new Date(x.han) ? ' (đúng hạn)' : ' (trễ hạn)'}`);
    put('viec', m); H.closeSheet(); H.toast('Đã gửi Hương duyệt'); return true;
  }
  if (f.id === 'vkDoiForm') {
    const x = myTasks().find(o => o.id === f.dataset.id); if (!x) return true;
    const han = `${v('#vkDoiNgay')}T${v('#vkDoiGio') || '17:00'}`, lyDo = v('#vkDoiLyDo').trim().slice(0, 300);
    if (!v('#vkDoiNgay') || !lyDo) { H.toast('Chọn ngày mới và ghi lý do'); return true; }
    const m = them({ ...x, xinDoi: { han, lyDo, at: now } }, `${meName()} xin dời hạn sang ${nhanHan(han)}: ${lyDo}`);
    put('viec', m); H.closeSheet(); H.toast('Đã gửi Hương'); return true;
  }
  if (f.id === 'vkBl') {
    const x = myTasks().find(o => o.id === f.dataset.id), text = v('#vkBlText').trim(); if (!x || !text) return true;
    put('viec', { ...x, bl: (x.bl || []).concat([{ ai: 'nv', ten: meName(), text: text.slice(0, 500), at: now }]) });
    const giu = ['#vkLink', '#vkNote'].map(s => [s, (document.querySelector(s) || {}).value]); // gửi trao đổi không làm mất phần báo xong đang gõ
    sheetMo(x.id); giu.forEach(([s, t]) => { const o = document.querySelector(s); if (o && t != null) o.value = t; }); return true;
  }
  return false;
}

/* ---------------- thông báo khi app đóng (FCM) ---------------- */
// Ghi mã thiết bị vào Firestore 'may'; Apps Script của file Sheet Lịch đọc mỗi 5 phút rồi gửi tin.
const KHOA_TB = 'naia-viec-tb';
const laIphone = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const laApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function trangThaiTb() {
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) return laIphone() && !laApp() ? 'can-cai' : 'khong';
  if (Notification.permission === 'denied') return 'chan';
  return Notification.permission === 'granted' && localStorage.getItem(KHOA_TB) === store.meId ? 'bat' : 'chua';
}
function oThongBao() {
  const tt = trangThaiTb();
  if (tt === 'bat') return `<p class="ghi vk-tb">Máy này đã bật thông báo việc · <button class="nut-lien" data-a="vkTbTat">Tắt</button></p>`;
  if (tt === 'khong') return '';
  if (tt === 'can-cai') return `<p class="bao">Muốn điện thoại báo khi Hương xác nhận, duyệt hoặc việc sắp đến hạn: bấm <b>Chia sẻ</b> → <b>Thêm vào MH chính</b>, rồi mở app từ icon trên màn hình.</p>`;
  if (tt === 'chan') return `<p class="bao">Thông báo đang bị chặn. ${laIphone() ? 'Mở <b>Cài đặt</b> → <b>Thông báo</b> → chọn app này → bật <b>Cho phép thông báo</b>.' : 'Bấm biểu tượng ổ khoá cạnh địa chỉ web → <b>Thông báo</b> → <b>Cho phép</b>.'}</p>`;
  return `<div class="bao">Bật thông báo để điện thoại báo khi Hương xác nhận, duyệt, trả lại việc, và trước hạn chót 1 ngày, kể cả khi app đang đóng.<div class="hang-nut"><button class="nut-phu" data-a="vkTbBat">Bật thông báo</button></div></div>`;
}
const bam = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
async function batThongBao() {
  try {
    const q = await Notification.requestPermission();
    if (q !== 'granted') { H.toast('Trình duyệt chưa cho phép thông báo'); return; }
    const reg = await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready;
    if (store.mode === 'demo') {
      await reg.showNotification('Việc · Hương đã xác nhận', { body: '(Dùng thử) Thông báo sẽ hiện như thế này.', icon: 'icons/icon-192.png', tag: 'naia-viec' });
    } else {
      if (!vapidKey) throw new Error('js/config.js chưa có vapidKey.');
      const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
      const [a, m] = await Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-messaging.js')]);
      if (!(await m.isSupported())) throw new Error('Trình duyệt này không nhận được thông báo.');
      const app = a.getApps()[0] || a.initializeApp(firebaseConfig);
      const token = await m.getToken(m.getMessaging(app), { vapidKey, serviceWorkerRegistration: reg });
      if (!token) throw new Error('Không lấy được mã thiết bị.');
      const id = await bam(token);
      await saveDevice(id, { token, staffId: store.meId, email: store.auth.staffId ? '' : lower(store.auth.email), app: 'lich', may: laIphone() ? 'iPhone' : /android/i.test(navigator.userAgent) ? 'Android' : 'Máy khác', at: new Date().toISOString() });
      localStorage.setItem(KHOA_TB + '-id', id);
    }
    localStorage.setItem(KHOA_TB, store.meId);
    H.toast('Đã bật thông báo việc');
  } catch (e) { H.toast('Không bật được thông báo: ' + (e.code || e.message)); }
}
async function tatThongBao() {
  if (!(await H.ask('Tắt thông báo việc trên máy này?'))) return;
  const id = localStorage.getItem(KHOA_TB + '-id');
  if (id) await removeDevice(id);
  localStorage.removeItem(KHOA_TB); localStorage.removeItem(KHOA_TB + '-id');
}
