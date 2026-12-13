// ĐĂNG NHẬP GOOGLE (OAuth 2.0 cho ứng dụng web phía trình duyệt – luồng chính thức của Google:
// https://developers.google.com/identity/protocols/oauth2/javascript-implicit-flow)
//
// Nguyên tắc an toàn:
// - KHÔNG có mật khẩu, khóa bí mật hay mã truy cập nào trong mã nguồn. Client ID (công khai theo thiết kế của Google)
//   do người dùng nhập trong Cài đặt và chỉ lưu trên thiết bị.
// - Mã truy cập (hiệu lực ≤ 1 giờ) giữ trong bộ nhớ và trong sessionStorage CỦA TAB (để iPhone/iPad tự tải lại tab
//   khi chuyển ứng dụng không làm mất phiên). KHÔNG ghi localStorage/IndexedDB, không vào bản sao lưu.
//   Xóa khi: đóng tab, hết hạn, khóa ứng dụng, ngắt kết nối, hoặc Google báo mã không còn hiệu lực.
// - Chỉ xin đúng các quyền cần thiết (SCOPES). Có nút ngắt kết nối – thu hồi mã ngay trên máy chủ Google.
import * as store from '../store.js';

export const SCOPES = {
  sheets: 'https://www.googleapis.com/auth/spreadsheets.readonly',
  drive: 'https://www.googleapis.com/auth/drive.metadata.readonly',
  calendar: 'https://www.googleapis.com/auth/calendar.events',
  calendarList: 'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
};
export const SCOPE_LABEL = {
  [SCOPES.sheets]: 'Xem bảng tính Google Sheets (chỉ đọc)',
  [SCOPES.drive]: 'Xem tên, thư mục, đường dẫn tệp trên Google Drive (không đọc nội dung tệp)',
  [SCOPES.calendar]: 'Xem và sửa sự kiện trên Google Calendar',
  [SCOPES.calendarList]: 'Xem danh sách lịch (chỉ đọc)',
};

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const STATE_KEY = 'sct.oauth.state';
const RETURN_KEY = 'sct.oauth.return';

const TOKEN_KEY = 'sct.oauth.token';
let token = null; // { value, exp (ms), scopes: Set }
function saveToken() {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ value: token.value, exp: token.exp, scopes: [...token.scopes] }));
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* trình duyệt chặn sessionStorage: chỉ giữ trong bộ nhớ */
  }
}
(function restoreToken() {
  try {
    const t = JSON.parse(sessionStorage.getItem(TOKEN_KEY) || 'null');
    if (t?.value && t.exp > Date.now()) token = { value: t.value, exp: t.exp, scopes: new Set(t.scopes || []) };
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* bỏ qua */
  }
})();
const listeners = new Set();
export const onAuth = (fn) => (listeners.add(fn), () => listeners.delete(fn));
const emit = () => listeners.forEach((fn) => fn(status()));

export const cfg = () => store.getSettings().google || {};
export async function setCfg(patch) {
  await store.setSettings({ google: { ...cfg(), ...patch } });
}
export const redirectUri = () => location.origin + location.pathname;

export function status() {
  if (!cfg().clientId) return { state: 'chua_cau_hinh', text: 'Chưa cấu hình kết nối Google' };
  if (!token) return { state: 'chua_ket_noi', text: 'Chưa kết nối (hoặc đã hết phiên)' };
  const left = token.exp - Date.now();
  if (left <= 0) {
    token = null;
    saveToken();
    return { state: 'het_han', text: 'Phiên Google đã hết hạn – cần kết nối lại' };
  }
  return { state: 'da_ket_noi', text: `Đã kết nối · còn ${Math.max(1, Math.round(left / 60000))} phút`, scopes: [...token.scopes] };
}
export const isConnected = () => status().state === 'da_ket_noi';
export const hasScope = (s) => !!token && token.scopes.has(s);

/** Chuyển sang trang đăng nhập Google. Sau khi đồng ý, Google trả về đúng trang hiện tại. */
export function connect(scopes = Object.values(SCOPES)) {
  const { clientId } = cfg();
  if (!clientId) throw new Error('Chưa nhập Client ID (Cài đặt › Kết nối Google).');
  const state = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  sessionStorage.setItem(STATE_KEY, state);
  sessionStorage.setItem(RETURN_KEY, location.hash || '#/home');
  const q = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri(),
    response_type: 'token',
    scope: scopes.join(' '),
    include_granted_scopes: 'true',
    state,
    prompt: 'select_account',
  });
  store.flush().then(() => location.assign(`${AUTH_URL}?${q}`));
}

/**
 * Gọi khi khởi động, TRƯỚC khi bộ điều hướng đọc location.hash.
 * Nhận mã truy cập từ phần # của địa chỉ (Google trả về), kiểm tra state chống giả mạo, rồi xóa khỏi thanh địa chỉ.
 * Trả về { ok, error } nếu đây là lượt quay về từ Google, hoặc null.
 */
