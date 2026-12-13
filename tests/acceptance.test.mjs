// BỘ KIỂM THỬ NGHIỆM THU – chạy: node --test tests/
// Dùng Chromium (Playwright). Mỗi "thiết bị" là một browser context có kho dữ liệu riêng.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PORT = 8765;
const URL = `http://localhost:${PORT}/`;
let server, browser;
const tmp = mkdtempSync(path.join(tmpdir(), 'sct-test-'));

before(async () => {
  server = spawn(process.execPath, [path.join(ROOT, 'tools/serve.js'), String(PORT)], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 600));
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.kill();
});

async function openApp(ctx, { sample = false } = {}) {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.errors = errors;
  await page.goto(URL + '#/home');
  await page.waitForSelector('#main, .lock');
  await page.waitForTimeout(300);
  const welcome = await page.$('[data-s]');
  if (welcome) {
    if (sample) await welcome.click();
    else await page.click('.modal [data-close]');
    await page.waitForTimeout(300);
  }
  return page;
}
const S = (page, fn, arg) => page.evaluate(async ([src, a]) => (0, eval)(src)(await import('/js/store.js'), a), [fn.toString(), arg]);
const allOf = (page, type) => S(page, (s, t) => s.all(t), type);
/** Làm sập tiến trình hiển thị của trang (giống ứng dụng bị hệ điều hành giết) */
async function crash(ctx, page) {
  const cdp = await ctx.newCDPSession(page);
  const crashed = page.waitForEvent('crash');
  cdp.send('Page.crash').catch(() => {});
  await crashed;
}
const newCtx = (opts = {}) => browser.newContext({ acceptDownloads: true, ...opts });

test('01 Ghi nhanh: tự động lưu, không cần nút lưu', async () => {
  const ctx = await newCtx();
  const page = await openApp(ctx);
  await page.click('[data-fab]');
  await page.waitForSelector('.quick-ta:focus');
  await page.keyboard.type('Hỏi lại Ban QLDA về hồ sơ DA-001 trước thứ Sáu');
  await page.waitForTimeout(600);
  await page.reload();
  await page.waitForSelector('#main');
  const notes = await allOf(page, 'note');
  assert.equal(notes.length, 1);
  assert.equal(notes[0].text, 'Hỏi lại Ban QLDA về hồ sơ DA-001 trước thứ Sáu');
  assert.equal(notes[0].inbox, true);
  assert.deepEqual(page.errors, []);
  await ctx.close();
});

test('02 Nhập nội dung cuộc họp dài (≈30.000 ký tự) và tải lại', async () => {
  const ctx = await newCtx();
  const page = await openApp(ctx);
  await page.click('[data-act="meeting"]');
  await page.waitForSelector('#mt-notes');
  const long = Array.from({ length: 400 }, (_, i) => `Dòng ${i + 1}: Ban QLDA báo cáo tiến độ, khối lượng, vướng mắc mặt bằng và đề xuất xử lý.`).join('\n');
  await page.fill('#mt-notes', long.slice(0, -40));
  await page.focus('#mt-notes');
  await page.keyboard.press('End');
  await page.keyboard.type(long.slice(-40)); // gõ thật phần cuối
  await page.waitForTimeout(600);
  await page.reload();
  await page.waitForSelector('#mt-notes');
  const v = await page.inputValue('#mt-notes');
  assert.equal(v.length, long.length);
  assert.equal(v, long);
  await ctx.close();
});

test('03 Khóa màn hình / chuyển ứng dụng ngay sau khi gõ: dữ liệu được ghi', async () => {
  const ctx = await newCtx();
  const page = await openApp(ctx);
  await page.click('[data-fab]');
  await page.waitForSelector('.quick-ta:focus');
  await page.keyboard.type('Nội dung gõ ngay trước khi khóa màn hình');
  // Giả lập iPad khóa màn hình: trang chuyển sang "hidden" rồi bị hệ điều hành đóng băng/hủy
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(150);
  await crash(ctx, page);
  const page2 = await openApp(ctx);
  const notes = await allOf(page2, 'note');
  assert.equal(notes.length, 1);
  assert.equal(notes[0].text, 'Nội dung gõ ngay trước khi khóa màn hình');
  await ctx.close();
});

