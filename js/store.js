// Lớp lưu trữ dữ liệu.
// - Chế độ "firebase": dữ liệu chung trên Firestore, đăng nhập bằng Google.
// - Chế độ "demo": dữ liệu lưu trên trình duyệt này (khi chưa dán cấu hình Firebase).
import { firebaseConfig, pinApi } from './config.js';

const FB = 'https://www.gstatic.com/firebasejs/10.12.2/'; // cùng bản với app Naia Retreat
const DEMO_KEY = 'naia-lich-demo-v1';
const VIEC_KEY = 'naia-viec-demo-v1'; // việc Hương giao: dùng chung với app Naia Retreat (cùng origin github.io)

export const DEFAULT_TEAMS = [
  { id: 'sale', name: 'Sale online', order: 1, minStaff: 1, color: '#2e7bbf' },
  { id: 'mkt', name: 'Marketing', order: 2, minStaff: 1, color: '#8e5bb5' },
  { id: 'spa', name: 'Spa', order: 3, minStaff: 2, color: '#c2577a' },
  { id: 'bep', name: 'Bếp', order: 4, minStaff: 2, color: '#d9822b' },
  { id: 'letan', name: 'Lễ Tân', order: 5, minStaff: 2, color: '#0f7c80' },
  { id: 'hk', name: 'Housekeeping', order: 6, minStaff: 2, color: '#5c8a3a' }
];
export const DEFAULT_CFG = { annual: 12, presets: ['06:00-14:00', '08:00-16:00', '09:00-17:00', '14:00-22:00', '08:00-12:00+17:00-21:00'] };

const DEMO_STAFF = [
  { id: 'd1', name: 'Lan', teamId: 'letan', position: 'Lễ tân', order: 1, active: true, isManager: true, email: '' },
  { id: 'd2', name: 'Minh', teamId: 'letan', position: 'Lễ tân', order: 2, active: true, email: '' },
  { id: 'd3', name: 'Hoa', teamId: 'hk', position: 'Buồng phòng', order: 3, active: true, email: '' },
  { id: 'd4', name: 'Tuấn', teamId: 'bep', position: 'Đầu bếp', order: 4, active: true, email: '' },
  { id: 'd5', name: 'Vy', teamId: 'spa', position: 'Kỹ thuật viên', order: 5, active: true, email: '' },
  { id: 'd6', name: 'Nam', teamId: 'sale', position: 'Sale', order: 6, active: true, email: '' },
  { id: 'd7', name: 'Linh', teamId: 'mkt', position: 'Viết bài', order: 7, active: true, ctv: true, email: '' }
];

const clone = o => JSON.parse(JSON.stringify(o));
export const lower = s => String(s || '').trim().toLowerCase();

export const store = {
  mode: firebaseConfig && !(typeof location !== 'undefined' && /[?&]demo\b/.test(location.search)) ? 'firebase' : 'demo', // ?demo = dùng thử
  auth: { state: 'loading', email: '', name: '' }, // loading | signedout | setup | noaccess | ok | error
  error: '',
  isMgr: false,
  isCtv: false, // cộng tác viên (staff.ctv): chỉ có màn Việc, không đọc lịch / nhân sự / bảng tin
  meId: null,
  ready: false,
  data: { teams: [], staff: [], leaves: [], swaps: [], comments: [], notes: [], posts: [], logs: [], notifs: [], viec: [], cfg: { ...DEFAULT_CFG }, access: null, sched: {}, pins: {} },
  names: null, // danh sách tên để chọn khi đăng nhập (chế độ Firebase)
  demoAs: null
};

let onChange = () => {};
let fb = null; // các hàm Firebase sau khi tải
let unsubs = [];
let unsubMonth = null;
let monthWatched = null;
let writeQ = Promise.resolve();

function changed() { computeMe(); onChange(); }

function computeMe() {
  timToi();
  const me = store.data.staff.find(s => s.id === store.meId);
  store.isCtv = !!(me && me.ctv) && !store.isMgr;
}
function timToi() {
  const d = store.data;
  if (store.mode === 'demo') {
    // Dùng thử: tài khoản do người dùng chọn ở màn "Chọn tài khoản" (nhớ trên máy này)
    const me = store.demoAs === 'mgr' ? d.staff.find(s => s.isManager && s.active !== false) : d.staff.find(s => s.id === store.demoAs && s.active !== false);
    store.meId = me ? me.id : null; store.isMgr = !!(me && me.isManager);
    if (store.auth.state === 'ok' && !me) store.auth.state = 'pick';
    return;
  }
  if (store.auth.staffId) { // nhân viên đăng nhập bằng tên + PIN
    const me = d.staff.find(s => s.id === store.auth.staffId && s.active !== false);
    store.meId = me ? me.id : null; store.isMgr = false; return;
  }
  const em = lower(store.auth.email);
  const me = d.staff.find(s => lower(s.email) === em);
  store.meId = me ? me.id : null;
  store.isMgr = !!(d.access && (d.access.managers || []).map(lower).includes(em));
}