export function handleRedirect() {
  const h = location.hash.replace(/^#/, '');
  if (!/(^|&)(access_token|error)=/.test(h)) return null;
  const p = new URLSearchParams(h);
  const expected = sessionStorage.getItem(STATE_KEY);
  const back = sessionStorage.getItem(RETURN_KEY) || '#/home';
  sessionStorage.removeItem(STATE_KEY);
  sessionStorage.removeItem(RETURN_KEY);
  history.replaceState(null, '', location.pathname + location.search + back);
  if (!expected || p.get('state') !== expected) return { ok: false, error: 'Phản hồi đăng nhập không hợp lệ (state không khớp) – đã bỏ qua.' };
  if (p.get('error')) return { ok: false, error: p.get('error') === 'access_denied' ? 'Anh/chị đã không cấp quyền.' : 'Google báo lỗi: ' + p.get('error') };
  token = { value: p.get('access_token'), exp: Date.now() + Number(p.get('expires_in') || 3600) * 1000 - 60000, scopes: new Set((p.get('scope') || '').split(' ').filter(Boolean)) };
  saveToken();
  store.audit('google-ket-noi', `Cấp quyền: ${[...token.scopes].map((s) => s.split('/').pop()).join(', ')}`);
  emit();
  return { ok: true, scopes: [...token.scopes] };
}

/** Quên mã truy cập trong bộ nhớ (khi khóa ứng dụng) */
export function forget() {
  token = null;
  saveToken();
  emit();
}

/** Ngắt kết nối: thu hồi mã trên máy chủ Google và xóa khỏi bộ nhớ */
export async function disconnect() {
  const t = token?.value;
  token = null;
  saveToken();
  emit();
  if (t) {
    try {
      await fetch(REVOKE_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'token=' + encodeURIComponent(t) });
    } catch {
      /* mất mạng: mã vẫn tự hết hạn sau ≤ 1 giờ */
    }
  }
  await store.audit('google-ngat-ket-noi', 'Thu hồi mã truy cập Google');
}

// ---------- Gọi API ----------
export class GError extends Error {
  constructor(kind, message, status) {
    super(message);
    this.kind = kind; // offline | auth | permission | notfound | conflict | quota | server | config
    this.status = status;
  }
}
const KIND_MSG = {
  offline: 'Không có kết nối mạng – dùng dữ liệu đã tải lần trước.',
  auth: 'Phiên Google đã hết hạn hoặc chưa kết nối – bấm "Kết nối Google".',
  permission: 'Không có quyền truy cập (tài khoản chưa được chia sẻ hoặc chưa cấp quyền này).',
  notfound: 'Không tìm thấy (đường dẫn sai, đã bị xóa hoặc không được chia sẻ).',
  conflict: 'Dữ liệu trên Google đã thay đổi kể từ lần đồng bộ trước.',
  quota: 'Google tạm giới hạn số lần gọi – thử lại sau ít phút.',
  server: 'Máy chủ Google tạm thời lỗi – thử lại sau.',
};
export const errMsg = (e) => (e instanceof GError ? e.message : 'Lỗi: ' + (e?.message || e));

export async function api(url, { method = 'GET', body, headers = {}, query } = {}) {
  if (!navigator.onLine) throw new GError('offline', KIND_MSG.offline);
  if (!isConnected()) throw new GError('auth', KIND_MSG.auth);
  const u = new URL(url);
  if (query) for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, v);
  let res;
  try {
    res = await fetch(u, {
      method,
      headers: { Authorization: 'Bearer ' + token.value, ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new GError('offline', KIND_MSG.offline);
  }
  if (res.ok) return res.status === 204 ? null : res.json();
  let detail = '';
  try {
    detail = (await res.json())?.error?.message || '';
  } catch {
    /* không có nội dung */
  }
  const kind = res.status === 401 ? 'auth' : res.status === 403 ? (/rate|quota/i.test(detail) ? 'quota' : 'permission') : res.status === 404 ? 'notfound' : res.status === 412 ? 'conflict' : res.status === 429 ? 'quota' : 'server';
  if (kind === 'auth') {
    token = null;
    saveToken();
    emit();
  }
  throw new GError(kind, KIND_MSG[kind] + (detail ? ` (${detail})` : ''), res.status);
}

/** Lấy mã tài liệu/thư mục từ đường dẫn Google */
export function idFromUrl(u) {
  const s = String(u || '').trim();
  const m = s.match(/\/(?:d|folders)\/([A-Za-z0-9_-]{10,})/) || s.match(/[?&]id=([A-Za-z0-9_-]{10,})/);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{10,}$/.test(s) ? s : '';
}