test('04 Đóng ứng dụng đột ngột (sập trình duyệt ngay khi đang gõ): phục hồi từ nhật ký ghi tức thời', async () => {
  const ctx = await newCtx();
  const page = await openApp(ctx);
  await page.click('[data-fab]');
  await page.waitForSelector('.quick-ta:focus');
  await page.keyboard.type('Ghi chép quan trọng chưa kịp lưu');
  await crash(ctx, page); // không chờ 250 ms ghi IndexedDB
  const page2 = await openApp(ctx);
  const notes = await allOf(page2, 'note');
  assert.equal(notes.length, 1, 'phải còn ghi chép');
  assert.equal(notes[0].text, 'Ghi chép quan trọng chưa kịp lưu');
  const log = await S(page2, (s) => s.auditLog());
  assert.ok(log.some((a) => a.action === 'phuc-hoi-tu-dong'), 'nội dung phải được phục hồi từ nhật ký ghi tức thời');
  await ctx.close();
});

test('05 Mất Internet khi đang ghi chép: tiếp tục làm việc, mở lại ngoại tuyến', async () => {
  const ctx = await newCtx();
  const page = await openApp(ctx, { sample: true });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 10000 }).catch(() => {});
  await page.reload(); // để service worker kiểm soát trang
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 10000 });
  await ctx.setOffline(true);
  await page.click('[data-fab]');
  await page.waitForSelector('.quick-ta:focus');
  await page.keyboard.type('Ghi khi mất mạng');
  await page.waitForTimeout(500);
  const status = await page.textContent('.side [data-status]');
  assert.match(status, /Ngoại tuyến/);
  await page.reload(); // tải lại khi KHÔNG có mạng – ứng dụng phải mở từ bộ nhớ đệm
  await page.waitForSelector('#main');
  const notes = await allOf(page, 'note');
  assert.ok(notes.some((n) => n.text === 'Ghi khi mất mạng'));
  await page.goto(URL + '#/search?q=ghi khi mat mang');
  await page.waitForTimeout(300);
  assert.match(await page.textContent('#main'), /Ghi khi mất mạng/);
  await ctx.setOffline(false);
  await ctx.close();
});

test('06 Mở lại ứng dụng sau nhiều ngày: dữ liệu còn, việc quá hạn được nhắc, trang nhật ký ngày mới', async () => {
  const ctx = await newCtx();
  const page = await openApp(ctx);
  const due = await page.evaluate(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return d.toISOString().slice(0, 10);
  });
  await S(page, (s, d) => s.create('task', { title: 'Nộp báo cáo quý', due: d, status: 'chua' }) && s.flush(), due);
  await page.waitForTimeout(300);
  await page.close();
  // 20 ngày sau
  const later = Date.now() + 20 * 86400000;
  await ctx.addInitScript(`{ const T=${later}; const D=Date; class F extends D { constructor(...a){ super(...(a.length?a:[T])); } static now(){ return T; } } globalThis.Date=F; }`);
  const p2 = await openApp(ctx);
  const tasks = await allOf(p2, 'task');
  assert.equal(tasks.length, 1);
  await p2.goto(URL + '#/home');
  await p2.waitForTimeout(300);
  assert.match(await p2.textContent('#main'), /Quá hạn 18 ngày/);
  const journals = await allOf(p2, 'journal');
  const today = new Date(later);
  const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  assert.ok(journals.some((j) => j.date === key), 'trang nhật ký ngày mới phải được tạo');
  await ctx.close();
});

async function syncPkg(page) {
  return page.evaluate(async () => (await import('/js/backup.js')).buildPackage('sync'));
}
async function importPkg(page, pkg) {
  return page.evaluate(async (p) => (await import('/js/backup.js')).importSyncPackage(p), pkg);
}

