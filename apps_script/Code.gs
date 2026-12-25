// =====================================================================================
//  Naia · Lịch làm việc — Apps Script gắn với file Google Sheets "Lịch làm việc Naia"
//  (Tiện ích mở rộng → Apps Script → dán toàn bộ file này). 09/12/2026.
//
//  Làm 2 việc:
//  1. Đăng nhập cho nhân viên không có email: app gửi { action: 'lichDs' } để lấy danh sách tên,
//     { action: 'lichDangNhap', id, pin } để kiểm tra PIN. Đúng PIN → trả "custom token" Firebase
//     (uid 'nv_<id>', claim staffId). Sai 5 lần → khoá 15 phút.
//  2. Chép dữ liệu từ app (Firestore) sang các tab của file này để xem, in, tính lương:
//     "Nhân sự", "Lịch YYYY-MM" (tháng trước, tháng này, tháng sau), "Nghỉ phép", "Đổi ca".
//     Chỉ 1 chiều: sửa trong app, KHÔNG sửa các tab này (lần chép sau sẽ ghi đè).
//
//  3. (21/12) Thông báo việc Hương giao (Firestore 'viec', kpi: true) tới điện thoại người được giao, kể cả khi app
//     đóng: mỗi 5 phút đọc 'viec' + 'may' (mã máy do app ghi) rồi gửi qua Firebase Cloud Messaging. Hương quá 24 giờ
//     chưa xác nhận việc tự ghi → tự xác nhận. Bật bằng menu "Naia Lịch" → "Bật thông báo việc".
//
//  Cần: Script Properties FCM_SA = nội dung khoá service account (.json) của dự án Firebase
//  naia-van-hanh (cùng khoá đã dán ở Apps Script của app Retreat). Người dùng tự dán, không gửi cho ai.
// =====================================================================================

const TZ = 'Asia/Ho_Chi_Minh';
const PIN_MAC_DINH = '0000';
const THU = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const TRANG_THAI = { cho: 'Chờ duyệt', duyet: 'Đã duyệt', tuchoi: 'Từ chối' };
const MAU = { tieuDe: '#2c6e8f', dauBang: '#e3eef4', cn: '#fde7e7', lam: '#e6f2f8', off: '#eeeeee', thay: '#fff1dc', nghi: '#e8f5e9', cho: '#fff8d6', tuchoi: '#fbe3e3' };

// ------------------------------ Web app ------------------------------
function doPost(e) {
  let b = {};
  try { b = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (x) { b = {}; }
  if (b.action === 'lichDs') return traJson_(danhSachTen_());
  if (b.action === 'lichDangNhap') return traJson_(dangNhap_(String(b.id || ''), String(b.pin || '')));
  return traJson_({ ok: false, thongBao: 'Lệnh không hợp lệ.' });
}
function doGet() { return traJson_({ ok: true, app: 'naia-lich' }); }
function traJson_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// ------------------------------ Menu trên Sheet ------------------------------
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Naia Lịch')
    .addItem('Chép dữ liệu từ app ngay', 'dongBo')
    .addItem('Bật tự chép mỗi giờ', 'batTuDong')
    .addItem('Tắt tự chép', 'tatTuDong')
    .addSeparator()
    .addItem('Bật thông báo việc (mỗi 5 phút)', 'batThongBaoViec')
    .addItem('Tắt thông báo việc', 'tatThongBaoViec')
    .addItem('Gửi thử thông báo tới mọi máy', 'thuThongBaoViec')
    .addToUi();
}
function batTuDong() {
  tatTuDong();
  ScriptApp.newTrigger('dongBo').timeBased().everyHours(1).create();
  dongBo();
  thongBao_('Đã bật: file này tự chép dữ liệu từ app mỗi giờ.');
}
function tatTuDong() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'dongBo') ScriptApp.deleteTrigger(t); });
}
function thongBao_(s) { try { SpreadsheetApp.getActive().toast(s, 'Naia Lịch', 6); } catch (e) { Logger.log(s); } }

