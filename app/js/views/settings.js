// CÀI ĐẶT – SAO LƯU – ĐỒNG BỘ – BẢO MẬT – THÙNG RÁC – XUNG ĐỘT – NHẬT KÝ THAO TÁC
import * as store from '../store.js';
import * as bk from '../backup.js';
import { esc, fmtDateTime, truncate } from '../util.js';
import { TYPES, titleOf } from '../schema.js';
import { icon, toast, confirmBox, promptBox, modal, hrefOf } from '../ui.js';
import { header, section } from './common.js';
import { APP_VERSION } from '../version.js';

const askPw = () => promptBox('Tệp được mã hóa', { label: 'Mật khẩu tệp', type: 'password' });

export async function settingsPage(el) {
  const st = store.getSettings();
  const est = navigator.storage?.estimate ? await navigator.storage.estimate() : null;
  const persisted = navigator.storage?.persisted ? await navigator.storage.persisted() : false;
  const lastBackup = await store.getMeta('lastBackup');
  const lastSync = await store.getMeta('lastSync');
  const backups = await store.listBackups();
  const syncDir = bk.folderSyncSupported() ? await bk.folderName('syncDir') : '';
  const backupDir = bk.folderSyncSupported() ? await bk.folderName('backupDir') : '';
  const enc = store.isEncrypted();
  const n = store.all().length;
  const changedSinceSync = store.allRaw().filter((r) => !r.localOnly && (!lastSync || r.updatedAt > lastSync)).length;

  el.innerHTML = `${header('Cài đặt – Sao lưu – Bảo mật', { sub: `Phiên bản ${APP_VERSION} · Thiết bị: ${esc(store.getDeviceId())}` })}
  ${section('Tình trạng lưu trữ', `<dl class="kv">
    <dt>Số bản ghi</dt><dd>${n} (cả thùng rác: ${store.allRaw().length})</dd>
    <dt>Dung lượng đã dùng</dt><dd>${est ? (est.usage / 1048576).toFixed(1) + ' MB / hạn mức ' + (est.quota / 1073741824).toFixed(1) + ' GB' : 'không rõ'}</dd>
    <dt>Lưu trữ bền vững</dt><dd>${persisted ? '<span class="ok">Đã được trình duyệt bảo đảm (không tự xóa)</span>' : `<span class="warn-t">Chưa bảo đảm</span> <button class="btn sm" data-persist>Yêu cầu lưu trữ bền vững</button>`}</dd>
    <dt>Sao lưu gần nhất</dt><dd>${lastBackup ? fmtDateTime(lastBackup.at) : '<span class="warn-t">Chưa có</span>'}</dd>
    <dt>Đồng bộ gần nhất</dt><dd>${lastSync ? fmtDateTime(lastSync) : 'Chưa đồng bộ'} · ${changedSinceSync} thay đổi chưa đồng bộ</dd>
    <dt>Mã hóa dữ liệu</dt><dd>${enc ? '<span class="ok">Đang bật (AES-256-GCM)</span>' : '<span class="warn-t">Chưa bật</span>'}</dd></dl>
    <p class="muted sm">Trên iPad/iPhone: hãy cài ứng dụng lên Màn hình chính (Safari › Chia sẻ › Thêm vào MH chính). Safari có thể xóa dữ liệu của trang web không được cài đặt nếu không mở trong 7 ngày.</p>`)}

  ${section('Kết nối Google (Dashboard, Drive, Calendar)', `<p class="muted">${esc((st.google || {}).clientId ? 'Đã cấu hình' : 'Chưa cấu hình')} · Dữ liệu chính thức chỉ đọc; lịch đồng bộ hai chiều có kiểm soát.</p><a class="btn" href="#/google">${icon('google')} Mở trang Kết nối Google</a>`)}

  ${section('Sao lưu và phục hồi', `
    <div class="btn-row"><button class="btn primary" data-backup>${icon('export')} Sao lưu ngay (trong máy)</button>
    <button class="btn" data-export>Xuất tệp sao lưu…</button>
    <label class="btn">Phục hồi từ tệp…<input type="file" accept=".json,application/json" data-restore-file hidden></label></div>
    <div class="field inline-f"><label class="lbl">Sao lưu tự động mỗi
      <select class="inp sm" data-set="autoBackupHours">${[6, 12, 24, 48].map((h) => `<option value="${h}" ${Number(st.autoBackupHours || 24) === h ? 'selected' : ''}>${h} giờ</option>`).join('')}</select></label>
      ${bk.folderSyncSupported() ? `<button class="btn sm" data-backupdir>Thư mục sao lưu ngoài: ${backupDir ? esc(backupDir) : 'chưa chọn'}</button>` : ''}</div>
    <h3 class="h3">Lịch sử sao lưu (${backups.length})</h3>
    <div class="list">${backups
      .map((b) => `<div class="row static"><div class="row-main"><span class="row-t">${fmtDateTime(b.createdAt)} – ${{ auto: 'Tự động', manual: 'Thủ công', 'pre-restore': 'Bản an toàn trước phục hồi' }[b.kind] || b.kind}</span>
        <span class="row-x">${b.count} bản ghi · ${(b.size / 1024).toFixed(0)} KB · SHA-256 ${esc((b.checksum || '').slice(0, 12))}…</span></div>
        <div class="row-m"><button class="btn sm" data-bdl="${b.id}">Tải về</button><button class="btn sm" data-bverify="${b.id}">Kiểm tra</button><button class="btn sm" data-brestore="${b.id}">Phục hồi</button></div></div>`)
      .join('') || '<p class="empty">Chưa có bản sao lưu.</p>'}</div>`)}

  ${section('Đồng bộ giữa các thiết bị', `
    <p class="muted">Mỗi bản ghi mang "phiên bản" theo từng thiết bị. Khi hợp nhất, bản mới hơn được nhận; nếu hai thiết bị cùng sửa một nội dung, <b>cả hai bản được giữ</b> và ghi vào mục <a href="#/conflicts">Xung đột</a> để bạn quyết định – không có ghi đè âm thầm.</p>
    <div class="btn-row"><button class="btn" data-sync-export>Xuất gói đồng bộ</button>
    <label class="btn">Nhập gói đồng bộ…<input type="file" accept=".json,application/json" data-sync-file hidden multiple></label>
    <button class="btn" data-syncpw>${bk.hasSyncPassword() ? 'Đã đặt mật khẩu gói đồng bộ (phiên này)' : 'Đặt mật khẩu mã hóa gói đồng bộ'}</button></div>
    ${
      bk.folderSyncSupported()
        ? `<div class="btn-row"><button class="btn" data-syncdir>Thư mục đồng bộ: ${syncDir ? esc(syncDir) : 'chưa chọn'}</button>${syncDir ? `<button class="btn primary" data-syncnow>Đồng bộ ngay</button>` : ''}
          <label class="check"><input type="checkbox" data-set-check="autoFolderSync" ${st.autoFolderSync ? 'checked' : ''}> Tự động đồng bộ thư mục mỗi 5 phút</label></div>
          <p class="muted sm">Chọn thư mục OneDrive/Google Drive trên máy Windows; trên iPad dùng "Nhập gói đồng bộ" từ ứng dụng Tệp.</p>`
        : '<p class="muted sm">Thiết bị này không hỗ trợ đồng bộ tự động qua thư mục (iPad/iPhone/Safari). Dùng Xuất/Nhập gói đồng bộ qua ứng dụng Tệp (iCloud Drive, OneDrive, Google Drive).</p>'
    }`)}

  ${section('Bảo mật', `
    <p class="muted">Mật khẩu ứng dụng vừa dùng để <b>khóa ứng dụng</b> vừa làm khóa <b>mã hóa dữ liệu lưu trữ</b> (PBKDF2 310.000 vòng → AES-256-GCM). Không lưu mật khẩu; <b>quên mật khẩu sẽ không thể đọc dữ liệu</b> – hãy giữ tệp sao lưu và ghi nhớ mật khẩu.</p>
    <div class="btn-row">${
      enc
        ? `<button class="btn" data-lock>${icon('lock')} Khóa ngay</button><button class="btn" data-chpw>Đổi mật khẩu</button><button class="btn ghost danger" data-noenc>Tắt mã hóa</button>`
        : `<button class="btn primary" data-enc>${icon('lock')} Đặt mật khẩu và bật mã hóa</button>`
    }</div>
    ${enc ? `<label class="lbl">Tự khóa khi không dùng <select class="inp sm" data-set="autoLockMin">${[0, 5, 15, 30, 60].map((m) => `<option value="${m}" ${Number(st.autoLockMin ?? 15) === m ? 'selected' : ''}>${m ? m + ' phút' : 'Không tự khóa'}</option>`).join('')}</select></label>` : ''}`)}

  ${section('Trợ lý AI – Claude', `
    <p class="muted">Mặc định tắt. Khi bật, khóa API được lưu <b>mã hóa</b> (yêu cầu đã bật mật khẩu). Mỗi lần gửi đều phải xác nhận. Không gửi tài liệu mật.</p>
    ${
      enc
        ? `<label class="check"><input type="checkbox" data-set-check="claudeEnabled" ${st.claudeEnabled ? 'checked' : ''}> Cho phép gọi trực tiếp Claude API</label>
         <div class="btn-row"><button class="btn" data-claudekey>Nhập/đổi khóa API</button>
         <label class="lbl inline">Mô hình <input class="inp sm" data-set="claudeModel" value="${esc(st.claudeModel || 'claude-opus-5-5')}"></label></div>`
        : '<p class="warn-t">Cần bật mật khẩu/mã hóa trước khi cấu hình khóa API.</p>'
    }`)}

  ${section('Thùng rác', trashHTML(), { count: store.allRaw().filter((r) => r.deleted && !r.purged && r.type !== 'conflict' && r.type !== 'aidraft').length })}
  ${section('Nhật ký thao tác quan trọng', '<div data-audit class="audit muted sm">Đang tải…</div>')}
  ${section('Dữ liệu', `<div class="btn-row"><button class="btn" data-sample-force>Nạp thêm dữ liệu mẫu</button><button class="btn ghost danger" data-wipe>Xóa toàn bộ dữ liệu…</button></div>`)}`;

  wire(el);
  const log = await store.auditLog();
  el.querySelector('[data-audit]').innerHTML = log.slice(0, 80).map((a) => `<div>${fmtDateTime(a.ts)} · <b>${esc(a.action)}</b> ${esc(truncate(a.detail, 120))}</div>`).join('') || 'Chưa có.';
}

