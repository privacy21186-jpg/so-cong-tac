// KIỂM THỬ TÍCH HỢP GOOGLE (Sheets / Drive / Calendar) – chạy: node --test tests/integration.test.mjs
// Không gọi Google thật: mọi yêu cầu tới *.googleapis.com được chặn và trả lời bằng máy chủ GIẢ LẬP dưới đây,
// có ghi lại từng lệnh gọi để kiểm tra các quy tắc an toàn:
//  - Dashboard chỉ được ĐỌC (không có lệnh ghi nào lên Sheets)
//  - Tạo lịch không tạo trùng (kể cả khi mất phản hồi giữa chừng)
//  - Hai bên cùng sửa → xung đột, không ghi đè; giải quyết bằng If-Match
//  - Hủy lịch không xóa sự kiện (không có lệnh DELETE)
//  - Sự kiện gốc Google: gửi thay đổi chỉ khi người dùng xác nhận, và chỉ gửi tên/giờ/địa điểm
//  - Lỗi quyền truy cập Drive được báo rõ; ngắt kết nối thu hồi mã
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PORT = 8766;
const APP = `http://localhost:${PORT}/`;
let server, browser;

before(async () => {
  server = spawn(process.execPath, [path.join(ROOT, 'tools/serve.js'), String(PORT)], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 600));
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.kill();
});

const SC = {
  sheets: 'https://www.googleapis.com/auth/spreadsheets.readonly',
  drive: 'https://www.googleapis.com/auth/drive.metadata.readonly',
  calendar: 'https://www.googleapis.com/auth/calendar.events',
  calendarList: 'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
};
const ALL_SCOPES = Object.values(SC).join(' ');