// ------------------------------ Firestore (REST) ------------------------------
function sa_() {
  const s = PropertiesService.getScriptProperties().getProperty('FCM_SA');
  return s ? JSON.parse(s) : null;
}
function b64_(x) { return Utilities.base64EncodeWebSafe(x).replace(/=+$/, ''); }
function tokenFs_(sa) {
  const cache = CacheService.getScriptCache(), daCo = cache.get('fs_oauth');
  if (daCo) return daCo;
  const bay = Math.floor(Date.now() / 1000);
  const dau = b64_(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + b64_(JSON.stringify({
    iss: sa.client_email, scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token', iat: bay, exp: bay + 3600,
  }));
  const ky = b64_(Utilities.computeRsaSha256Signature(dau, sa.private_key));
  const r = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', { method: 'post', muteHttpExceptions: true,
    payload: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: dau + '.' + ky } });
  const j = JSON.parse(r.getContentText() || '{}');
  if (!j.access_token) throw new Error('Không lấy được quyền Firestore. ' + r.getContentText().slice(0, 200));
  cache.put('fs_oauth', j.access_token, 3000);
  return j.access_token;
}
function giaTri_(v) {
  if (!v || 'nullValue' in v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(giaTri_);
  if ('mapValue' in v) { const o = {}; const f = v.mapValue.fields || {}; Object.keys(f).forEach(function (k) { o[k] = giaTri_(f[k]); }); return o; }
  return null;
}
function taiLieu_(d) {
  const o = { id: String(d.name || '').split('/').pop() };
  Object.keys(d.fields || {}).forEach(function (k) { o[k] = giaTri_(d.fields[k]); });
  return o;
}
// Đọc 1 bộ sưu tập ('staff') → mảng, hoặc 1 tài liệu ('pins/abc') → object / null.
function docFs_(sa, duongDan) {
  const goc = 'https://firestore.googleapis.com/v1/projects/' + sa.project_id + '/databases/(default)/documents/' + duongDan;
  const laBo = duongDan.split('/').length % 2 === 1;
  const goi = function (url) {
    const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + tokenFs_(sa) } });
    if (r.getResponseCode() === 404) return null;
    if (r.getResponseCode() !== 200) throw new Error('Firestore báo lỗi ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 200));
    return JSON.parse(r.getContentText() || '{}');
  };
  if (!laBo) { const j = goi(goc); return j && j.fields !== undefined ? taiLieu_(j) : (j && j.name ? taiLieu_(j) : null); }
  let kq = [], trang = '';
  for (let i = 0; i < 50; i++) {
    const j = goi(goc + '?pageSize=300' + (trang ? '&pageToken=' + encodeURIComponent(trang) : ''));
    if (!j) break;
    kq = kq.concat((j.documents || []).map(taiLieu_));
    if (!j.nextPageToken) break;
    trang = j.nextPageToken;
  }
  return kq;
}

