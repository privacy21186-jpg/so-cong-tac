// TRỢ LÝ AI – chỉ hỗ trợ, phân tích, đề xuất.
// Nguyên tắc: không tự sửa nội dung gốc, không tự tạo/hoàn thành nhiệm vụ, không tự gửi văn bản.
// Mọi kết quả đi vào "bản nháp AI" chờ người dùng XEM LẠI và CHẤP THUẬN.
// Ba chế độ: (1) Trợ lý cục bộ (quy tắc, không gửi dữ liệu đi đâu – mặc định)
//            (2) Sao chép lời nhắc để tự dán vào Claude (người dùng tự kiểm soát dữ liệu gửi đi)
//            (3) Gọi trực tiếp Claude API – TẮT mặc định, chỉ bật khi được phép và đã bật mã hóa để lưu khóa an toàn.
import * as store from '../store.js';
import { esc, fmtDate, dayKey, firstLine, truncate, nowISO } from '../util.js';
import { titleOf, STATUS, PLOG_KIND, MEETING_KIND } from '../schema.js';
import { icon, toast, pickRecord, hrefOf, confirmBox } from '../ui.js';
import { header, section, isOpen } from './common.js';
import { extractItems } from './meetings.js';
import { buildReport, rangeOf } from './journal.js';
import { search } from './search.js';
import { meetingDoc } from '../export.js';

const FUNCS = [
  ['tom_tat', 'Tóm tắt nội dung ghi chép', 'any'],
  ['tong_hop_hop', 'Tổng hợp nội dung cuộc họp', 'meeting'],
  ['phan_loai', 'Phân loại ghi chép trong hộp ghi nhanh', 'none'],
  ['trich_nv', 'Trích xuất nhiệm vụ từ cuộc họp', 'meeting'],
  ['nhac_ton', 'Nhắc các vấn đề chưa được giải quyết', 'none'],
  ['lich_su_da', 'Tổng hợp lịch sử xử lý một dự án', 'project'],
  ['tong_hop_nk', 'Tổng hợp nhật ký công tác tuần này', 'none'],
  ['bao_cao', 'Dự thảo báo cáo công việc cá nhân (tháng)', 'none'],
  ['tham_muu', 'Hỗ trợ soạn ý kiến tham mưu về một dự án', 'project'],
  ['tim_kiem', 'Tìm kiếm thông tin trong sổ', 'query'],
];

// ---------- Ngữ cảnh gửi cho AI ----------
function projectHistory(p) {
  const rel = store
    .all()
    .filter((r) => (r.projectIds || []).includes(p.id))
    .sort((a, b) => (a.date || a.start || a.createdAt).localeCompare(b.date || b.start || b.createdAt));
  const L = [`Dự án: ${p.code} – ${p.name}`, `Chủ đầu tư: ${p.owner || '-'}; Ban QLDA: ${p.board || '-'}; Giai đoạn: ${p.phase || '-'}`, p.assessment ? `Nhận xét cá nhân: ${p.assessment}` : ''];
  for (const r of rel) {
    const d = fmtDate(r.date || r.start || r.createdAt);
    if (r.type === 'plog') L.push(`- ${d} [${PLOG_KIND[r.kind]}${r.resolved ? ', đã giải quyết' : ''}] ${r.content}${r.result ? ' → ' + r.result : ''}`);
    else if (r.type === 'meeting') L.push(`- ${d} [Họp] ${r.title}: ${truncate(r.conclusions || r.notes, 400)}`);
    else if (r.type === 'task') L.push(`- ${d} [Nhiệm vụ – ${STATUS[r.status]}] ${titleOf(r)}${r.due ? ' (hạn ' + fmtDate(r.due) + ')' : ''}`);
    else if (r.type === 'directive') L.push(`- ${d} [Chỉ đạo – ${STATUS[r.status]}] ${r.content}`);
    else if (r.type === 'doc') L.push(`- ${d} [Văn bản] ${titleOf(r)}`);
    else if (r.type === 'insight') L.push(`- ${d} [Nhận xét] ${r.title || ''} ${truncate(r.content, 300)}`);
    else if (r.type === 'note') L.push(`- ${d} [Ghi nhanh] ${truncate(r.text, 300)}`);
  }
  return L.filter(Boolean).join('\n');
}

