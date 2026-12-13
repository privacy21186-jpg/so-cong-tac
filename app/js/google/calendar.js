// ĐỒNG BỘ HAI CHIỀU CÓ KIỂM SOÁT VỚI GOOGLE CALENDAR
//
// QUY TẮC (xem docs/07-ket-noi-google.md):
//  1. Lịch tạo trong Sổ (bật "Đồng bộ Google") → tạo sự kiện trên lịch ghi (khuyến nghị lịch riêng "Sổ công tác"),
//     kèm mã nhận diện ẩn extendedProperties.private.sctId. Trước khi tạo luôn tra theo mã này → KHÔNG tạo trùng.
//  2. Sự kiện có sẵn trên Google → hiển thị trong Sổ (bản đệm chỉ đọc). Bấm "Ghi biên bản" để GẮN vào một cuộc họp
//     trong Sổ (liên kết theo Event ID, không tạo sự kiện thứ hai). Sửa tên/giờ/địa điểm của sự kiện gốc từ Sổ
//     phải XÁC NHẬN từng lần trước khi gửi lên Google.
//  3. Phát hiện thay đổi: phía Google theo etag; phía Sổ theo "vân tay" nội dung đã đồng bộ lần trước.
//     Chỉ một bên đổi → cập nhật bên kia. HAI BÊN CÙNG ĐỔI → tạo bản ghi xung đột, KHÔNG ghi đè, người dùng chọn.
//  4. Hủy lịch: đặt trạng thái "Đã hủy", trên Google đổi tiêu đề thành "[ĐÃ HỦY] …". KHÔNG BAO GIỜ xóa sự kiện.
//  5. Ghi chú cá nhân và liên kết "ghi chú cá nhân" KHÔNG được gửi lên Google.
//  6. Mỗi lần đồng bộ ghi nhật ký; lỗi được báo rõ, không tự tạo thông tin thay thế.
import * as store from '../store.js';
import { api, cfg, GError, errMsg, hasScope, SCOPES } from './auth.js';
import { MEETING_KIND, EVENT_STATUS, groupOfKind, GROUP_COLOR, LINK_KIND } from '../schema.js';
import { nowISO, addDays } from '../util.js';

const BASE = 'https://www.googleapis.com/calendar/v3';
const CANCEL = '[ĐÃ HỦY] ';
const STATE_KEY = 'gcal.state';
const TZ = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh';
  } catch {
    return 'Asia/Ho_Chi_Minh';
  }
})();

export const writeCal = () => cfg().calWrite || 'primary';
export const readCals = () => [...new Set([...(cfg().calRead?.length ? cfg().calRead : ['primary']), writeCal()])];
const enc = encodeURIComponent;

export async function listCalendars() {
  const r = await api(`${BASE}/users/me/calendarList`, { query: { minAccessRole: 'reader', maxResults: 250 } });
  return (r.items || []).map((c) => ({ id: c.id, name: c.summaryOverride || c.summary, primary: !!c.primary, role: c.accessRole }));
}

// ---------- Ánh xạ dữ liệu ----------
const ms = (v) => (v ? new Date(v).getTime() : 0);
const endOf = (m) => m.end || (m.start ? new Date(ms(m.start) + 3600000).toISOString() : '');
const projCodes = (m) => (m.projectIds || []).map((id) => store.get(id)).filter(Boolean).map((p) => p.code || p.name);

/** Mô tả gửi lên Google (chỉ với lịch tạo từ Sổ). Không chứa ghi chú cá nhân. */
export function describe(m) {
  const L = [];
  const add = (k, v) => v && String(v).trim() && L.push(`${k}: ${String(v).trim()}`);
  add('Loại', MEETING_KIND[m.kind]);
  add('Trạng thái', EVENT_STATUS[m.evStatus]);
  add('Chủ trì', m.chair);
  add('Thành phần', m.attendees);
  add('Đơn vị liên quan', m.units);
  add('Dự án', projCodes(m).join(', '));
  if (m.agenda?.trim()) L.push('', 'Nội dung làm việc:', m.agenda.trim());
  if (m.prep?.trim()) L.push('', 'Tài liệu chuẩn bị:', m.prep.trim());
  const links = (m.links || []).filter((l) => l.kind !== 'ca_nhan' && l.url);
  if (m.driveUrl) links.unshift({ title: 'Thư mục hồ sơ', url: m.driveUrl, kind: 'goc' });
  if (links.length) L.push('', 'Tài liệu:', ...links.map((l) => `• ${l.title || l.url} (${LINK_KIND[l.kind] || ''}): ${l.url}`));
  L.push('', '— Tạo từ Sổ công tác. Sửa nội dung trong Sổ; phần mô tả này được Sổ ghi lại mỗi lần đồng bộ.');
  return L.join('\n');
}