// ---------------- Máy chủ Google giả lập ----------------
function fakeGoogle() {
  const g = { events: new Map(), calls: [], n: 0, abortNextPost: false, driveStatus: 200, revoked: 0 };
  const etag = () => `"e${++g.n}"`;
  g.addEvent = (ev) => {
    const id = ev.id || 'ev' + ++g.n;
    const full = { kind: 'calendar#event', status: 'confirmed', htmlLink: 'https://calendar.google.com/event?eid=' + id, ...ev, id, etag: etag(), updated: new Date().toISOString() };
    g.events.set(id, full);
    return full;
  };
  g.editEvent = (id, patch) => {
    const ev = { ...g.events.get(id), ...patch, etag: etag(), updated: new Date().toISOString() };
    g.events.set(id, ev);
    return ev;
  };
  g.count = (method, re) => g.calls.filter((c) => c.method === method && (!re || re.test(c.url))).length;

  const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: body === undefined ? '' : JSON.stringify(body) });

  g.handler = async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    const method = req.method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    const body = req.postData() ? (() => { try { return JSON.parse(req.postData()); } catch { return req.postData(); } })() : null;
    g.calls.push({ method, url: u.href, path: u.pathname, body, headers: req.headers() });
    if ((req.headers().authorization || '') !== 'Bearer tok-test' && u.host !== 'oauth2.googleapis.com') return json(route, 401, { error: { message: 'Invalid Credentials' } });

    // --- OAuth thu hồi ---
    if (u.host === 'oauth2.googleapis.com' && u.pathname === '/revoke') {
      g.revoked++;
      return json(route, 200, {});
    }
    // --- Sheets (chỉ cho phép đọc) ---
    if (u.host === 'sheets.googleapis.com') {
      if (method !== 'GET') return json(route, 403, { error: { message: 'Mô phỏng: không được ghi' } });
      if (u.pathname.endsWith(':batchGet')) {
        const ranges = u.searchParams.getAll('ranges');
        return json(route, 200, { valueRanges: ranges.map((r) => ({ range: r, values: SHEET_DATA[r.split('!')[0].replace(/^'|'$/g, '')] || [] })) });
      }
      return json(route, 200, { properties: { title: 'DASHBOARD THỬ NGHIỆM' }, sheets: Object.keys(SHEET_DATA).map((t) => ({ properties: { title: t } })) });
    }
    // --- Drive ---
    if (u.pathname.startsWith('/drive/v3/')) {
      if (g.driveStatus === 403) return json(route, 403, { error: { message: 'The user does not have sufficient permissions for this file.' } });
      return json(route, 200, { files: [{ id: 'f1', name: 'QĐ phê duyệt DA-901.pdf', mimeType: 'application/pdf', webViewLink: 'https://drive.google.com/file/d/f1/view', modifiedTime: '2026-12-01T00:00:00Z' }] });
    }
    // --- Calendar ---
    const m = u.pathname.match(/^\/calendar\/v3\/calendars\/([^/]+)\/events(?:\/([^/]+))?$/);
    if (m) {
      const id = m[2] && decodeURIComponent(m[2]);
      if (!id && method === 'GET') {
        let items = [...g.events.values()];
        const pe = u.searchParams.get('privateExtendedProperty');
        if (pe) {
          const [k, v] = pe.split('=');
          items = items.filter((e) => e.extendedProperties?.private?.[k] === v);
        }
        if (u.searchParams.get('showDeleted') !== 'true') items = items.filter((e) => e.status !== 'cancelled');
        return json(route, 200, { items });
      }
      if (!id && method === 'POST') {
        const ev = g.addEvent({ ...body });
        if (g.abortNextPost) {
          g.abortNextPost = false;
          return route.abort('connectionreset'); // sự kiện ĐÃ được tạo nhưng phản hồi bị mất
        }
        return json(route, 200, ev);
      }
      const cur = g.events.get(id);
      if (!cur) return json(route, 404, { error: { message: 'Not Found' } });
      if (method === 'GET') return json(route, 200, cur);
      if (method === 'PATCH') {
        const im = req.headers()['if-match'];
        if (im && im !== cur.etag) return json(route, 412, { error: { message: 'Precondition Failed' } });
        return json(route, 200, g.editEvent(id, body));
      }
      if (method === 'DELETE') {
        g.events.delete(id);
        return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } });
      }
    }
    if (u.pathname.startsWith('/calendar/v3/users/me/calendarList')) return json(route, 200, { items: [{ id: 'primary', summary: 'Lịch chính', primary: true, accessRole: 'owner' }] });
    return json(route, 404, { error: { message: 'Mô phỏng: chưa hỗ trợ ' + u.pathname } });
  };
  return g;
}

// Dữ liệu Dashboard GIẢ (không phải dữ liệu thật): tiêu đề ở dòng 4, dữ liệu từ dòng 5
const pad = [['SỔ QUẢN LÝ (thử nghiệm)'], [], []];
const SHEET_DATA = {
  'DANH MỤC DỰ ÁN': [...pad, ['STT', 'Mã dự án', 'Tên dự án', 'Chủ đầu tư', 'Giai đoạn'], ['1', 'DA-901', 'Dự án thử nghiệm A', 'Ban QLDA thử nghiệm', 'Thực hiện'], ['2', 'DA-902', 'Dự án thử nghiệm B', 'Ban QLDA thử nghiệm', 'Chuẩn bị']],
  'SỔ NHIỆM VỤ': [...pad, ['Mã nhiệm vụ', 'Mã dự án', 'Nội dung nhiệm vụ', 'Hạn hoàn thành', 'Trạng thái'], ['NV-2026-0001', 'DA-901', 'Rà soát hồ sơ thử nghiệm', '20/12/2026', 'Đang thực hiện']],
  'SỔ VĂN BẢN': [...pad, ['Mã VB', 'Số ký hiệu', 'Trích yếu', 'Mã dự án'], ['VB-2026-0001', '01/QĐ-TN', 'Quyết định thử nghiệm', 'DA-901']],
};