test('07 Sửa cùng một nội dung trên hai thiết bị: không mất dữ liệu, phát hiện xung đột', async () => {
  const A = await newCtx();
  const B = await newCtx();
  const pa = await openApp(A);
  const pb = await openApp(B);
  const id = await S(pa, (s) => s.create('note', { text: 'Bản gốc' }).id);
  await S(pa, (s) => s.flush());
  let r = await importPkg(pb, await syncPkg(pa));
  assert.equal(r.added >= 1, true);
  // Cả hai thiết bị cùng sửa khi chưa đồng bộ
  await S(pa, (s, id) => (s.patch(id, { text: 'Bản gốc – sửa trên iPad' }), s.flush()), id);
  await S(pb, (s, id) => (s.patch(id, { text: 'Bản gốc – sửa trên máy tính' }), s.flush()), id);
  r = await importPkg(pb, await syncPkg(pa));
  assert.equal(r.conflicts, 1, 'phải phát hiện 1 xung đột');
  const onB = await S(pb, (s, id) => s.get(id).text, id);
  assert.equal(onB, 'Bản gốc – sửa trên máy tính', 'không được ghi đè âm thầm bản tại máy');
  const conflicts = await allOf(pb, 'conflict');
  assert.equal(conflicts[0].theirs.text, 'Bản gốc – sửa trên iPad', 'bản của thiết bị kia được giữ lại');
  // Giải quyết bằng "Gộp cả hai" qua giao diện
  await pb.goto(URL + '#/conflicts');
  await pb.click('[data-r="merge"]');
  await pb.waitForTimeout(400);
  const merged = await S(pb, (s, id) => s.get(id).text, id);
  assert.match(merged, /sửa trên máy tính/);
  assert.match(merged, /sửa trên iPad/);
  // Đồng bộ ngược về A: A nhận bản đã gộp (không xung đột nữa)
  r = await importPkg(pa, await syncPkg(pb));
  assert.equal(r.conflicts, 0);
  assert.equal(await S(pa, (s, id) => s.get(id).text, id), merged);
  // Đồng bộ lại lần nữa: ổn định
  r = await importPkg(pb, await syncPkg(pa));
  assert.equal(r.conflicts + r.updated, 0);
  await A.close();
  await B.close();
});

test('08 Tìm kiếm nội dung cũ, không cần gõ dấu', async () => {
  const ctx = await newCtx();
  const page = await openApp(ctx, { sample: true });
  await page.goto(URL + '#/search');
  await page.fill('[data-q]', 'thieu nhan cong');
  await page.waitForTimeout(200);
  const txt = await page.textContent('[data-res]');
  assert.match(txt, /thiếu nhân công phần mái/);
  await page.fill('[data-q]', '125/TB');
  await page.waitForTimeout(200);
  assert.match(await page.textContent('[data-res]'), /Thông báo kết luận giao ban/);
  await page.fill('[data-q]', 'DA-005 mat bang');
  await page.waitForTimeout(200);
  assert.match(await page.textContent('[data-res]'), /mặt bằng/);
  await ctx.close();
});

test('09 Liên kết nội dung với dự án (gõ mã DA-xxx trong ghi chép họp)', async () => {
  const ctx = await newCtx();
  const page = await openApp(ctx, { sample: true });
  await page.click('[data-act="meeting"]');
  await page.waitForSelector('#mt-notes');
  await page.focus('#mt-notes');
  await page.keyboard.type('Làm việc về DA-003, thống nhất hoàn thiện hồ sơ.');
  await page.waitForTimeout(1600);
  const m = (await allOf(page, 'meeting')).find((x) => x.notes.includes('DA-003'));
  const p3 = (await allOf(page, 'project')).find((p) => p.code === 'DA-003');
  assert.ok(m.projectIds.includes(p3.id));
  await page.goto(URL + `#/project/${p3.id}/meetings`);
  await page.waitForTimeout(300);
  assert.match(await page.textContent('.tab-body'), /Cuộc họp|DA-003|chưa đặt tên/);
  await ctx.close();
});