function recordText(r) {
  if (r.type === 'meeting') return meetingDoc(r, 'tong_hop') + (r.personal ? '' : '');
  return [titleOf(r), r.content, r.text, r.notes, r.result, r.summary].filter(Boolean).join('\n');
}

function openIssues() {
  const L = [];
  for (const r of store.all('plog').filter((x) => !x.resolved && ['van_de', 'vuong_mac', 'kiem_tra', 'tham_muu'].includes(x.kind)))
    L.push(`- [${PLOG_KIND[r.kind]}] ${(store.get(r.projectIds?.[0]) || {}).code || ''} ${firstLine(r.content, 160)} (từ ${fmtDate(r.date)})`);
  for (const r of store.all('directive').filter(isOpen)) L.push(`- [Chỉ đạo – ${STATUS[r.status]}] ${firstLine(r.content, 160)}${r.deadline ? ' – hạn ' + fmtDate(r.deadline) : ''}`);
  for (const r of store.all('task').filter((t) => isOpen(t) && t.due && t.due < dayKey())) L.push(`- [Nhiệm vụ quá hạn] ${titleOf(r)} – hạn ${fmtDate(r.due)}`);
  return L;
}

/** Lời nhắc (prompt) cho Claude – tiếng Việt, nêu rõ giới hạn vai trò */
function buildPrompt(fn, ctx) {
  const rules =
    'Bạn là trợ lý hỗ trợ một trợ lý quản lý dự án đầu tư công. Chỉ phân tích và đề xuất; không khẳng định thay cho kết luận chính thức. Trả lời bằng tiếng Việt, văn phong hành chính quân sự, ngắn gọn, có cấu trúc. Nếu dữ liệu không đủ, nói rõ.';
  const tasks = {
    tom_tat: 'Tóm tắt nội dung sau thành các ý chính (tối đa 10 gạch đầu dòng).',
    tong_hop_hop: 'Tổng hợp cuộc họp sau theo bố cục: Nội dung chính; Ý kiến các bên; Chỉ đạo; Kết luận; Nhiệm vụ (đơn vị, thời hạn).',
    phan_loai: 'Đề xuất phân loại từng ghi chép sau vào: Nhiệm vụ / Ý kiến chỉ đạo / Nhật ký dự án / Nhận xét – kinh nghiệm / Văn bản / Lưu giữ; nêu lý do ngắn.',
    trich_nv: 'Trích xuất danh sách nhiệm vụ từ nội dung cuộc họp: tên nhiệm vụ, đơn vị thực hiện, thời hạn (nếu có).',
    nhac_ton: 'Từ danh sách sau, sắp xếp các vấn đề chưa giải quyết theo mức độ cần ưu tiên và đề xuất việc cần làm tiếp.',
    lich_su_da: 'Tổng hợp lịch sử xử lý dự án theo trình tự thời gian; nêu các vấn đề còn tồn tại và đề xuất theo dõi.',
    tong_hop_nk: 'Tổng hợp nhật ký công tác sau thành báo cáo tuần ngắn gọn.',
    bao_cao: 'Hoàn thiện dự thảo báo cáo công việc cá nhân sau, giữ nguyên số liệu, sửa văn phong.',
    tham_muu: 'Dựa trên lịch sử dự án, dự thảo ý kiến tham mưu: Tình hình; Tồn tại, vướng mắc; Nguyên nhân; Đề xuất, kiến nghị. Đánh dấu các điểm cần kiểm tra lại căn cứ pháp lý.',
    tim_kiem: 'Dựa trên các trích đoạn sổ sau, trả lời câu hỏi và chỉ ra nguồn.',
  };
  return `${rules}\n\nYÊU CẦU: ${tasks[fn]}\n\nDỮ LIỆU:\n${ctx}`;
}