function trashHTML() {
  const items = store.allRaw().filter((r) => r.deleted && !r.purged && !['conflict', 'aidraft'].includes(r.type)).sort((a, b) => (b.deletedAt || '').localeCompare(a.deletedAt || ''));
  return items.length
    ? `<div class="list">${items
        .map((r) => `<div class="row static"><div class="row-main"><span class="type">${esc(TYPES[r.type])}</span><span class="row-t">${esc(truncate(titleOf(r), 100))}</span><span class="row-x">Xóa lúc ${fmtDateTime(r.deletedAt)}</span></div>
      <div class="row-m"><button class="btn sm" data-trestore="${r.id}">Khôi phục</button><button class="btn sm ghost danger" data-tpurge="${r.id}">Xóa vĩnh viễn</button></div></div>`)
        .join('')}</div>`
    : '<p class="empty">Thùng rác trống.</p>';
}

function wire(el) {
  const $ = (s) => el.querySelector(s);
  const reload = () => settingsPage(el);
  $('[data-persist]')?.addEventListener('click', async () => {
    const ok = await navigator.storage.persist();
    toast(ok ? 'Đã được bảo đảm lưu trữ bền vững' : 'Trình duyệt chưa cho phép – hãy cài ứng dụng lên Màn hình chính', ok ? '' : 'err');
    reload();
  });
  el.querySelectorAll('[data-set]').forEach((s) => s.addEventListener('change', () => store.setSettings({ [s.dataset.set]: s.value })));
  el.querySelectorAll('[data-set-check]').forEach((s) =>
    s.addEventListener('change', async () => {
      await store.setSettings({ [s.dataset.setCheck]: s.checked });
      await store.audit('cai-dat', `${s.dataset.setCheck}=${s.checked}`);
    })
  );
  $('[data-backup]').onclick = async () => {
    const b = await bk.createBackup('manual');
    toast(`Đã sao lưu ${b.count} bản ghi`);
    reload();
  };
  $('[data-export]').onclick = async () => {
    const pw = await promptBox('Xuất tệp sao lưu', { label: 'Mật khẩu mã hóa tệp (để trống nếu không mã hóa – không khuyến nghị khi chuyển qua mạng)', type: 'password', ok: 'Xuất tệp' });
    if (pw === null) return;
    const n = await bk.exportFile(pw);
    toast(`Đã xuất ${n} bản ghi`);
  };
  $('[data-restore-file]').onchange = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const pkg = await bk.readFile(f, askPw);
      await restoreFlow(pkg);
      reload();
    } catch (err) {
      toast(err.message, 'err');
    }
  };
  el.querySelectorAll('[data-brestore]').forEach((b) =>
    b.addEventListener('click', async () => {
      const pkg = await store.loadBackup(b.dataset.brestore);
      await restoreFlow(pkg);
      reload();
    })
  );
  el.querySelectorAll('[data-bverify]').forEach((b) =>
    b.addEventListener('click', async () => {
      try {
        const pkg = await store.loadBackup(b.dataset.bverify);
        await bk.verifyPackage(pkg);
        toast(`Bản sao lưu hợp lệ: ${pkg.records.length} bản ghi, mã kiểm tra khớp`);
      } catch (err) {
        toast(err.message, 'err');
      }
    })
  );
  el.querySelectorAll('[data-bdl]').forEach((b) =>
    b.addEventListener('click', async () => {
      const pkg = await store.loadBackup(b.dataset.bdl);
      const { download } = await import('../util.js');
      download(`so-cong-tac_sao-luu_${pkg.createdAt.slice(0, 16).replace(/[:T]/g, '-')}.json`, JSON.stringify(pkg));
    })
  );
  $('[data-backupdir]')?.addEventListener('click', async () => {
    try {
      await bk.chooseFolder('backupDir');
      reload();
    } catch {
      /* hủy */
    }
  });
  $('[data-sync-export]').onclick = async () => {
    await bk.exportSyncFile(bk.hasSyncPassword() ? await promptBox('Mật khẩu gói đồng bộ', { type: 'password', label: 'Nhập lại mật khẩu gói đồng bộ' }) : '');
    toast('Đã xuất gói đồng bộ');
  };
  $('[data-sync-file]').onchange = async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    for (const f of files) {
      try {
        const pkg = await bk.readFile(f, askPw);
        const r = await bk.importSyncPackage(pkg);
        toast(`Hợp nhất từ ${pkg.device}: +${r.added} mới, ${r.updated} cập nhật, ${r.conflicts} xung đột`, r.conflicts ? 'err' : '');
      } catch (err) {
        toast(err.message, 'err');
      }
    }
    reload();
  };
  $('[data-syncpw]').onclick = async () => {
    const pw = await promptBox('Mật khẩu gói đồng bộ', { label: 'Dùng cùng một mật khẩu trên mọi thiết bị. Chỉ giữ trong phiên làm việc, không lưu.', type: 'password' });
    if (pw !== null) {
      bk.setSyncPassword(pw);
      reload();
    }
  };
  $('[data-syncdir]')?.addEventListener('click', async () => {
    try {
      await bk.chooseFolder('syncDir');
      reload();
    } catch {
      /* hủy */
    }
  });
  $('[data-syncnow]')?.addEventListener('click', async () => {
    try {
      const r = await bk.syncFolder(true);
      toast(`Đồng bộ xong: ${r.files} gói, +${r.added} mới, ${r.updated} cập nhật, ${r.conflicts} xung đột`);
      reload();
    } catch (err) {
      toast(err.message, 'err');
    }
  });
  $('[data-enc]')?.addEventListener('click', async () => {
    const p1 = await promptBox('Đặt mật khẩu ứng dụng', { label: 'Mật khẩu (tối thiểu 8 ký tự)', type: 'password' });
    if (!p1) return;
    if (p1.length < 8) return toast('Mật khẩu quá ngắn', 'err');
    const p2 = await promptBox('Xác nhận mật khẩu', { label: 'Nhập lại mật khẩu', type: 'password' });
    if (p1 !== p2) return toast('Hai lần nhập không khớp', 'err');
    toast('Đang mã hóa dữ liệu…');
    await bk.createBackup('pre-restore', 'Bản an toàn trước khi bật mã hóa');
    await store.enableEncryption(p1);
    toast('Đã bật mã hóa dữ liệu');
    reload();
  });
  $('[data-chpw]')?.addEventListener('click', async () => {
    const o = await promptBox('Đổi mật khẩu', { label: 'Mật khẩu hiện tại', type: 'password' });
    if (!o) return;
    const nw = await promptBox('Đổi mật khẩu', { label: 'Mật khẩu mới (tối thiểu 8 ký tự)', type: 'password' });
    if (!nw || nw.length < 8) return toast('Mật khẩu mới không hợp lệ', 'err');
    toast((await store.changePassword(o, nw)) ? 'Đã đổi mật khẩu' : 'Mật khẩu hiện tại không đúng', '');
  });
  $('[data-noenc]')?.addEventListener('click', async () => {
    const o = await promptBox('Tắt mã hóa', { label: 'Nhập mật khẩu hiện tại để xác nhận', type: 'password' });
    if (!o) return;
    if (await store.disableEncryption(o)) {
      await store.setSettings({ claudeEnabled: false });
      toast('Đã tắt mã hóa');
      reload();
    } else toast('Mật khẩu không đúng', 'err');
  });
  $('[data-lock]')?.addEventListener('click', () => store.lock());
  $('[data-claudekey]')?.addEventListener('click', async () => {
    const k = await promptBox('Khóa Claude API', { label: 'Khóa API (bắt đầu bằng sk-ant-…). Được lưu mã hóa.', type: 'password' });
    if (!k) return;
    const s = (await store.getSecrets()) || {};
    await store.setSecrets({ ...s, claudeKey: k.trim() });
    await store.audit('cai-dat', 'Cập nhật khóa Claude API');
    toast('Đã lưu khóa (mã hóa)');
  });
  el.querySelectorAll('[data-trestore]').forEach((b) =>
    b.addEventListener('click', () => {
      store.restore(b.dataset.trestore);
      toast('Đã khôi phục');
      reload();
    })
  );
  el.querySelectorAll('[data-tpurge]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (await confirmBox('Xóa vĩnh viễn nội dung này? Không thể khôi phục (trừ khi có bản sao lưu).', { ok: 'Xóa vĩnh viễn', danger: true })) {
        await store.purge(b.dataset.tpurge);
        reload();
      }
    })
  );
  $('[data-sample]')?.addEventListener('click', loadSample);
  $('[data-sample-force]')?.addEventListener('click', loadSample);
  $('[data-wipe]').onclick = async () => {
    const v = await promptBox('Xóa toàn bộ dữ liệu', { label: 'Một bản sao lưu an toàn sẽ được tạo trước. Gõ XOA TOAN BO để xác nhận.' });
    if (v !== 'XOA TOAN BO') return;
    await bk.createBackup('pre-restore', 'Bản an toàn trước khi xóa toàn bộ');
    await store.replaceAllRecords([]);
    await store.audit('xoa-toan-bo', 'Xóa toàn bộ dữ liệu (đã sao lưu trước)');
    toast('Đã xóa toàn bộ. Bản an toàn nằm trong Lịch sử sao lưu.');
    reload();
  };
}