// ------------------------------ Đăng nhập tên + PIN ------------------------------
// Danh sách tên để nhân viên chọn (không có email, SĐT, PIN).
function danhSachTen_() {
  try {
    const sa = sa_(); if (!sa) return { ok: false, thongBao: 'Máy chủ chưa bật (thiếu FCM_SA).' };
    const c = CacheService.getScriptCache(), nho = c.get('ds_ten');
    if (nho) return JSON.parse(nho);
    const staff = (docFs_(sa, 'staff') || []).filter(function (p) { return p.active !== false; })
      .map(function (p) { return { id: p.id, name: p.name || '', teamId: p.teamId || '', position: p.position || '', order: p.order || 0, isManager: !!p.isManager, ctv: !!p.ctv }; });
    const teams = (docFs_(sa, 'teams') || []).map(function (t) { return { id: t.id, name: t.name || '', color: t.color || '', order: t.order || 0 }; });
    const kq = { ok: true, staff: staff, teams: teams };
    c.put('ds_ten', JSON.stringify(kq), 60);
    return kq;
  } catch (e) { return { ok: false, thongBao: 'Không đọc được danh sách: ' + e.message }; }
}
function bam_(id, pin) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'naia-lich:' + id + ':' + pin, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}
function dangNhap_(id, pin) {
  if (!/^[\w-]{1,60}$/.test(id) || !/^\d{4}$/.test(pin)) return { ok: false, thongBao: 'Mã PIN phải có 4 chữ số.' };
  const c = CacheService.getScriptCache(), kSai = 'sai_' + id;
  const sai = Number(c.get(kSai) || 0);
  if (sai >= 5) return { ok: false, khoa: true, thongBao: 'Sai quá 5 lần. Thử lại sau 15 phút hoặc nhờ Admin đặt lại mã.' };
  try {
    const sa = sa_(); if (!sa) return { ok: false, thongBao: 'Máy chủ chưa bật (thiếu FCM_SA).' };
    const p = docFs_(sa, 'staff/' + id);
    if (!p || p.active === false) return { ok: false, thongBao: 'Không tìm thấy tên này. Nhờ Admin kiểm tra.' };
    const pn = docFs_(sa, 'pins/' + id);
    const dung = pn && pn.hash ? bam_(id, pin) === pn.hash : pin === PIN_MAC_DINH;
    if (!dung) { c.put(kSai, String(sai + 1), 900); return { ok: false, thongBao: 'Sai mã PIN' + (sai + 1 >= 3 ? ' (còn ' + (5 - sai - 1) + ' lần thử)' : '') + '.' }; }
    c.remove(kSai);
    return { ok: true, token: customToken_(sa, id) };
  } catch (e) { return { ok: false, thongBao: 'Máy chủ lỗi: ' + e.message }; }
}
// Firebase custom token (JWT RS256 ký bằng khoá service account), dùng 1 giờ để đăng nhập; sau đó Firebase tự gia hạn.
function customToken_(sa, id) {
  const bay = Math.floor(Date.now() / 1000);
  const dau = b64_(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + b64_(Utilities.newBlob(JSON.stringify({
    iss: sa.client_email, sub: sa.client_email,
    aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit',
    iat: bay, exp: bay + 3600, uid: 'nv_' + id, claims: { staffId: id },
  })).getBytes());
  return dau + '.' + b64_(Utilities.computeRsaSha256Signature(dau, sa.private_key));
}

// ------------------------------ Chép dữ liệu sang Sheet ------------------------------
function dongBo() {
  const sa = sa_();
  if (!sa) { thongBao_('Chưa có FCM_SA trong Script Properties.'); return; }
  const ss = SpreadsheetApp.getActive();
  const teams = (docFs_(sa, 'teams') || []).sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
  const staffAll = (docFs_(sa, 'staff') || []).sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
  const leaves = docFs_(sa, 'leaves') || [];
  const swaps = docFs_(sa, 'swaps') || [];
  const tenTeam = {}; teams.forEach(function (t) { tenTeam[t.id] = t.name || t.id; });
  const tenNv = {}; staffAll.forEach(function (p) { tenNv[p.id] = p.name || p.id; });
  const luc = Utilities.formatDate(new Date(), TZ, 'HH:mm dd/MM/yyyy');

  ghiNhanSu_(ss, teams, staffAll, tenTeam, luc);
  const nay = new Date(), thang = [-1, 0, 1].map(function (d) {
    const x = new Date(nay.getFullYear(), nay.getMonth() + d, 1);
    return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2);
  });
  thang.forEach(function (ym) {
    const s = docFs_(sa, 'sched/' + ym);
    if (s || ym === thang[1]) ghiThang_(ss, ym, (s && s.cells) || {}, teams, staffAll, leaves, tenTeam, luc);
  });
  ghiNghi_(ss, leaves, staffAll, tenNv, tenTeam, luc);
  ghiDoiCa_(ss, swaps, staffAll, tenNv, luc);
  thongBao_('Đã chép xong (' + luc + ').');
}

function tab_(ss, ten, viTri) {
  let t = ss.getSheetByName(ten);
  if (!t) t = ss.insertSheet(ten, viTri === undefined ? ss.getNumSheets() : viTri);
  t.clear(); t.clearConditionalFormatRules();
  return t;
}
function tieuDe_(t, chu, soCot, luc) {
  t.getRange(1, 1).setValue(chu).setFontSize(14).setFontWeight('bold').setFontColor(MAU.tieuDe);
  t.getRange(2, 1).setValue('Chép từ app lúc ' + luc + ' · Không sửa ở đây: sửa trong app, lần chép sau sẽ ghi đè.').setFontColor('#888888').setFontStyle('italic');
}
function dauBang_(t, hang, tieuDe) {
  t.getRange(hang, 1, 1, tieuDe.length).setValues([tieuDe]).setFontWeight('bold').setBackground(MAU.dauBang);
  t.setFrozenRows(hang);
}
function ngay_(s) { // 'YYYY-MM-DD' → 'dd/MM/yyyy'
  if (!s) return '';
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[3] + '/' + m[2] + '/' + m[1] : String(s);
}
function luc_(s) { // ISO → 'dd/MM/yyyy HH:mm' giờ VN
  if (!s) return '';
  const d = new Date(s); return isNaN(d) ? String(s) : Utilities.formatDate(d, TZ, 'dd/MM/yyyy HH:mm');
}
function soNgay_(tu, den) {
  if (!tu) return '';
  const a = new Date(tu + 'T00:00:00Z'), b = new Date((den || tu) + 'T00:00:00Z');
  return Math.round((b - a) / 86400000) + 1;
}