// ---------------- Tiện ích ----------------
async function setup(opts = {}, { scopes = ALL_SCOPES, google = {} } = {}) {
  const ctx = await browser.newContext(opts);
  const g = fakeGoogle();
  await ctx.route(/googleapis\.com/, g.handler);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.errors = errors;
  await page.goto(APP + '#/home');
  await page.waitForSelector('#main, .lock');
  await page.waitForTimeout(300);
  if (await page.$('.modal [data-close]')) await page.click('.modal [data-close]');
  await S(page, (s, cfg) => s.setSettings({ google: cfg }), {
    clientId: 'test-client.apps.googleusercontent.com',
    sheetUrl: 'https://docs.google.com/spreadsheets/d/SHEET_TEST_ID_0001/edit',
    driveRootUrl: 'https://drive.google.com/drive/folders/FOLDER_TEST_ID_0001',
    autoSync: false,
    ...google,
  });
  // Mô phỏng lượt quay về từ trang đồng ý của Google (OAuth 2.0)
  await page.evaluate(() => {
    sessionStorage.setItem('sct.oauth.state', 'state-test');
    sessionStorage.setItem('sct.oauth.return', '#/google');
  });
  await page.goto(`${APP}?r=1#access_token=tok-test&token_type=Bearer&expires_in=3599&state=state-test&scope=${encodeURIComponent(scopes)}`);
  await page.waitForSelector('#main');
  await page.waitForTimeout(800);
  return { ctx, page, g };
}
// Đi trang bằng đổi # (như bấm menu) – tải lại trang sẽ mất phiên Google vì mã chỉ giữ trong bộ nhớ
const nav = (page, h) => page.evaluate((h) => (location.hash = h), h);
const S = (page, fn, arg) => page.evaluate(async ([src, a]) => (0, eval)(src)(await import('/js/store.js'), a), [fn.toString(), arg]);
const CAL = (page, fn, arg) => page.evaluate(async ([src, a]) => (0, eval)(src)(await import('/js/google/calendar.js'), a, await import('/js/store.js')), [fn.toString(), arg]);
const sync = (page) =>
  CAL(page, async (c) => {
    try {
      return await c.syncCalendar();
    } catch (e) {
      return { error: e.kind || 'other', message: e.message };
    }
  });
const tomorrowAt = (h) => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(h, 0, 0, 0);
  return d.toISOString();
};
const newMeeting = (page, f) =>
  S(page, async (s, f) => {
    const m = s.create('meeting', f);
    await s.flush();
    return m.id;
  }, f);
const get = (page, id) => S(page, (s, id) => s.get(id), id);
const edit = (page, id, f) =>
  S(page, async (s, [id, f]) => {
    s.patch(id, f, { immediate: true });
    await s.flush();
  }, [id, f]);

// ---------------- Các ca kiểm thử ----------------
test('G01 Kết nối OAuth: nhận mã từ địa chỉ trả về, xóa mã khỏi thanh địa chỉ, không lưu mã xuống bộ nhớ máy', async () => {
  const { ctx, page } = await setup();
  assert.equal(new URL(page.url()).hash, '#/google');
  const st = await page.evaluate(async () => (await import('/js/google/auth.js')).status());
  assert.equal(st.state, 'da_ket_noi');
  const leaked = await page.evaluate(async () => {
    const ls = JSON.stringify({ ...localStorage });
    const s = await import('/js/store.js');
    return ls.includes('tok-test') || JSON.stringify(s.allRaw()).includes('tok-test') || JSON.stringify(s.getSettings()).includes('tok-test');
  });
  assert.equal(leaked, false);
  // Tải lại tab (iPhone hay làm khi chuyển ứng dụng) → vẫn giữ phiên
  await page.reload();
  await page.waitForSelector('#main');
  assert.equal(await page.evaluate(async () => (await import('/js/google/auth.js')).status().state), 'da_ket_noi');
  // Mở tab mới (sessionStorage riêng) → không có phiên
  const p2 = await ctx.newPage();
  await p2.goto(APP + '#/home');
  await p2.waitForSelector('#main');
  assert.equal(await p2.evaluate(async () => (await import('/js/google/auth.js')).status().state), 'chua_ket_noi');
  await p2.close();
  // state sai → bỏ qua (phiên cũ vẫn giữ, mã giả không được nhận)
  await page.evaluate(async () => (await import('/js/google/auth.js')).forget());
  await page.evaluate(() => sessionStorage.setItem('sct.oauth.state', 'khac'));
  await page.goto(`${APP}?r=2#access_token=tok-gia&expires_in=3599&state=sai&scope=x`);
  await page.waitForSelector('#main');
  const st2 = await page.evaluate(async () => (await import('/js/google/auth.js')).status().state);
  assert.equal(st2, 'chua_ket_noi');
  assert.deepEqual(page.errors, []);
  await ctx.close();
});