/* ------------------------- khởi động ------------------------- */
export async function init(cb) {
  onChange = cb;
  if (store.mode === 'demo') { loadDemo(); try { if (!localStorage.getItem(DEMO_KEY)) saveDemo(); } catch (e) {} /* lưu ngay để app Naia Retreat (tab Nhân sự của Hương) đọc được */ store.auth.state = store.demoAs ? 'ok' : 'pick'; store.ready = true; changed(); return; }
  try {
    const [appM, authM, fsM] = await Promise.all([
      import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')
    ]);
    const app = appM.initializeApp(firebaseConfig);
    fb = { ...authM, ...fsM, auth: authM.getAuth(app), db: fsM.getFirestore(app) };
  } catch (e) {
    store.auth.state = 'error'; store.error = 'Không tải được Firebase. Kiểm tra mạng hoặc cấu hình trong js/config.js.'; changed(); return;
  }
  fb.onAuthStateChanged(fb.auth, async u => {
    stopAll();
    if (!u) { store.auth = { state: 'signedout', email: '', name: '' }; changed(); return; }
    if (!u.email) { // tên + PIN (custom token từ máy chủ, claim staffId)
      let sid = '';
      try { sid = String((await u.getIdTokenResult()).claims.staffId || ''); } catch (e) {}
      if (!sid) { fb.signOut(fb.auth); return; }
      store.auth = { state: 'loading', email: '', name: '', staffId: sid };
      changed(); vaoBangPin(sid); return;
    }
    store.auth = { state: 'loading', email: u.email || '', name: u.displayName || '' };
    changed();
    let acc;
    try { acc = await fb.getDoc(fb.doc(fb.db, 'config', 'access')); }
    catch (e) {
      if (e.code === 'permission-denied') { store.auth.state = 'noaccess'; changed(); return; }
      store.auth.state = 'error'; store.error = 'Không đọc được dữ liệu: ' + (e.code || e.message); changed(); return;
    }
    if (!acc.exists()) { store.auth.state = 'setup'; changed(); return; }
    const a = acc.data();
    const em = lower(u.email);
    if (![...(a.emails || []), ...(a.managers || [])].map(lower).includes(em)) { store.auth.state = 'noaccess'; changed(); return; }
    store.data.access = a;
    store.auth.state = 'ok';
    subscribeAll();
    changed();
  });
}

// Đăng nhập bằng PIN: đọc hồ sơ của chính mình trước để biết là nhân viên (tải dữ liệu chung) hay
// cộng tác viên (quy tắc Firestore chỉ cho đọc hồ sơ và việc của mình).
function vaoBangPin(sid) {
  let loai = null;
  unsubs.push(fb.onSnapshot(fb.doc(fb.db, 'staff', sid), s => {
    if (!s.exists()) { fb.signOut(fb.auth); return; }
    const p = { id: s.id, ...s.data() }, ctv = !!p.ctv;
    if (loai !== null && loai !== ctv) { location.reload(); return; } // Admin vừa đổi loại tài khoản
    if (loai === null || ctv) store.data.staff = [p];
    if (loai === null) { loai = ctv; store.auth.state = 'ok'; if (ctv) subscribeViec(); else subscribeAll(); }
    changed();
  }, e => {
    if (e.code === 'permission-denied') { fb.signOut(fb.auth); return; } // đã bị ẩn hoặc xoá khỏi Nhân sự
    store.auth.state = 'error'; store.error = 'Không đọc được dữ liệu: ' + (e.code || e.message); changed();
  }));
}

// Việc Hương giao (KPI): mỗi người chỉ tải việc của chính mình (quy tắc Firestore cũng chỉ cho đọc như vậy).
function subscribeViec() {
  const { db, collection, onSnapshot, query, where } = fb;
  const vq = store.auth.staffId ? where('to', '==', store.auth.staffId) : where('toEmail', '==', lower(store.auth.email));
  unsubs.push(onSnapshot(query(collection(db, 'viec'), vq), s => { store.data.viec = s.docs.map(d => ({ id: d.id, ...d.data() })); markReady('viec'); changed(); }, e => {
    console.warn(e); if (store.isCtv) { store.error = 'Mất kết nối dữ liệu (' + (e.code || '') + ')'; changed(); }
  }));
}