function ghiNhanSu_(ss, teams, staffAll, tenTeam, luc) {
  const t = tab_(ss, 'Nhân sự', 0);
  tieuDe_(t, 'Nhân sự Naia', 8, luc);
  const tieuDe = ['Team', 'Tên', 'Chức vụ', 'Loại', 'Phép năm (ngày)', 'Số điện thoại', 'Email', 'Đang làm'];
  dauBang_(t, 3, tieuDe);
  const thuTu = {}; teams.forEach(function (x, i) { thuTu[x.id] = i; });
  const hang = staffAll.slice().sort(function (a, b) {
    return (a.active === false) - (b.active === false) || (thuTu[a.teamId] || 99) - (thuTu[b.teamId] || 99) || (a.order || 0) - (b.order || 0);
  }).map(function (p) {
    return [tenTeam[p.teamId] || p.teamId || '', p.name || '', p.position || '', p.isManager ? 'Admin' : p.ctv ? 'Cộng tác viên' : '',
      p.annual === null || p.annual === undefined ? '' : p.annual, p.phone ? "'" + p.phone : '', p.email || '', p.active === false ? 'Đã nghỉ' : 'Có'];
  });
  if (hang.length) t.getRange(4, 1, hang.length, tieuDe.length).setValues(hang);
  t.autoResizeColumns(1, tieuDe.length);
}

// Ô lịch: "HH:MM-HH:MM", ca gãy "…+…", "OFF", làm thay team khác "…@teamId".
function ghiThang_(ss, ym, cells, teams, staffAll, leaves, tenTeam, luc) {
  const nam = Number(ym.slice(0, 4)), th = Number(ym.slice(5, 7));
  const soNgay = new Date(nam, th, 0).getDate();
  const t = tab_(ss, 'Lịch ' + ym);
  tieuDe_(t, 'Lịch làm việc tháng ' + th + '/' + nam, soNgay + 3, luc);
  const ngayCot = [], thuCot = [];
  for (let d = 1; d <= soNgay; d++) { ngayCot.push(d); thuCot.push(THU[new Date(nam, th - 1, d).getDay()]); }
  t.getRange(3, 1, 2, soNgay + 3).setValues([['Team', 'Tên', 'Ngày làm'].concat(ngayCot), ['', '', ''].concat(thuCot)])
    .setFontWeight('bold').setBackground(MAU.dauBang).setHorizontalAlignment('center');
  t.setFrozenRows(4); t.setFrozenColumns(2);
  // Nghỉ phép đã duyệt: ô trống ngày đó ghi "Nghỉ phép".
  const nghi = {};
  leaves.forEach(function (l) {
    if (l.status !== 'duyet' || !l.from) return;
    for (let d = 1; d <= soNgay; d++) {
      const ds = ym + '-' + ('0' + d).slice(-2);
      if (ds >= l.from && ds <= (l.to || l.from)) nghi[l.staffId + '|' + d] = l.type || 'Nghỉ phép';
    }
  });
  // Cộng tác viên không có lịch làm: chỉ hiện nếu tháng đó có ca (trước đây là nhân viên).
  const coTrongThang = function (p) { return (p.active !== false && !p.ctv) || cells[p.id]; };
  const hang = [], nen = [];
  teams.forEach(function (tm) {
    staffAll.filter(function (p) { return p.teamId === tm.id && coTrongThang(p); }).forEach(function (p) {
      const r = [tenTeam[tm.id] || tm.id, p.name || ''], bg = ['#ffffff', '#ffffff'];
      let lam = 0;
      const o = cells[p.id] || {};
      for (let d = 1; d <= soNgay; d++) {
        const ma = String(o[d] || o[String(d)] || '');
        let chu = '', mau = '#ffffff';
        if (ma === 'OFF') { chu = 'OFF'; mau = MAU.off; }
        else if (ma) {
          const k = ma.split('@'); chu = k[0].replace(/\+/g, ' + '); lam++; mau = MAU.lam;
          if (k[1] && k[1] !== p.teamId) { chu += ' (làm ' + (tenTeam[k[1]] || k[1]) + ')'; mau = MAU.thay; }
        } else if (nghi[p.id + '|' + d]) { chu = nghi[p.id + '|' + d]; mau = MAU.nghi; }
        r.push(chu); bg.push(mau);
      }
      r.splice(2, 0, lam); bg.splice(2, 0, '#ffffff');
      hang.push(r); nen.push(bg);
    });
  });
  // Nhân viên chưa thuộc team nào (hoặc team đã xoá).
  staffAll.filter(function (p) { return !tenTeam[p.teamId] && coTrongThang(p) && cells[p.id]; }).forEach(function (p) {
    const r = ['', p.name || '', '']; const bg = ['#ffffff', '#ffffff', '#ffffff'];
    for (let d = 1; d <= soNgay; d++) { const ma = String((cells[p.id] || {})[d] || ''); r.push(ma); bg.push(ma === 'OFF' ? MAU.off : ma ? MAU.lam : '#ffffff'); }
    hang.push(r); nen.push(bg);
  });
  if (hang.length) {
    const v = t.getRange(5, 1, hang.length, soNgay + 3);
    v.setValues(hang).setBackgrounds(nen).setVerticalAlignment('middle');
    t.getRange(5, 3, hang.length, soNgay + 1).setHorizontalAlignment('center').setWrap(true);
  }
  for (let d = 1; d <= soNgay; d++) if (thuCot[d - 1] === 'CN') t.getRange(3, d + 3, 2, 1).setBackground(MAU.cn);
  t.setColumnWidth(1, 110); t.setColumnWidth(2, 150); t.setColumnWidth(3, 70);
  t.setColumnWidths(4, soNgay, 92);
  t.getRange(hang.length + 6, 1).setValue('Màu: xanh = đi làm · xám = OFF · cam = làm thay team khác · xanh lá = nghỉ phép đã duyệt').setFontColor('#888888');
}