/** Các trường chính được đồng bộ hai chiều */
export const core = (m) => ({ title: (m.title || '').trim(), start: ms(m.start), end: ms(endOf(m)), location: (m.location || '').trim(), cancelled: m.evStatus === 'huy' });

/** "Vân tay" nội dung phía Sổ: đổi khi người dùng sửa bất kỳ trường nào được gửi lên Google */
export function fingerprint(m) {
  const c = core(m);
  if (m.gcal?.origin !== 'google') Object.assign(c, { desc: describe(m), remind: m.remindMin || '', kind: m.kind });
  return JSON.stringify(c);
}

export function fromRemote(ev) {
  const t = (x) => (x?.dateTime ? x.dateTime : x?.date ? new Date(x.date + 'T00:00:00').toISOString() : '');
  const raw = ev.summary || '';
  return {
    title: raw.startsWith(CANCEL) ? raw.slice(CANCEL.length).trim() : raw.trim(),
    start: ms(t(ev.start)),
    end: ms(t(ev.end)),
    location: (ev.location || '').trim(),
    cancelled: ev.status === 'cancelled' || raw.startsWith(CANCEL),
    allDay: !!ev.start?.date,
  };
}
const sameCore = (a, b) => a.title === b.title && a.start === b.start && a.end === b.end && a.location === b.location && a.cancelled === b.cancelled;

export function toRemote(m) {
  const cancelled = m.evStatus === 'huy';
  const body = {
    summary: (cancelled ? CANCEL : '') + (m.title || MEETING_KIND[m.kind] || 'Lịch công tác'),
    location: m.location || '',
    start: { dateTime: new Date(m.start).toISOString(), timeZone: TZ },
    end: { dateTime: new Date(endOf(m)).toISOString(), timeZone: TZ },
  };
  if (m.gcal?.origin === 'google') return body; // sự kiện gốc Google: chỉ gửi tên, giờ, địa điểm
  return {
    ...body,
    description: describe(m),
    colorId: cancelled ? '8' : GROUP_COLOR[groupOfKind(m.kind)],
    transparency: cancelled ? 'transparent' : 'opaque',
    reminders: m.remindMin ? { useDefault: false, overrides: [{ method: 'popup', minutes: Number(m.remindMin) }] } : { useDefault: true },
    extendedProperties: { private: { sctId: m.id, sctKind: m.kind } },
  };
}

// ---------- Bản đệm sự kiện Google (chỉ đọc, chỉ lưu trên máy này) ----------
export const geventId = (calId, evId) => `g~${calId}~${evId}`;
function upsertGEvent(calId, ev) {
  const id = geventId(calId, ev.id);
  const r = fromRemote(ev);
  const fields = {
    title: r.title,
    start: r.start ? new Date(r.start).toISOString() : '',
    end: r.end ? new Date(r.end).toISOString() : '',
    allDay: r.allDay,
    location: r.location,
    description: ev.description || '',
    cancelled: r.cancelled,
    calendarId: calId,
    eventId: ev.id,
    etag: ev.etag,
    htmlLink: ev.htmlLink || '',
    recurring: !!ev.recurringEventId,
    fromSo: !!ev.extendedProperties?.private?.sctId,
    localOnly: true,
    deleted: ev.status === 'cancelled',
  };
  const cur = store.get(id);
  if (cur) store.patch(id, fields, { quiet: true });
  else if (ev.status !== 'cancelled') store.create('gevent', { ...fields, id });
}