test('G02 Dashboard: chỉ đọc, đọc theo tên cột, có nguồn và thời điểm tải', async () => {
  const { ctx, page, g } = await setup();
  const snap = await page.evaluate(async () => (await import('/js/google/sheets.js')).loadSnapshot());
  assert.ok(snap?.fetchedAt);
  assert.equal(snap.sheets.projects.rows.length, 2);
  assert.equal(snap.sheets.projects.headerRow, 4);
  assert.equal(snap.sheets.tasks.rows[0]['Mã nhiệm vụ'], 'NV-2026-0001');
  assert.ok(snap.problems.some((p) => p.includes('CHỈ ĐẠO')), 'sheet thiếu phải được báo rõ');
  assert.ok(g.count('GET', /sheets\.googleapis/) >= 2);
  assert.equal(g.calls.filter((c) => c.url.includes('sheets.googleapis') && c.method !== 'GET').length, 0, 'không được có lệnh ghi lên Sheets');
  await nav(page, '#/google/dash/projects');
  await page.waitForTimeout(400);
  const txt = await page.textContent('#main');
  assert.match(txt, /DA-901/);
  assert.match(txt, /Dự án thử nghiệm B/);
  assert.deepEqual(page.errors, []);
  await ctx.close();
});

test('G03 Tạo lịch trong Sổ → tạo đúng 1 sự kiện trên Google, mô tả không chứa ghi chú cá nhân', async () => {
  const { ctx, page, g } = await setup();
  const id = await newMeeting(page, { kind: 'hop', title: 'Họp thử nghiệm', start: tomorrowAt(9), location: 'Phòng 1', syncGoogle: true, notes: 'GHI CHÚ CÁ NHÂN KHÔNG GỬI', links: [{ url: 'https://example.com/rieng', title: 'Riêng', kind: 'ca_nhan' }] });
  const r1 = await sync(page);
  assert.equal(r1.created, 1, JSON.stringify(r1));
  const r2 = await sync(page);
  assert.equal(r2.created, 0);
  assert.equal(g.count('POST', /\/events$/), 1);
  assert.equal(g.events.size, 1);
  const ev = [...g.events.values()][0];
  assert.equal(ev.summary, 'Họp thử nghiệm');
  assert.equal(ev.extendedProperties.private.sctId, id);
  assert.ok(!ev.description.includes('GHI CHÚ CÁ NHÂN'));
  assert.ok(!ev.description.includes('example.com/rieng'));
  const m = await get(page, id);
  assert.equal(m.gcal.id, ev.id);
  // Sửa trong Sổ → cập nhật (PATCH có If-Match), không tạo mới
  await edit(page, id, { location: 'Phòng 2' });
  const r3 = await sync(page);
  assert.equal(r3.updated, 1);
  assert.equal(g.events.get(ev.id).location, 'Phòng 2');
  assert.ok(g.calls.find((c) => c.method === 'PATCH').headers['if-match']);
  assert.equal(g.events.size, 1);
  await ctx.close();
});