function ghiNghi_(ss, leaves, staffAll, tenNv, tenTeam, luc) {
  const t = tab_(ss, 'Nghỉ phép');
  tieuDe_(t, 'Đơn nghỉ phép', 11, luc);
  const tieuDe = ['Gửi lúc', 'Tên', 'Team', 'Từ ngày', 'Đến ngày', 'Số ngày', 'Loại', 'Lý do', 'Trạng thái', 'Ghi chú khi duyệt / từ chối', 'Xử lý lúc'];
  dauBang_(t, 3, tieuDe);
  const team = {}; staffAll.forEach(function (p) { team[p.id] = tenTeam[p.teamId] || ''; });
  const ds = leaves.slice().sort(function (a, b) { return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); });
  const hang = ds.map(function (l) {
    return [luc_(l.createdAt), tenNv[l.staffId] || l.staffId || '', team[l.staffId] || '', ngay_(l.from), ngay_(l.to || l.from),
      soNgay_(l.from, l.to), l.type || '', l.reason || '', TRANG_THAI[l.status] || l.status || '', l.note || '', luc_(l.decidedAt)];
  });
  if (hang.length) {
    t.getRange(4, 1, hang.length, tieuDe.length).setValues(hang);
    t.getRange(4, 9, hang.length, 1).setBackgrounds(ds.map(function (l) { return [l.status === 'cho' ? MAU.cho : l.status === 'tuchoi' ? MAU.tuchoi : MAU.nghi]; }));
  }
  t.autoResizeColumns(1, tieuDe.length);
}