async function loadSample() {
  const { loadSampleData } = await import('../sample.js');
  const n = loadSampleData();
  await store.flush();
  toast(`Đã nạp ${n} bản ghi mẫu`);
  location.hash = '#/home';
}

async function restoreFlow(pkg) {
  return new Promise((resolve) => {
    const m = modal('Phục hồi dữ liệu', `<p>Bản sao lưu lúc <b>${fmtDateTime(pkg.createdAt)}</b> từ thiết bị ${esc(pkg.device)} – <b>${pkg.records.length}</b> bản ghi (mã kiểm tra hợp lệ).</p>
      <div class="stack"><button class="btn block" data-m="merge"><b>Hợp nhất</b> – thêm nội dung còn thiếu, giữ mọi thay đổi hiện có (an toàn)</button>
      <button class="btn block danger" data-m="replace"><b>Thay toàn bộ</b> – đưa sổ về đúng trạng thái bản sao lưu (tự tạo bản an toàn trước)</button></div>`, { onClose: () => resolve() });
    m.onclick = async (e) => {
      const b = e.target.closest('[data-m]');
      if (!b) return;
      m.close();
      try {
        const r = await bk.restorePackage(pkg, b.dataset.m);
        toast(b.dataset.m === 'merge' ? `Hợp nhất: +${r.added} mới, ${r.updated} cập nhật, ${r.conflicts} xung đột` : `Đã phục hồi ${r.restored} bản ghi`);
      } catch (err) {
        toast(err.message, 'err');
      }
      resolve();
    };
  });
}