test('G04 Mất phản hồi khi tạo → lần sau nhận lại theo mã ẩn, KHÔNG tạo trùng', async () => {
  const { ctx, page, g } = await setup();
  await newMeeting(page, { kind: 'hop', title: 'Họp mất mạng', start: tomorrowAt(10), syncGoogle: true });
  g.abortNextPost = true;
  const r1 = await sync(page);
  assert.ok(r1.error || r1.errors?.length, 'lần 1 phải báo lỗi');
  assert.equal(g.events.size, 1); // Google đã tạo dù Sổ không nhận được phản hồi
  const r2 = await sync(page);
  assert.ok(!r2.error, JSON.stringify(r2));
  assert.equal(r2.relinked, 1);
  assert.equal(r2.created, 0);
  assert.equal(g.count('POST', /\/events$/), 1);
  assert.equal(g.events.size, 1);
  await ctx.close();
});

test('G05 Google đổi một phía → Sổ nhận thay đổi', async () => {
  const { ctx, page, g } = await setup();
  const id = await newMeeting(page, { kind: 'hop', title: 'Họp A', start: tomorrowAt(9), syncGoogle: true });
  await sync(page);
  const evId = (await get(page, id)).gcal.id;
  g.editEvent(evId, { summary: 'Họp A (dời phòng)', location: 'Hội trường' });
  const r = await sync(page);
  assert.equal(r.applied, 1);
  const m = await get(page, id);
  assert.equal(m.title, 'Họp A (dời phòng)');
  assert.equal(m.location, 'Hội trường');
  assert.equal(g.count('PATCH'), 0, 'nhận thay đổi từ Google thì không gửi ngược lại');
  assert.equal(g.events.get(evId).summary, 'Họp A (dời phòng)');
  await ctx.close();
});

test('G06 Hai bên cùng sửa → xung đột, không ghi đè; người dùng chọn → gửi bằng If-Match', async () => {
  const { ctx, page, g } = await setup();
  const id = await newMeeting(page, { kind: 'hop', title: 'Họp B', start: tomorrowAt(14), syncGoogle: true });
  await sync(page);
  const evId = (await get(page, id)).gcal.id;
  g.editEvent(evId, { summary: 'Họp B – Google sửa' });
  await edit(page, id, { title: 'Họp B – Sổ sửa' });
  const patchesBefore = g.count('PATCH');
  const r = await sync(page);
  assert.equal(r.conflicts, 1, JSON.stringify(r));
  assert.equal(g.count('PATCH'), patchesBefore, 'không được ghi đè lên Google khi xung đột');
  assert.equal(g.events.get(evId).summary, 'Họp B – Google sửa');
  assert.equal((await get(page, id)).title, 'Họp B – Sổ sửa');
  // Lần đồng bộ sau vẫn giữ nguyên, không tự xử lý
  const r2 = await sync(page);
  assert.equal(r2.updated, 0);
  // Màn hình xung đột hiển thị cả hai nội dung
  await nav(page, '#/google/conflicts');
  await page.waitForTimeout(400);
  const txt = await page.textContent('#main');
  assert.match(txt, /Họp B – Google sửa/);
  assert.match(txt, /Họp B – Sổ sửa/);
  // Người dùng chọn giữ bản Sổ
  const cid = await S(page, (s) => s.all('calconflict')[0].id);
  const out = await CAL(page, (c, cid) => c.resolveCalConflict(cid, 'so'), cid);
  assert.notEqual(out, 'again');
  assert.equal(g.events.get(evId).summary, 'Họp B – Sổ sửa');
  const lastPatch = g.calls.filter((c) => c.method === 'PATCH').pop();
  assert.ok(lastPatch.headers['if-match']);
  assert.equal(await S(page, (s) => s.all('calconflict').length), 0);
  assert.deepEqual(page.errors, []);
  await ctx.close();
});