function ghiDoiCa_(ss, swaps, staffAll, tenNv, luc) {
  const t = tab_(ss, 'Đổi ca');
  tieuDe_(t, 'Yêu cầu đổi ca', 10, luc);
  const tieuDe = ['Gửi lúc', 'Người A', 'Ngày của A', 'Người B', 'Ngày của B', 'Khác team', 'Lý do', 'Trạng thái', 'Ghi chú khi duyệt / từ chối', 'Xử lý lúc'];
  dauBang_(t, 3, tieuDe);
  const team = {}; staffAll.forEach(function (p) { team[p.id] = p.teamId; });
  const ds = swaps.slice().sort(function (a, b) { return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); });
  const hang = ds.map(function (w) {
    return [luc_(w.createdAt), tenNv[w.a] || w.a || '', ngay_(w.da), tenNv[w.b] || w.b || '', ngay_(w.db || w.da),
      team[w.a] && team[w.b] && team[w.a] !== team[w.b] ? 'Khác team' : '', w.reason || '', TRANG_THAI[w.status] || w.status || '', w.note || '', luc_(w.decidedAt)];
  });
  if (hang.length) {
    t.getRange(4, 1, hang.length, tieuDe.length).setValues(hang);
    t.getRange(4, 8, hang.length, 1).setBackgrounds(ds.map(function (w) { return [w.status === 'cho' ? MAU.cho : w.status === 'tuchoi' ? MAU.tuchoi : MAU.nghi]; }));
  }
  t.autoResizeColumns(1, tieuDe.length);
}

// ------------------------------ Chạy thử ------------------------------
// Bấm ▶ Run với hàm này: xem có đọc được danh sách nhân viên của app không (Nhật ký thực thi).
function thuKetNoi() { Logger.log(JSON.stringify(danhSachTen_()).slice(0, 1000)); }

// ------------------------------ Việc Hương giao: thông báo + tự xác nhận (21/12) ------------------------------
const PHUT_TB_VIEC = 5;
const GIO_TU_XN = 24;            // Hương chưa xác nhận sau 24 giờ → coi như đồng ý
const URL_APP_VIEC = 'https://thangminhnghiem.github.io/naia-lich-lam-viec/#viec';

function batThongBaoViec() {
  tatThongBaoViec();
  ScriptApp.newTrigger('guiTinViec').timeBased().everyMinutes(PHUT_TB_VIEC).create();
  PropertiesService.getScriptProperties().deleteProperty('TB_VIEC_LICH');   // lần chạy đầu chỉ ghi nhớ, không gửi tin cũ
  guiTinViec();
  thongBao_('Đã bật: mỗi ' + PHUT_TB_VIEC + ' phút gửi thông báo việc Hương giao.');
}
function tatThongBaoViec() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'guiTinViec') ScriptApp.deleteTrigger(t); });
}
function thuThongBaoViec() {
  const sa = sa_(); if (!sa) { thongBao_('Chưa có FCM_SA trong Script Properties.'); return; }
  const may = docFs_(sa, 'may') || [];
  let ok = 0;
  may.forEach(function (m) { if (guiFcm_(sa, m.token, 'Lịch & Thông báo', 'Thông báo thử: máy này nhận được tin việc.', URL_APP_VIEC) === 'ok') ok++; });
  thongBao_('Đã gửi thử tới ' + ok + '/' + may.length + ' máy.');
}