function subscribeAll() {
  const { db, collection, doc, onSnapshot, query, orderBy, limit } = fb;
  const err = e => { console.warn(e); store.error = 'Mất kết nối dữ liệu (' + (e.code || '') + ')'; changed(); };
  const col = name => onSnapshot(collection(db, name), s => { store.data[name] = s.docs.map(d => ({ id: d.id, ...d.data() })); markReady(name); changed(); }, err);
  unsubs.push(col('teams'), col('staff'), col('leaves'), col('swaps'), col('comments'), col('notes'), col('posts'));
  unsubs.push(onSnapshot(query(collection(db, 'notifs'), orderBy('createdAt', 'desc'), limit(150)), s => {
    store.data.notifs = s.docs.map(d => ({ id: d.id, ...d.data() })); markReady('notifs'); changed();
  }, err));
  unsubs.push(onSnapshot(doc(db, 'config', 'main'), s => { store.data.cfg = { ...DEFAULT_CFG, ...(s.exists() ? s.data() : {}) }; changed(); }, err));
  if (!store.auth.staffId) unsubs.push(onSnapshot(doc(db, 'config', 'access'), s => { if (s.exists()) { store.data.access = s.data(); changed(); } }, err));
  computeMe();
  // Mã PIN (đã băm) của nhân viên: chỉ Admin đọc, để biết ai đã đổi PIN
  if (store.isMgr) unsubs.push(onSnapshot(collection(db, 'pins'), s => { store.data.pins = {}; s.docs.forEach(d => { store.data.pins[d.id] = 1; }); changed(); }, e => console.warn(e)));
  // Lịch sử sửa lịch: chỉ Admin đọc được (quy tắc Firestore chặn nhân viên), lấy 200 bản gần nhất.
  if (store.isMgr) unsubs.push(onSnapshot(query(collection(db, 'logs'), orderBy('at', 'desc'), limit(200)), s => { store.data.logs = s.docs.map(d => ({ id: d.id, ...d.data() })); changed(); }, e => console.warn(e)));
  subscribeViec();
  if (monthWatched) { const m = monthWatched; monthWatched = null; watchMonth(m); }
}
const loaded = new Set();
function markReady(n) { loaded.add(n); if ((store.isCtv ? ['viec'] : ['teams', 'staff', 'leaves']).every(x => loaded.has(x))) store.ready = true; }

function stopAll() { unsubs.forEach(f => f()); unsubs = []; if (unsubMonth) unsubMonth(); unsubMonth = null; loaded.clear(); store.ready = false; }

export function watchMonth(ym) {
  if (store.mode === 'demo') return;
  if (monthWatched === ym && unsubMonth) return;
  monthWatched = ym;
  if (!fb || store.auth.state !== 'ok' || store.isCtv) return;
  if (unsubMonth) unsubMonth();
  unsubMonth = fb.onSnapshot(fb.doc(fb.db, 'sched', ym), s => {
    store.data.sched[ym] = s.exists() ? clone(s.data().cells || {}) : {}; changed();
  }, e => console.warn(e));
}