test('G07 Hủy lịch → tiêu đề "[ĐÃ HỦY]", không xóa sự kiện; xóa vào thùng rác cũng không xóa trên Google', async () => {
  const { ctx, page, g } = await setup();
  const id = await newMeeting(page, { kind: 'hop', title: 'Họp C', start: tomorrowAt(15), syncGoogle: true });
  await sync(page);
  const evId = (await get(page, id)).gcal.id;
  await edit(page, id, { evStatus: 'huy' });
  await sync(page);
  assert.equal(g.events.get(evId).summary, '[ĐÃ HỦY] Họp C');
  assert.equal((await get(page, id)).title, 'Họp C');
  await S(page, async (s, id) => {
    s.remove(id);
    await s.flush();
  }, id);
  await sync(page);
  assert.equal(g.count('DELETE'), 0);
  assert.ok(g.events.has(evId));
  await ctx.close();
});

test('G08 Mất mạng: báo rõ, giữ thay đổi; có mạng lại thì gửi lên', async () => {
  const { ctx, page, g } = await setup();
  const id = await newMeeting(page, { kind: 'hop', title: 'Họp D', start: tomorrowAt(8), syncGoogle: true });
  await ctx.setOffline(true);
  const r = await sync(page);
  assert.equal(r.error, 'offline');
  await edit(page, id, { location: 'Sửa khi mất mạng' });
  const log = await S(page, (s) => s.getSyncLog());
  assert.ok(log.some((e) => e.ok === false && /mạng/.test(e.msg)));
  await ctx.setOffline(false);
  const r2 = await sync(page);
  assert.equal(r2.created, 1);
  assert.equal([...g.events.values()][0].location, 'Sửa khi mất mạng');
  await ctx.close();
});

test('G09 Sự kiện có sẵn trên Google: hiển thị, gắn vào Sổ không tạo sự kiện mới; sửa phải xác nhận, chỉ gửi tên/giờ/địa điểm', async () => {
  const { ctx, page, g } = await setup();
  const ev = g.addEvent({ summary: '[NV-0001] Làm việc với đơn vị thử nghiệm', start: { dateTime: tomorrowAt(9) }, end: { dateTime: tomorrowAt(11) }, location: 'Phòng họp', description: 'Mô tả gốc trên Google' });
  await sync(page);
  const gid = `g~primary~${ev.id}`;
  const gev = await get(page, gid);
  assert.equal(gev.title, '[NV-0001] Làm việc với đơn vị thử nghiệm');
  // hiển thị trên trang chủ / lịch
  await nav(page, '#/home');
  await page.waitForTimeout(400);
  assert.match(await page.textContent('#main'), /Làm việc với đơn vị thử nghiệm/);
  await nav(page, '#/gevent/' + encodeURIComponent(gid));
  await page.waitForTimeout(400);
  assert.match(await page.textContent('#main'), /Mô tả gốc trên Google/);
  // Gắn vào Sổ
  const mid = await CAL(page, (c, gid) => c.adopt(gid, 'lam_viec').id, gid);
  let r = await sync(page);
  assert.equal(r.created, 0);
  assert.equal(g.count('POST'), 0);
  assert.equal(g.count('PATCH'), 0, 'chưa sửa gì thì không gửi gì');
  // Sửa → chờ xác nhận
  await edit(page, mid, { location: 'Phòng họp số 2', notes: 'ghi chép riêng' });
  r = await sync(page);
  assert.equal(r.pending, 1);
  assert.equal(g.count('PATCH'), 0);
  await CAL(page, (c, mid) => c.confirmPush(mid), mid);
  r = await sync(page);
  assert.equal(r.updated, 1);
  const p = g.calls.find((c) => c.method === 'PATCH');
  assert.deepEqual(Object.keys(p.body).sort(), ['end', 'location', 'start', 'summary']);
  assert.equal(g.events.get(ev.id).description, 'Mô tả gốc trên Google');
  assert.equal(g.events.get(ev.id).location, 'Phòng họp số 2');
  assert.deepEqual(page.errors, []);
  await ctx.close();
});