// ---------- Xung đột đồng bộ ----------
export function conflictsPage(el) {
  const cs = store.all('conflict');
  const diffFields = (a, b) => Object.keys({ ...a, ...b }).filter((k) => !['vv', 'updatedAt', 'createdAt', '_conflict', 'id', 'type'].includes(k) && JSON.stringify(a[k] ?? '') !== JSON.stringify(b[k] ?? ''));
  el.innerHTML = `${header('Xung đột đồng bộ', { sub: 'Cùng một nội dung đã được sửa trên hai thiết bị. Chọn cách xử lý cho từng mục.' })}
  ${
    cs
      .map((c) => {
        const cur = store.get(c.recordId) || c.mine;
        const fs = diffFields(cur, c.theirs);
        return `<article class="card conflict" data-id="${c.id}"><div class="card-h"><h2><a href="${hrefOf(cur)}">${esc(TYPES[c.recordType])}: ${esc(truncate(titleOf(cur), 80))}</a></h2><span class="muted sm">Phát hiện ${fmtDateTime(c.detectedAt)}</span></div>
        <table class="diff"><thead><tr><th>Trường</th><th>Bản trên máy này</th><th>Bản từ thiết bị khác</th></tr></thead><tbody>${fs
          .map((f) => `<tr><td>${esc(f)}</td><td class="pre">${esc(truncate(JSON.stringify(cur[f] ?? '').replace(/^"|"$/g, '').replace(/\\n/g, '\n'), 800))}</td><td class="pre">${esc(truncate(JSON.stringify(c.theirs[f] ?? '').replace(/^"|"$/g, '').replace(/\\n/g, '\n'), 800))}</td></tr>`)
          .join('')}</tbody></table>
        <div class="actions"><button class="btn" data-r="mine">Giữ bản trên máy này</button><button class="btn" data-r="theirs">Dùng bản thiết bị khác</button><button class="btn primary" data-r="merge">Gộp cả hai</button></div></article>`;
      })
      .join('') || '<p class="empty">Không có xung đột.</p>'
  }`;
  el.querySelectorAll('.conflict').forEach((card) =>
    card.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-r]');
      if (!b) return;
      await store.resolveConflict(card.dataset.id, b.dataset.r);
      toast('Đã xử lý xung đột');
      conflictsPage(el);
    })
  );
}