// Quyền Google (JWT RS256 ký bằng khoá service account) theo phạm vi, nhớ 50 phút.
function tokenPhamVi_(sa, scope, khoa) {
  const cache = CacheService.getScriptCache(), daCo = cache.get(khoa);
  if (daCo) return daCo;
  const bay = Math.floor(Date.now() / 1000);
  const dau = b64_(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + b64_(JSON.stringify({
    iss: sa.client_email, scope: scope, aud: 'https://oauth2.googleapis.com/token', iat: bay, exp: bay + 3600,
  }));
  const ky = b64_(Utilities.computeRsaSha256Signature(dau, sa.private_key));
  const r = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', { method: 'post', muteHttpExceptions: true,
    payload: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: dau + '.' + ky } });
  const j = JSON.parse(r.getContentText() || '{}');
  if (!j.access_token) throw new Error('Không lấy được quyền Google. ' + r.getContentText().slice(0, 200));
  cache.put(khoa, j.access_token, 3000);
  return j.access_token;
}
// Gửi 1 thông báo. Trả 'ok' | 'hong' (máy đã gỡ app / tắt thông báo) | 'loi'.
function guiFcm_(sa, token, tieuDe, noiDung, url) {
  const r = UrlFetchApp.fetch('https://fcm.googleapis.com/v1/projects/' + sa.project_id + '/messages:send', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + tokenPhamVi_(sa, 'https://www.googleapis.com/auth/firebase.messaging', 'fcm_oauth') },
    payload: JSON.stringify({ message: { token: token,
      data: { title: tieuDe, body: String(noiDung).slice(0, 900), url: url || URL_APP_VIEC, tag: 'naia-viec' },
      webpush: { headers: { Urgency: 'high', TTL: '43200' } } } }),
  });
  const c = r.getResponseCode();
  if (c === 200) return 'ok';
  const s = r.getContentText();
  if (c === 404 || /UNREGISTERED|NOT_FOUND/.test(s)) return 'hong';
  console.log('Firebase báo lỗi ' + c + ': ' + s.slice(0, 300));
  return 'loi';
}
// Giá trị JS → giá trị Firestore REST
function vaoFs_(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(vaoFs_) } };
  if (typeof v === 'object') { const f = {}; Object.keys(v).forEach(function (k) { f[k] = vaoFs_(v[k]); }); return { mapValue: { fields: f } }; }
  return { stringValue: String(v) };
}
function urlFs_(sa, duongDan) { return 'https://firestore.googleapis.com/v1/projects/' + sa.project_id + '/databases/(default)/documents/' + duongDan; }
// Ghi một số trường của 1 tài liệu (giữ nguyên các trường khác).
function suaFs_(sa, duongDan, o) {
  const k = Object.keys(o), f = {};
  k.forEach(function (x) { f[x] = vaoFs_(o[x]); });
  const r = UrlFetchApp.fetch(urlFs_(sa, duongDan) + '?' + k.map(function (x) { return 'updateMask.fieldPaths=' + encodeURIComponent(x); }).join('&'), {
    method: 'patch', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + tokenFs_(sa) }, payload: JSON.stringify({ fields: f }),
  });
  if (r.getResponseCode() !== 200) throw new Error('Firestore báo lỗi ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 200));
}
function xoaFs_(sa, duongDan) {
  UrlFetchApp.fetch(urlFs_(sa, duongDan), { method: 'delete', muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + tokenFs_(sa) } });
}
// 'YYYY-MM-DDTHH:MM' (giờ VN) → '22/12 17:00'
function nhanHanViec_(h) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})/.exec(String(h || ''));
  return m ? Number(m[3]) + '/' + Number(m[2]) + ' ' + m[4] : '';
}
function ganViec_(s) { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > 90 ? s.slice(0, 87) + '…' : s; }
// 'YYYY-MM-DDTHH:MM' giờ VN cách bây giờ k giờ
function mocGio_(k) { return Utilities.formatDate(new Date(Date.now() + k * 3600e3), TZ, "yyyy-MM-dd'T'HH:mm"); }