/* ------------------------- đăng nhập ------------------------- */
// Nhân viên: chọn tên + PIN. Danh sách tên và việc kiểm tra PIN do máy chủ (Apps Script) làm.
async function goiMayChu(body) {
  if (!pinApi) return { ok: false, thongBao: 'Admin chưa cài máy chủ đăng nhập. Admin hãy đăng nhập bằng Google.' };
  const r = await fetch(pinApi, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
  return r.json();
}
export async function loadNames() {
  store.names = { state: 'loading' }; changed();
  try { const k = await goiMayChu({ action: 'lichDs' }); store.names = k.ok ? { state: 'ok', staff: k.staff || [], teams: k.teams || [] } : { state: 'error', msg: k.thongBao || 'Lỗi' }; }
  catch (e) { store.names = { state: 'error', msg: 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.' }; }
  changed();
}
// Trả '' nếu đăng nhập được, không thì câu báo lỗi.
export async function pinLogin(id, pin) {
  let k;
  try { k = await goiMayChu({ action: 'lichDangNhap', id, pin }); } catch (e) { return 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.'; }
  if (!k.ok) return k.thongBao || 'Sai mã PIN.';
  try { await fb.signInWithCustomToken(fb.auth, k.token); return ''; } catch (e) { return 'Đăng nhập không thành công (' + (e.code || e.message) + ').'; }
}
// Admin đặt mã PIN (hash) cho nhân viên; null = về mặc định 0000.
export function setPinHash(id, hash) {
  if (store.mode === 'demo') return;
  store.data.pins = { ...(store.data.pins || {}) }; if (hash) store.data.pins[id] = 1; else delete store.data.pins[id]; changed();
  return q(() => hash ? fb.setDoc(fb.doc(fb.db, 'pins', id), { hash }) : fb.deleteDoc(fb.doc(fb.db, 'pins', id)));
}
export async function signIn() {
  const p = new fb.GoogleAuthProvider();
  p.setCustomParameters({ prompt: 'select_account' });
  try { await fb.signInWithPopup(fb.auth, p); }
  catch (e) {
    if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') await fb.signInWithRedirect(fb.auth, p);
    else if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') throw e;
  }
}
export function signOut() { if (fb) fb.signOut(fb.auth); }

// Người đầu tiên đăng nhập khi chưa có dữ liệu sẽ trở thành Admin.
export async function setupFirst(myName) {
  const em = lower(store.auth.email);
  const { db, doc, setDoc, writeBatch } = fb;
  await setDoc(doc(db, 'config', 'access'), { owner: em, managers: [em], emails: [em] });
  const b = writeBatch(db);
  DEFAULT_TEAMS.forEach(t => { const { id, ...x } = t; b.set(doc(db, 'teams', id), x); });
  b.set(doc(db, 'config', 'main'), DEFAULT_CFG);
  b.set(doc(db, 'staff', 'u' + Date.now().toString(36)), { name: myName || store.auth.name || em, email: em, teamId: 'letan', position: 'Admin', order: 1, active: true, isManager: true });
  await b.commit();
  store.auth.state = 'loading'; changed();
  // tải lại trạng thái đăng nhập để vào app
  location.reload();
}

/* ------------------------- ghi dữ liệu ------------------------- */
function q(fn) {
  writeQ = writeQ.then(fn).catch(e => {
    console.warn(e);
    onError(e && e.code === 'permission-denied' ? 'Bạn không có quyền thay đổi mục này' : 'Lưu chưa được, vui lòng thử lại');
  });
  return writeQ;
}
let onError = () => {};
export function setErrorHandler(f) { onError = f; }

function localUpsert(col, obj) {
  const arr = store.data[col]; const i = arr.findIndex(x => x.id === obj.id);
  if (i >= 0) arr[i] = obj; else arr.push(obj);
}

export function put(col, obj) {
  localUpsert(col, obj); changed();
  if (store.mode === 'demo') return saveDemo();
  const { id, ...body } = obj;
  return q(() => fb.setDoc(fb.doc(fb.db, col, id), body));
}
export function del(col, id) {
  store.data[col] = store.data[col].filter(x => x.id !== id); changed();
  if (store.mode === 'demo') return saveDemo();
  return q(() => fb.deleteDoc(fb.doc(fb.db, col, id)));
}
export function setCfg(c) {
  store.data.cfg = { ...store.data.cfg, ...c }; changed();
  if (store.mode === 'demo') return saveDemo();
  const body = clone(store.data.cfg);
  return q(() => fb.setDoc(fb.doc(fb.db, 'config', 'main'), body));
}
export function setMonth(ym, cells) {
  store.data.sched[ym] = cells; changed();
  if (store.mode === 'demo') return saveDemo();
  const body = { cells: clone(cells) };
  return q(() => fb.setDoc(fb.doc(fb.db, 'sched', ym), body));
}
export async function getMonth(ym) {
  if (store.mode === 'demo' || ym === monthWatched) return clone(store.data.sched[ym] || {});
  const s = await fb.getDoc(fb.doc(fb.db, 'sched', ym));
  return s.exists() ? clone(s.data().cells || {}) : {};
}
// Cập nhật danh sách email được vào app theo danh sách nhân sự.
export function syncAccess() {
  if (store.mode === 'demo' || !store.isMgr) return;
  const a = store.data.access || {};
  const act = store.data.staff.filter(s => s.active !== false && s.email && !s.ctv); // cộng tác viên không vào bằng Google (chỉ tên + PIN)
  const emails = [...new Set(act.map(s => lower(s.email)))];
  const managers = [...new Set([lower(a.owner), ...act.filter(s => s.isManager).map(s => lower(s.email))].filter(Boolean))];
  const body = { owner: a.owner || '', emails, managers, owners: (a.owners || []).map(lower).filter(Boolean) };
  store.data.access = body;
  return q(() => fb.setDoc(fb.doc(fb.db, 'config', 'access'), body));
}

// Email của Owner (chủ Naia): xem / sửa lịch, duyệt đơn và gửi thông báo từ tab Nhân sự của app Naia Retreat.
export function setOwners(list) {
  const owners = [...new Set((list || []).map(lower).filter(e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)))];
  const a = { ...(store.data.access || {}), owners };
  store.data.access = a; changed();
  if (store.mode === 'demo' || !store.isMgr) return;
  return q(() => fb.setDoc(fb.doc(fb.db, 'config', 'access'), a));
}

/* ------------------------- thông báo ------------------------- */
// to: id nhân viên, hoặc 'mgr' (tất cả Admin), hoặc 'all'
export function notify(to, text, view) {
  if (!to) return;
  const n = { id: 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), to, text, view: view || '', createdAt: new Date().toISOString(), by: store.meId || '' };
  store.data.notifs.unshift(n);
  if (store.data.notifs.length > 150) store.data.notifs.length = 150;
  changed();
  if (store.mode === 'demo') return saveDemo();
  const { id, ...body } = n;
  return q(() => fb.setDoc(fb.doc(fb.db, 'notifs', id), body));
}

/* ------------------------- máy nhận thông báo đẩy ------------------------- */
// Ghi mã FCM của máy này vào Firestore 'may/{id}' (Apps Script đọc để gửi tin khi app đóng). id = băm của mã.
export function saveDevice(id, body) {
  if (store.mode === 'demo') return Promise.resolve();
  return fb.setDoc(fb.doc(fb.db, 'may', id), body);
}
export function removeDevice(id) {
  if (store.mode === 'demo') return Promise.resolve();
  return fb.deleteDoc(fb.doc(fb.db, 'may', id)).catch(e => console.warn(e));
}

/* ------------------------- chế độ dùng thử ------------------------- */
function loadDemo() {
  let o = null;
  try { o = JSON.parse(localStorage.getItem(DEMO_KEY) || 'null'); } catch (e) {}
  const d = store.data;
  if (o) { Object.assign(d, { teams: o.teams || [], staff: o.staff || [], leaves: o.leaves || [], swaps: o.swaps || [], comments: o.comments || [], notes: o.notes || [], posts: o.posts || [], logs: o.logs || [], notifs: o.notifs || [], sched: o.sched || {}, cfg: { ...DEFAULT_CFG, ...(o.cfg || {}) } }); store.demoAs = o.demoAs || null; }
  try { d.viec = JSON.parse(localStorage.getItem(VIEC_KEY) || '[]'); } catch (e) { d.viec = []; }
  if (!d.teams.length) d.teams = clone(DEFAULT_TEAMS);
  if (!d.staff.length) d.staff = clone(DEMO_STAFF);
  // Bài mẫu của Owner (chỉ ở chế độ dùng thử, thêm 1 lần trên mỗi máy) để thử nút "Đã đọc"
  try {
    if (!localStorage.getItem('naia-demo-owner-mau') && !d.posts.some(x => x.byOwner)) {
      d.posts.push({ id: 'p-owner-mau', text: 'Chào cả nhà Naia! Từ thứ Hai tuần sau, mọi người nhớ có mặt trước giờ vào ca 10 phút để bàn giao nhé. Ai có thắc mắc thì bình luận ngay dưới bài này. (Bài mẫu để thử)', by: '', byEmail: '', byMgr: false, byOwner: true, teams: [], needAck: true, reads: {}, pinned: true, createdAt: new Date().toISOString() });
      localStorage.setItem('naia-demo-owner-mau', '1');
    }
  } catch (e) {}
}
// Dùng thử: app Naia Retreat (tab Nhân sự của Owner) ghi vào cùng chỗ lưu trên máy này → cập nhật ngay
if (typeof window !== 'undefined') window.addEventListener('storage', e => {
  if ((e.key !== DEMO_KEY && e.key !== VIEC_KEY) || store.mode !== 'demo') return;
  const as = store.demoAs; loadDemo(); store.demoAs = as; changed();
});
function saveDemo() {
  const d = store.data;
  try { localStorage.setItem(DEMO_KEY, JSON.stringify({ teams: d.teams, staff: d.staff, leaves: d.leaves, swaps: d.swaps, comments: d.comments, notes: d.notes, posts: d.posts, logs: (d.logs || []).slice(-200), notifs: d.notifs, sched: d.sched, cfg: d.cfg, demoAs: store.demoAs })); localStorage.setItem(VIEC_KEY, JSON.stringify(d.viec || [])); } catch (e) {}
}
export function setDemoAs(v) { store.demoAs = v; store.auth.state = v ? 'ok' : 'pick'; saveDemo(); changed(); }
export function resetDemo() { try { localStorage.removeItem(DEMO_KEY); } catch (e) {} location.reload(); }