test('G10 Drive: lỗi quyền được báo rõ, không tự tạo kết quả thay thế; có quyền thì liệt kê tệp', async () => {
  const { ctx, page, g } = await setup();
  g.driveStatus = 403;
  await nav(page, '#/drive');
  await page.waitForSelector('[data-f] [name=q]');
  await page.fill('[data-f] [name=q]', 'DA-901');
  await page.click('[data-f] button');
  await page.waitForTimeout(600);
  assert.match(await page.textContent('[data-drive]'), /Không có quyền truy cập/);
  g.driveStatus = 200;
  await page.click('[data-f] button');
  await page.waitForTimeout(600);
  assert.match(await page.textContent('[data-drive]'), /QĐ phê duyệt DA-901/);
  assert.equal(g.calls.filter((c) => c.path.startsWith('/drive') && c.method !== 'GET').length, 0);
  assert.deepEqual(page.errors, []);
  await ctx.close();
});

test('G11 Thiếu quyền Calendar → báo cần cấp quyền, không gọi API lịch', async () => {
  const { ctx, page, g } = await setup({}, { scopes: SC.sheets });
  const r = await sync(page);
  assert.equal(r.error, 'auth');
  assert.equal(g.calls.filter((c) => c.path.startsWith('/calendar')).length, 0);
  await ctx.close();
});

test('G12 Ngắt kết nối: thu hồi mã trên Google, trạng thái trở về chưa kết nối', async () => {
  const { ctx, page, g } = await setup();
  await page.evaluate(async () => (await import('/js/google/auth.js')).disconnect());
  assert.equal(g.revoked, 1);
  assert.equal(await page.evaluate(() => sessionStorage.getItem('sct.oauth.token')), null);
  assert.equal(await page.evaluate(async () => (await import('/js/google/auth.js')).status().state), 'chua_ket_noi');
  const r = await sync(page);
  assert.equal(r.error, 'auth');
  await ctx.close();
});

for (const [name, opts] of [
  ['Windows 1366×768', { viewport: { width: 1366, height: 768 } }],
  ['iPad 11 inch dọc', { ...devices['iPad Pro 11'] }],
  ['iPad 11 inch ngang', { ...devices['iPad Pro 11 landscape'] }],
  ['iPhone 13', { ...devices['iPhone 13'] }],
]) {
  test(`G13 Hiển thị các trang tích hợp trên ${name}`, async () => {
    const { ctx, page, g } = await setup(opts);
    g.addEvent({ summary: 'Sự kiện Google thử nghiệm', start: { dateTime: tomorrowAt(9) }, end: { dateTime: tomorrowAt(10) } });
    await newMeeting(page, { kind: 'kiem_tra', title: 'Kiểm tra hiện trường thử nghiệm', start: tomorrowAt(14), syncGoogle: true });
    await sync(page);
    const over = [];
    for (const r of ['#/home', '#/calendar', '#/google', '#/google/dash/projects', '#/drive', '#/google/conflicts']) {
      await nav(page, r);
      await page.waitForTimeout(350);
      const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (o > 1) over.push(`${r}: tràn ngang ${o}px`);
    }
    // Lịch: đủ các chế độ xem
    await nav(page, '#/calendar');
    await page.waitForTimeout(300);
    const modes = await page.locator('[data-seg] button').count();
    assert.ok(modes >= 6, 'thiếu chế độ xem lịch');
    for (let i = 0; i < modes; i++) {
      await page.locator('[data-seg] button').nth(i).click();
      await page.waitForTimeout(200);
    }
    assert.deepEqual(over, []);
    assert.deepEqual(page.errors, []);
    await ctx.close();
  });
}