// Trigger mỗi 5 phút. Nhớ trạng thái từng việc trong Script Properties TB_VIEC_LICH:
// {id: [tt, mốc xin dời, hạn đã nhắc trước 1 ngày, hạn đã báo quá hạn, số lời trao đổi]}
function guiTinViec() {
  const sa = sa_(); if (!sa) return;
  const khoa = LockService.getScriptLock();
  if (!khoa.tryLock(5000)) return;
  try {
    const p = PropertiesService.getScriptProperties();
    let cu = null;
    try { cu = JSON.parse(p.getProperty('TB_VIEC_LICH') || 'null'); } catch (e) { cu = null; }
    const ds = (docFs_(sa, 'viec') || []).filter(function (x) { return x.kpi === true && x.loai === 'giao' && x.to; });
    const bay = mocGio_(0), mai = mocGio_(24), homQua = new Date(Date.now() - 864e5).toISOString(), tuan = new Date(Date.now() - 7 * 864e5).toISOString();
    const tin = {}, moi = {};
    const them = function (nv, chu) { (tin[nv] = tin[nv] || []).push(chu); };
    ds.forEach(function (x) {
      const ten = ganViec_(x.text), bl = Array.isArray(x.bl) ? x.bl : [];
      // Tự xác nhận khi Hương quá 24 giờ chưa bấm
      if (x.tt === 'choxn' && x.createdAt && Date.now() - new Date(x.createdAt).getTime() > GIO_TU_XN * 3600e3) {
        const luc = new Date().toISOString();
        const ls = (Array.isArray(x.lichSu) ? x.lichSu : []).concat([{ at: luc, text: 'Hương chưa xác nhận sau ' + GIO_TU_XN + ' giờ, app tự xác nhận hạn ' + nhanHanViec_(x.han) }]).slice(-40);
        try {
          suaFs_(sa, 'viec/' + x.id, { tt: 'nhan', tuXn: true, xnLuc: luc, hanGoc: x.han || '', lichSu: ls });
          x.tt = 'nhan'; x.tuXn = true;
          them(x.to, '✓ Tự xác nhận (Hương chưa bấm sau 24 giờ): ' + ten + ' · hạn ' + nhanHanViec_(x.han));
        } catch (e) { console.log('Tự xác nhận lỗi: ' + e.message); }
      }
      const truoc = cu && cu[x.id];
      const ghiNho = !cu || (!truoc && String(x.createdAt || '') < homQua);
      const s = truoc || ['', '', '', '', 0];
      const xd = x.xinDoi && x.xinDoi.at ? x.xinDoi.at : '';
      const dangLam = x.tt === 'nhan' || x.tt === 'choxn';
      const n = [x.tt, xd, s[2], s[3], bl.length];
      if (ghiNho) {
        if (dangLam && x.han && x.han <= mai) n[2] = x.han;
        if (dangLam && x.han && x.han < bay) n[3] = x.han;
      } else {
        if (!truoc && (x.tao === 'owner' || x.tao === 'admin')) them(x.to, '📌 ' + (x.tao === 'admin' ? 'Admin' : 'Hương') + ' giao việc: ' + ten + (x.han ? ' · hạn ' + nhanHanViec_(x.han) : ''));
        if (truoc && s[0] === 'choxn' && x.tt === 'nhan' && !x.tuXn) them(x.to, '✓ ' + (x.boi || 'Hương') + ' đã xác nhận: ' + ten + ' · hạn ' + nhanHanViec_(x.han));
        if (truoc && s[0] === 'choduyet' && x.tt === 'xong') them(x.to, '🎉 ' + (x.boi || 'Hương') + ' bấm Đạt: ' + ten + (x.dungHan ? ' (đúng hạn)' : ''));
        if (truoc && s[0] === 'choduyet' && x.tt === 'nhan') {
          const ly = bl.filter(function (c) { return c && (c.ai === 'owner' || c.ai === 'admin'); }).pop();
          them(x.to, '↩ ' + (x.boi || 'Hương') + ' trả lại: ' + ten + (ly ? ' · ' + ganViec_(ly.text) : ''));
        }
        if (s[1] && !xd) them(x.to, (x.han !== (truoc && truoc[5]) && x.soDoi ? '📅 ' + (x.boi || 'Hương') + ' đồng ý dời hạn: ' : '📅 ' + (x.boi || 'Hương') + ' trả lời xin dời hạn: ') + ten + ' · hạn ' + nhanHanViec_(x.han));
        if (dangLam && x.han && x.han > bay && x.han <= mai && s[2] !== x.han) { them(x.to, '⏰ Còn dưới 1 ngày: ' + ten + ' · hạn ' + nhanHanViec_(x.han)); n[2] = x.han; }
        if (dangLam && x.han && x.han < bay && s[3] !== x.han) { them(x.to, '❗ Quá hạn: ' + ten + ' · hạn ' + nhanHanViec_(x.han)); n[3] = x.han; }
        bl.slice(s[4] || 0).forEach(function (c) { if (c && (c.ai === 'owner' || c.ai === 'admin')) them(x.to, '💬 ' + (c.ai === 'admin' ? 'Admin' : 'Hương') + ': ' + ganViec_(c.text) + ' (việc: ' + ten.slice(0, 50) + ')'); });
      }
      n[5] = x.han || '';
      if (x.tt === 'xong' && String(x.xongLuc || '') < tuan) return;   // xong hơn 7 ngày: thôi nhớ
      moi[x.id] = n;
    });
    p.setProperty('TB_VIEC_LICH', JSON.stringify(moi));
    const nvs = Object.keys(tin);
    if (!nvs.length) return;
    const may = docFs_(sa, 'may') || [];
    nvs.forEach(function (nv) {
      const ds2 = tin[nv];
      const tieuDe = ds2.length > 1 ? 'Việc · ' + ds2.length + ' tin mới' : 'Việc Hương giao';
      const noiDung = ds2.slice(0, 4).join('\n') + (ds2.length > 4 ? '\n… xem thêm trong app' : '');
      may.filter(function (m) { return m.staffId === nv && m.token; }).forEach(function (m) {
        if (guiFcm_(sa, m.token, tieuDe, noiDung, URL_APP_VIEC) === 'hong') xoaFs_(sa, 'may/' + m.id);
      });
    });
  } finally {
    khoa.releaseLock();
  }
}