// ---------- Trợ lý cục bộ (không dùng mạng) ----------
function localRun(fn, target, q) {
  switch (fn) {
    case 'tom_tat': {
      const t = recordText(target);
      const sents = t.split(/\n|(?<=[.;])\s+/).map((s) => s.trim()).filter((s) => s.length > 15);
      const score = (s) => (/(chỉ đạo|kết luận|giao|đề nghị|thống nhất|vướng|chậm|hạn|DA-\d+|\d)/i.test(s) ? 2 : 0) + Math.min(s.length / 80, 1);
      return 'Các ý chính (trợ lý cục bộ – chọn câu chứa nội dung quan trọng):\n' + sents.sort((a, b) => score(b) - score(a)).slice(0, 8).map((s) => '- ' + s).join('\n');
    }
    case 'tong_hop_hop':
      return meetingDoc(target, 'tong_hop');
    case 'trich_nv': {
      const items = extractItems(target);
      return items.length ? items.map((i) => `- [${i.type === 'task' ? 'Nhiệm vụ' : i.kind === 'ket_luan' ? 'Kết luận' : 'Chỉ đạo'}] ${i.text}${i.due ? ' – hạn ' + fmtDate(i.due) : ''}`).join('\n') + '\n\n→ Dùng nút "Xử lý sau họp" trong cuộc họp để tạo các mục này (sau khi xác nhận).' : 'Không tìm thấy dòng CĐ:/KL:/NV: hoặc mục Nhiệm vụ.';
    }
    case 'phan_loai': {
      const notes = store.all('note').filter((n) => n.inbox);
      const guess = (t) =>
        /(chỉ đạo|đ\/c|thủ trưởng|kết luận)/i.test(t) ? 'Ý kiến chỉ đạo' : /(phải|cần|làm|soạn|báo cáo|kiểm tra|trước ngày|hạn)/i.test(t) ? 'Nhiệm vụ' : /(DA-\d+)/.test(t) ? 'Nhật ký dự án' : /(kinh nghiệm|bất cập|sai sót|lưu ý)/i.test(t) ? 'Nhận xét – kinh nghiệm' : /(QĐ|CV|TB|số \d+)/.test(t) ? 'Văn bản' : 'Lưu giữ';
      return notes.map((n) => `- "${firstLine(n.text, 80)}" → ${guess(n.text)}`).join('\n') || 'Hộp ghi nhanh trống.';
    }
    case 'nhac_ton':
      return openIssues().join('\n') || 'Không có vấn đề tồn đọng.';
    case 'lich_su_da':
    case 'tham_muu':
      return projectHistory(target);
    case 'tong_hop_nk': {
      const [f, t] = rangeOf('week');
      return buildReport(f, t);
    }
    case 'bao_cao': {
      const [f, t] = rangeOf('month');
      return buildReport(f, t);
    }
    case 'tim_kiem':
      return search(q, { limit: 15 }).map(({ r }) => `- [${fmtDate(r.updatedAt)}] ${titleOf(r)}`).join('\n') || 'Không tìm thấy.';
  }
  return '';
}

function contextFor(fn, target, q) {
  if (['tong_hop_hop', 'trich_nv', 'tom_tat'].includes(fn)) return recordText(target);
  if (['lich_su_da', 'tham_muu'].includes(fn)) return projectHistory(target);
  if (fn === 'phan_loai') return store.all('note').filter((n) => n.inbox).map((n) => '- ' + n.text.replace(/\n/g, ' ')).join('\n');
  if (fn === 'tim_kiem') return `Câu hỏi: ${q}\n` + search(q, { limit: 15 }).map(({ r }) => `[${titleOf(r)}] ${truncate(recordText(r), 600)}`).join('\n');
  return localRun(fn, target, q);
}