test('10 Chuyển nội dung họp thành nhiệm vụ / chỉ đạo (có xác nhận)', async () => {
  const ctx = await newCtx();
  const page = await openApp(ctx, { sample: true });
  await page.click('[data-act="meeting"]');
  await page.waitForSelector('#mt-notes');
  await page.fill('#mt-notes', 'Trao đổi chung\nNV: Ban QLDA 2 bổ sung hồ sơ DA-002 trước ngày 25/12\nCĐ: Rà soát lại dự toán\nKL: Thống nhất tiến độ');
  await page.dispatchEvent('#mt-notes', 'input');
  await page.waitForTimeout(400);
  const before = (await allOf(page, 'task')).length;
  await page.click('[data-process]');
  await page.waitForSelector('.ex-item');
  assert.equal(await page.locator('.ex-item').count(), 3);
  await page.click('[data-create]');
  await page.waitForTimeout(400);
  const tasks = await allOf(page, 'task');
  assert.equal(tasks.length, before + 1);
  const t = tasks.find((x) => x.title.includes('trước ngày 25/12'));
  assert.ok(t.meetingId);
  assert.match(t.due, /-12-25$/);
  const ds = await allOf(page, 'directive');
  assert.ok(ds.some((d) => d.kind === 'ket_luan' && d.content === 'Thống nhất tiến độ'));
  // Chạy lại không tạo trùng
  await page.click('[data-process]');
  await page.waitForSelector('.ex-item');
  assert.equal(await page.locator('.ex-item.done').count(), 3);
  await ctx.close();
});

test('11 Xuất nhật ký công tác / báo cáo theo kỳ (Word .doc)', async () => {
  const ctx = await newCtx();
  const page = await openApp(ctx, { sample: true });
  await page.goto(URL + '#/journal');
  await page.waitForSelector('[data-f="done"]');
  await page.fill('[data-f="done"]', 'Kiểm tra hồ sơ quyết toán DA-004');
  await page.dispatchEvent('[data-f="done"]', 'input');
  await page.goto(URL + '#/report');
  await page.click('[data-seg] [data-v="month"]');
  await page.click('[data-export]');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-doc]')]);
  const file = path.join(tmp, 'bao-cao.doc');
  await dl.saveAs(file);
  const html = readFileSync(file, 'utf8');
  assert.match(html, /BÁO CÁO KẾT QUẢ CÔNG TÁC CÁ NHÂN/);
  assert.match(html, /Kiểm tra hồ sơ quyết toán DA-004/);
  assert.match(html, /DỰ THẢO/);
  await ctx.close();
});

let backupFile;
test('12 Sao lưu toàn bộ dữ liệu (xuất tệp, có mã kiểm tra)', async () => {
  const ctx = await newCtx();
  const page = await openApp(ctx, { sample: true });
  await page.goto(URL + '#/settings');
  await page.click('[data-export]');
  await page.waitForSelector('.modal input');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('.modal button.primary')]);
  backupFile = path.join(tmp, 'sao-luu.json');
  await dl.saveAs(backupFile);
  const pkg = JSON.parse(readFileSync(backupFile, 'utf8'));
  const n = (await S(page, (s) => s.allRaw().length));
  assert.equal(pkg.format, 'so-cong-tac-ca-nhan');
  assert.equal(pkg.records.length, n);
  assert.equal(pkg.checksum.length, 64);
  await ctx.close();
});

test('13 Phục hồi dữ liệu từ bản sao lưu trên thiết bị mới; tệp hỏng bị từ chối', async () => {
  const ctx = await newCtx();
  const page = await openApp(ctx);
  await page.goto(URL + '#/settings');
  await page.setInputFiles('[data-restore-file]', backupFile);
  await page.click('[data-m="replace"]');
  await page.waitForTimeout(800);
  const pkg = JSON.parse(readFileSync(backupFile, 'utf8'));
  const raw = await S(page, (s) => s.allRaw());
  assert.equal(raw.length, pkg.records.length);
  assert.ok(raw.some((r) => r.type === 'project' && r.code === 'DA-001'));
  // Tải lại để chắc chắn đã ghi xuống đĩa
  await page.reload();
  await page.waitForSelector('#main');
  assert.equal((await S(page, (s) => s.allRaw())).length, pkg.records.length);
  // Tệp bị sửa -> từ chối
  pkg.records[0].text = 'bị sửa trái phép';
  const bad = path.join(tmp, 'hong.json');
  writeFileSync(bad, JSON.stringify(pkg));
  await page.goto(URL + '#/settings');
  await page.setInputFiles('[data-restore-file]', bad);
  await page.waitForSelector('.toast.err');
  assert.match(await page.textContent('.toast.err'), /không khớp/);
  await ctx.close();
});