// ---------- Tìm cuộc họp đã liên kết ----------
function linkedMeeting(calId, ev) {
  const sct = ev.extendedProperties?.private?.sctId;
  return store.all('meeting', { includeDeleted: true }).find((m) => (m.gcal?.id === ev.id && m.gcal?.calendarId === calId) || (sct && m.id === sct));
}

function setGcal(m, patch) {
  store.patch(m.id, { gcal: { ...(m.gcal || {}), ...patch } }, { quiet: true });
  return store.get(m.id);
}

function applyRemote(m, ev) {
  const r = fromRemote(ev);
  const f = { title: r.title, location: r.location };
  if (r.start) f.start = new Date(r.start).toISOString();
  if (r.end) f.end = new Date(r.end).toISOString();
  if (r.cancelled) f.evStatus = 'huy';
  else if (m.evStatus === 'huy') f.evStatus = 'xac_nhan';
  store.patch(m.id, f, { quiet: true });
  const n = store.get(m.id);
  return setGcal(n, { etag: ev.etag, hash: fingerprint(n), htmlLink: ev.htmlLink || n.gcal?.htmlLink, syncedAt: nowISO() });
}

function openConflict(m, ev) {
  const existing = store.all('calconflict').find((c) => c.meetingId === m.id);
  const local = core(m);
  const remote = fromRemote(ev);
  const data = { meetingId: m.id, local, remote, remoteEtag: ev.etag, detectedAt: nowISO(), localOnly: true };
  if (existing) store.patch(existing.id, data, { quiet: true });
  else store.create('calconflict', data);
  store.patch(m.id, { _calConflict: true }, { quiet: true });
}

/** Một bên hay hai bên đã đổi? (gọi khi đã có bản sự kiện mới nhất từ Google) */
function reconcile(m, ev, res) {
  if (m.deleted) return; // ở thùng rác: không đụng tới sự kiện Google
  const L = fingerprint(m) !== m.gcal.hash;
  const R = ev.etag !== m.gcal.etag;
  if (!R) return;
  if (!L) {
    applyRemote(m, ev);
    res.applied++;
    return;
  }
  if (sameCore(core(m), fromRemote(ev))) {
    setGcal(m, { etag: ev.etag }); // nội dung chính trùng nhau: chỉ cập nhật etag, phần còn lại sẽ được gửi
    return;
  }
  openConflict(m, ev);
  res.conflicts++;
}

// ---------- Kéo về ----------
async function listEvents(calId, updatedMin) {
  const out = [];
  let pageToken;
  do {
    const r = await api(`${BASE}/calendars/${enc(calId)}/events`, {
      query: {
        timeMin: addDays(new Date(), -60).toISOString(),
        timeMax: addDays(new Date(), 180).toISOString(),
        singleEvents: 'true',
        showDeleted: 'true',
        maxResults: 2500,
        updatedMin,
        pageToken,
      },
    });
    out.push(...(r.items || []));
    pageToken = r.nextPageToken;
  } while (pageToken);
  return out;
}

async function pull(res, st) {
  for (const calId of readCals()) {
    const last = st.lastPull?.[calId];
    const updatedMin = last && Date.now() - ms(last) < 20 * 86400000 ? new Date(ms(last) - 5 * 60000).toISOString() : undefined;
    const started = nowISO();
    const evs = await listEvents(calId, updatedMin);
    for (const ev of evs) {
      const m = linkedMeeting(calId, ev);
      if (m && m.gcal?.id) {
        reconcile(m, ev, res);
        const g = store.get(geventId(calId, ev.id));
        if (g && !g.deleted) store.patch(g.id, { deleted: true }, { quiet: true });
      } else if (m && !m.gcal?.id) {
        // sự kiện do Sổ tạo nhưng phản hồi lần trước bị mất: nhận lại liên kết, không tạo trùng
        setGcal(m, { calendarId: calId, id: ev.id, etag: ev.etag, origin: 'so', htmlLink: ev.htmlLink, hash: '' });
        res.relinked++;
      } else {
        upsertGEvent(calId, ev);
      }
      res.pulled++;
    }
    st.lastPull = { ...(st.lastPull || {}), [calId]: started };
  }
}