// ---------- Gọi Claude API (tắt mặc định) ----------
// Ứng dụng không có bước đóng gói nên gọi HTTP trực tiếp; khóa API chỉ được lưu dạng mã hóa.
async function callClaude(prompt) {
  const s = await store.getSecrets();
  if (!s || !s.claudeKey) throw new Error('Chưa cấu hình khóa Claude API (Cài đặt › Trợ lý AI).');
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': s.claudeKey,
      'anthropic-version': '2026-10-21',
      'anthropic-beta': 'server-side-fallback-2026-07-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: store.getSettings().claudeModel || 'claude-opus-5-5',
      max_tokens: 16000,
      output_config: { effort: 'medium' },
      fallbacks: 'default',
      messages: [{ role: 'user', content: prompt }],
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Claude API lỗi ${res.status}: ${data?.error?.message || ''}`);
  if (data.stop_reason === 'refusal') throw new Error('Claude từ chối yêu cầu này.');
  return (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
}

// ---------- Giao diện ----------
export function aiPage(el) {
  const st = store.getSettings();
  const drafts = store.all('aidraft').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const pend = drafts.filter((d) => d.state === 'cho');
  el.innerHTML = `${header('Trợ lý AI', { sub: 'Hỗ trợ – phân tích – đề xuất. Mọi kết quả phải được xem lại và chấp thuận.' })}
  <p class="hint-box">${icon('lock')} <b>An toàn thông tin:</b> Chế độ mặc định là <b>trợ lý cục bộ</b> – không gửi dữ liệu ra ngoài. Chỉ dùng Claude (sao chép lời nhắc hoặc gọi API) với dữ liệu được phép; <b>không đưa tài liệu mật, thông tin thuộc phạm vi bí mật nhà nước</b> lên dịch vụ AI.
  Trạng thái Claude API: <b>${st.claudeEnabled ? 'ĐANG BẬT' : 'tắt'}</b> (Cài đặt › Trợ lý AI).</p>
  <div class="ai-grid">${FUNCS.map(([k, l, need]) => `<button class="ai-fn" data-fn="${k}" data-need="${need}">${icon('ai')}<span>${l}</span></button>`).join('')}</div>
  ${section('Bản nháp chờ xem xét', pend.map(draftHTML).join('') || '<p class="empty">Không có.</p>', { count: pend.length })}
  ${section('Đã xử lý gần đây', drafts.filter((d) => d.state !== 'cho').slice(0, 10).map(draftHTML).join('') || '<p class="empty">Không có.</p>')}`;
  el.querySelector('.ai-grid').onclick = async (e) => {
    const b = e.target.closest('[data-fn]');
    if (!b) return;
    const fn = b.dataset.fn;
    const need = b.dataset.need;
    let target = null,
      q = '';
    if (need === 'meeting') target = store.get(await pickRecord('meeting'));
    else if (need === 'project') target = store.get(await pickRecord('project'));
    else if (need === 'any') {
      target = store.get(await pickRecord('meeting', { title: 'Chọn cuộc họp cần tóm tắt' }));
    } else if (need === 'query') q = prompt('Bạn muốn tìm/hỏi gì trong sổ?') || '';
    if (need !== 'none' && need !== 'query' && !target) return;
    if (need === 'query' && !q) return;
    runFunction(el, fn, target, q);
  };
  wireDrafts(el);
}

function draftHTML(d) {
  const src = store.get(d.sourceId);
  return `<article class="draft-card ${d.state}" data-id="${d.id}">
    <div class="draft-h"><b>${esc(d.title)}</b><span class="badge">${d.engine === 'claude' ? 'Claude' : d.engine === 'paste' ? 'Claude (dán)' : 'Cục bộ'}</span>
    <span class="badge ${d.state === 'cho' ? 'follow' : d.state === 'duyet' ? 'st-xong' : ''}">${d.state === 'cho' ? 'Chờ xem xét' : d.state === 'duyet' ? 'Đã chấp thuận' : 'Đã bỏ'}</span>
    ${src ? `<a href="${hrefOf(src)}" class="muted">${esc(truncate(titleOf(src), 60))}</a>` : ''}</div>
    ${d.state === 'cho' ? `<textarea class="inp area mono" rows="8" data-out>${esc(d.output)}</textarea>
    <div class="actions"><button class="btn sm ghost" data-reject>Bỏ</button><button class="btn sm" data-copy>Sao chép</button><button class="btn sm primary" data-approve>Chấp thuận – lưu vào sổ</button></div>` : `<div class="pre muted">${esc(truncate(d.output, 300))}</div>`}
  </article>`;
}

function wireDrafts(el) {
  el.querySelectorAll('.draft-card').forEach((card) => {
    const id = card.dataset.id;
    const out = card.querySelector('[data-out]');
    out?.addEventListener('input', () => store.patch(id, { output: out.value }, { quiet: true }));
    card.querySelector('[data-reject]')?.addEventListener('click', () => {
      store.patch(id, { state: 'bo' }, { immediate: true });
      aiPage(el);
    });
    card.querySelector('[data-copy]')?.addEventListener('click', () => navigator.clipboard?.writeText(out.value).then(() => toast('Đã sao chép')));
    card.querySelector('[data-approve]')?.addEventListener('click', async () => {
      const d = store.get(id);
      const src = store.get(d.sourceId);
      // Chấp thuận: lưu thành một ghi chép RIÊNG, gắn nhãn AI; không sửa bản gốc
      const note = store.create('note', {
        text: `[Tổng hợp AI – đã xem xét ${fmtDate(new Date())}] ${d.title}\n${out.value}`,
        inbox: false,
        cat: 'luu_y',
        projectIds: src?.type === 'project' ? [src.id] : [...(src?.projectIds || [])],
        sourceId: d.sourceId,
        aiDraftId: id,
      });
      store.patch(id, { state: 'duyet', approvedAt: nowISO(), savedAs: note.id }, { immediate: true });
      await store.audit('ai-chap-thuan', d.title);
      toast('Đã lưu vào sổ (ghi chép riêng, bản gốc giữ nguyên)');
      aiPage(el);
    });
  });
}

async function runFunction(el, fn, target, q) {
  const label = FUNCS.find((f) => f[0] === fn)[1];
  const st = store.getSettings();
  const ctx = contextFor(fn, target, q);
  const promptText = buildPrompt(fn, ctx);
  const choice = await chooseEngine(st.claudeEnabled, promptText);
  if (!choice) return;
  let output = '',
    engine = 'local';
  try {
    if (choice === 'local') output = localRun(fn, target, q);
    else if (choice === 'paste') {
      output = choice === 'paste' ? await pasteBack() : '';
      engine = 'paste';
      if (!output) return;
    } else {
      if (!(await confirmBox('Nội dung ngữ cảnh sẽ được gửi tới Claude API (Anthropic). Chỉ tiếp tục nếu dữ liệu thuộc phạm vi được phép. Tiếp tục?', { ok: 'Gửi' }))) return;
      toast('Đang gửi tới Claude…');
      output = await callClaude(promptText);
      engine = 'claude';
      await store.audit('ai-goi-claude', label);
    }
  } catch (e) {
    toast(e.message, 'err');
    return;
  }
  store.create('aidraft', { title: label + (target ? ': ' + truncate(titleOf(target), 60) : q ? ': ' + q : ''), output, engine, fn, sourceId: target?.id || '', state: 'cho' });
  aiPage(el);
}

function chooseEngine(apiEnabled, promptText) {
  return new Promise((resolve) => {
    import('../ui.js').then(({ modal }) => {
      let done = false;
      const m = modal('Chọn cách thực hiện', `<div class="stack">
        <button class="btn block" data-e="local">Trợ lý cục bộ (không gửi dữ liệu ra ngoài)</button>
        <button class="btn block" data-e="copy">Sao chép lời nhắc để dán vào Claude (tự kiểm soát nội dung)</button>
        ${apiEnabled ? '<button class="btn block primary" data-e="api">Gửi trực tiếp tới Claude API</button>' : '<p class="muted sm">Gọi trực tiếp Claude API đang tắt.</p>'}
        </div><details><summary class="muted sm">Xem lời nhắc sẽ dùng</summary><pre class="pre mono sm">${esc(promptText.slice(0, 4000))}</pre></details>`, { onClose: () => !done && resolve(null) });
      m.onclick = async (e) => {
        const b = e.target.closest('[data-e]');
        if (!b) return;
        done = true;
        m.close();
        if (b.dataset.e === 'copy') {
          try {
            await navigator.clipboard.writeText(promptText);
            toast('Đã sao chép lời nhắc. Dán vào Claude, rồi dán kết quả trở lại.');
          } catch {
            toast('Không sao chép được – hãy mở "Xem lời nhắc" và sao chép thủ công', 'err');
          }
          resolve('paste');
        } else resolve(b.dataset.e);
      };
    });
  });
}

function pasteBack() {
  return import('../ui.js').then(({ modal }) => new Promise((resolve) => {
    let done = false;
    const m = modal('Dán kết quả từ Claude', `<textarea class="inp area" rows="12" data-v placeholder="Dán câu trả lời của Claude vào đây…"></textarea><div class="actions"><button class="btn" data-close>Hủy</button><button class="btn primary" data-ok>Đưa vào bản nháp chờ xem xét</button></div>`, { onClose: () => !done && resolve('') });
    m.querySelector('[data-ok]').onclick = () => {
      done = true;
      const v = m.querySelector('[data-v]').value;
      m.close();
      resolve(v);
    };
  }));
}
export { MEETING_KIND };