test('13b Mã hóa: dữ liệu trên đĩa không đọc được, khóa/mở bằng mật khẩu, sao lưu mã hóa phục hồi được', async () => {
  const ctx = await newCtx();
  const page = await openApp(ctx, { sample: true });
  await page.evaluate(async () => {
    const s = await import('/js/store.js');
    await s.enableEncryption('MatKhau#2026');
  });
  const raw = await page.evaluate(
    () =>
      new Promise((res) => {
        const r = indexedDB.open('so-cong-tac');
        r.onsuccess = () => {
          const q = r.result.transaction('records').objectStore('records').getAll();
          q.onsuccess = () => res(JSON.stringify(q.result));
        };
      })
  );
  assert.doesNotMatch(raw, /Xây dựng nhà làm việc/, 'không có bản rõ trên đĩa');
  assert.match(raw, /"enc"/);
  await page.reload();
  await page.waitForSelector('.lock-box');
  await page.fill('[name=pw]', 'sai-mat-khau');
  await page.click('.lock-box button');
  await page.waitForSelector('[data-err]:not(:empty)');
  await page.fill('[name=pw]', 'MatKhau#2026');
  await page.click('.lock-box button');
  await page.waitForSelector('#main');
  assert.ok((await allOf(page, 'project')).length >= 5);
  // Xuất sao lưu có mật khẩu, phục hồi trên thiết bị khác
  await page.goto(URL + '#/settings');
  await page.click('[data-export]');
  await page.fill('.modal input', 'TepSaoLuu!1');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('.modal button.primary')]);
  const f = path.join(tmp, 'ma-hoa.json');
  await dl.saveAs(f);
  assert.doesNotMatch(readFileSync(f, 'utf8'), /Xây dựng nhà làm việc/);
  const ctx2 = await newCtx();
  const p2 = await openApp(ctx2);
  await p2.goto(URL + '#/settings');
  await p2.setInputFiles('[data-restore-file]', f);
  await p2.fill('.modal input', 'TepSaoLuu!1');
  await p2.click('.modal button.primary');
  await p2.click('[data-m="merge"]');
  await p2.waitForTimeout(800);
  assert.ok((await allOf(p2, 'project')).some((p) => p.code === 'DA-001'));
  await ctx.close();
  await ctx2.close();
});

const VIEWS = ['home', 'projects', 'meetings', 'briefings', 'inbox', 'docs', 'insights', 'journal', 'tasks', 'search', 'ai', 'settings'];
async function screenCheck(ctxOpts, name) {
  const ctx = await newCtx(ctxOpts);
  const page = await openApp(ctx, { sample: true });
  for (const v of VIEWS) {
    await page.goto(URL + '#/' + v);
    await page.waitForTimeout(150);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 2, `${name}/${v}: tràn ngang ${overflow}px`);
  }
  // Ghi nhanh luôn sẵn sàng
  assert.ok(await page.isVisible('[data-fab]'));
  await page.goto(URL + '#/home');
  await page.screenshot({ path: path.join(ROOT, 'docs', 'anh', `${name}.png`) });
  assert.deepEqual(page.errors, []);
  await ctx.close();
}
test('14 Windows (màn hình 1366×768)', () => screenCheck({ viewport: { width: 1366, height: 768 } }, 'windows'));
test('15 iPad 11 inch (ngang và dọc, mô phỏng)', async () => {
  await screenCheck({ ...devices['iPad Pro 11 landscape'] }, 'ipad-ngang');
  await screenCheck({ ...devices['iPad Pro 11'] }, 'ipad-doc');
});
test('16 iPhone (mô phỏng)', () => screenCheck({ ...devices['iPhone 13'] }, 'iphone'));