// ---------- Đẩy lên ----------
async function createRemote(m, res) {
  const cal = writeCal();
  // Tra trước theo mã nhận diện ẩn → không tạo trùng (kể cả khi lần trước mất mạng giữa chừng)
  const found = await api(`${BASE}/calendars/${enc(cal)}/events`, { query: { privateExtendedProperty: `sctId=${m.id}`, showDeleted: 'false', maxResults: 5 } });
  if (found.items?.length) {
    const ev = found.items[0];
    const n = setGcal(m, { calendarId: cal, id: ev.id, etag: ev.etag, origin: 'so', htmlLink: ev.htmlLink, hash: '' });
    res.relinked++;
    return patchRemote(n, res);
  }
  const ev = await api(`${BASE}/calendars/${enc(cal)}/events`, { method: 'POST', body: toRemote(m) });
  const n = store.get(m.id);
  setGcal(n, { calendarId: cal, id: ev.id, etag: ev.etag, origin: 'so', htmlLink: ev.htmlLink, hash: fingerprint(n), syncedAt: nowISO() });
  res.created++;
}

async function patchRemote(m, res) {
  try {
    const ev = await api(`${BASE}/calendars/${enc(m.gcal.calendarId)}/events/${enc(m.gcal.id)}`, {
      method: 'PATCH',
      body: toRemote(m),
      headers: m.gcal.etag ? { 'If-Match': m.gcal.etag } : {},
    });
    const n = store.get(m.id);
    setGcal(n, { etag: ev.etag, hash: fingerprint(n), syncedAt: nowISO(), confirmed: false, pending: false });
    res.updated++;
  } catch (e) {
    if (e.kind !== 'conflict') throw e;
    const ev = await api(`${BASE}/calendars/${enc(m.gcal.calendarId)}/events/${enc(m.gcal.id)}`);
    openConflict(store.get(m.id), ev);
    res.conflicts++;
  }
}

async function push(res) {
  for (const m of store.all('meeting')) {
    if (!m.syncGoogle || !m.start || m._calConflict) continue;
    try {
      if (!m.gcal?.id) await createRemote(m, res);
      else if (fingerprint(m) !== m.gcal.hash) {
        if (m.gcal.origin === 'google' && !m.gcal.confirmed) {
          if (!m.gcal.pending) setGcal(m, { pending: true });
          res.pending++;
          continue;
        }
        await patchRemote(m, res);
      }
    } catch (e) {
      if (e.kind === 'offline' || e.kind === 'auth') throw e;
      res.errors.push(`${m.title || 'Lịch'}: ${errMsg(e)}`);
    }
  }
}

// ---------- Điều phối ----------
let running = null;
export const isRunning = () => !!running;

/** Đồng bộ một lượt: kéo về rồi đẩy lên. Không chạy chồng. */
export function syncCalendar() {
  if (running) return running;
  running = (async () => {
    const res = { pulled: 0, created: 0, updated: 0, applied: 0, relinked: 0, conflicts: 0, pending: 0, errors: [] };
    try {
      if (!hasScope(SCOPES.calendar)) throw new GError('auth', 'Chưa cấp quyền Google Calendar – bấm "Kết nối Google".');
      const st = (await store.getMeta(STATE_KEY)) || {};
      await pull(res, st);
      await push(res);
      await store.setMeta(STATE_KEY, { ...st, lastSync: nowISO() });
      await store.flush();
      await store.syncLog({ src: 'calendar', ok: !res.errors.length, msg: summary(res), errors: res.errors });
      return res;
    } catch (e) {
      await store.flush();
      await store.syncLog({ src: 'calendar', ok: false, msg: errMsg(e) });
      throw e;
    } finally {
      running = null;
      store.flush();
    }
  })();
  return running;
}

export function summary(r) {
  const p = [`nhận ${r.pulled} sự kiện`];
  if (r.created) p.push(`tạo ${r.created}`);
  if (r.updated) p.push(`cập nhật lên Google ${r.updated}`);
  if (r.applied) p.push(`nhận thay đổi ${r.applied}`);
  if (r.relinked) p.push(`nối lại ${r.relinked}`);
  if (r.pending) p.push(`${r.pending} chờ xác nhận`);
  if (r.conflicts) p.push(`${r.conflicts} xung đột`);
  if (r.errors.length) p.push(`${r.errors.length} lỗi`);
  return 'Đồng bộ lịch: ' + p.join(', ');
}

export async function lastSync() {
  return (await store.getMeta(STATE_KEY))?.lastSync || '';
}

// ---------- Thao tác người dùng ----------
/** Gắn sự kiện Google vào Sổ thành một cuộc họp (để ghi biên bản, gắn dự án…) – không tạo sự kiện mới trên Google */
export function adopt(geventRecId, kind = 'hop') {
  const g = store.get(geventRecId);
  if (!g) return null;
  const existing = store.all('meeting').find((m) => m.gcal?.id === g.eventId && m.gcal?.calendarId === g.calendarId);
  if (existing) return existing;
  const m = store.create('meeting', {
    kind,
    title: g.title,
    start: g.start,
    end: g.end,
    location: g.location,
    evStatus: g.cancelled ? 'huy' : 'xac_nhan',
    syncGoogle: true,
    gdesc: g.description,
  });
  store.patch(m.id, { gcal: { calendarId: g.calendarId, id: g.eventId, etag: g.etag, origin: 'google', htmlLink: g.htmlLink, hash: fingerprint(store.get(m.id)), syncedAt: nowISO() } }, { immediate: true });
  store.patch(g.id, { deleted: true }, { quiet: true });
  store.audit('lich-gan-su-kien', `${g.calendarId} ${g.eventId}`);
  return store.get(m.id);
}

/** Xác nhận gửi thay đổi của một sự kiện gốc Google lên Google ở lần đồng bộ kế tiếp */
export function confirmPush(meetingId) {
  const m = store.get(meetingId);
  if (m?.gcal) setGcal(m, { confirmed: true, pending: false });
}
/** Bỏ thay đổi cục bộ, lấy lại bản trên Google ở lần đồng bộ sau */
export function discardLocal(meetingId) {
  const m = store.get(meetingId);
  if (m?.gcal) setGcal(m, { etag: '', pending: false, confirmed: false, hash: fingerprint(m) });
}

/** Giải quyết xung đột lịch: 'so' giữ bản trong Sổ (gửi lên Google), 'google' lấy bản trên Google */
export async function resolveCalConflict(conflictId, how) {
  const c = store.get(conflictId);
  const m = c && store.get(c.meetingId);
  if (!c || !m) return;
  if (how === 'google') {
    const f = { title: c.remote.title, location: c.remote.location };
    if (c.remote.start) f.start = new Date(c.remote.start).toISOString();
    if (c.remote.end) f.end = new Date(c.remote.end).toISOString();
    if (c.remote.cancelled) f.evStatus = 'huy';
    else if (m.evStatus === 'huy') f.evStatus = 'xac_nhan';
    store.patch(m.id, { ...f, _calConflict: false }, { immediate: true });
    const n = store.get(m.id);
    // Với lịch tạo từ Sổ, phần mô tả vẫn do Sổ ghi lại ở lần đồng bộ sau
    setGcal(n, { etag: c.remoteEtag, hash: n.gcal.origin === 'google' ? fingerprint(n) : '', syncedAt: nowISO() });
  } else {
    const n = setGcal(m, { etag: c.remoteEtag, confirmed: true, hash: '' });
    store.patch(n.id, { _calConflict: false }, { immediate: true });
    const res = { updated: 0, conflicts: 0 };
    await patchRemote(store.get(m.id), res); // If-Match theo etag mới nhất: nếu Google lại đổi tiếp → xung đột mới
    if (res.conflicts) return 'again';
  }
  store.patch(c.id, { deleted: true, resolved: how }, { immediate: true });
  await store.audit('lich-giai-quyet-xung-dot', `${m.id}: ${how}`);
  await store.syncLog({ src: 'calendar', ok: true, msg: `Xử lý xung đột "${m.title}": ${how === 'google' ? 'lấy bản Google' : 'giữ bản trong Sổ'}` });
}
