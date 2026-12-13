// SINH VĂN BẢN DỰ THẢO TỪ GHI CHÉP: biên bản, tổng hợp, báo cáo; xuất .doc (Word mở được), .md, in
import * as store from './store.js';
import { esc, fmtDate, fmtDateTime, fmtTime, download, dayKey } from './util.js';
import { MEETING_KIND, STATUS, DIRECTIVE_KIND, titleOf } from './schema.js';
import { modal, toast } from './ui.js';

const lines = (s) =>
  String(s || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
const bullets = (s) => lines(s).map((l) => '- ' + l.replace(/^[-•*+]\s*/, '').replace(/^(CĐ|KL|NV):\s*/i, ''));
const projText = (r) =>
  (r.projectIds || [])
    .map((id) => store.get(id))
    .filter(Boolean)
    .map((p) => `${p.code} – ${p.name}`)
    .join('; ');

const DRAFT = '(DỰ THẢO – tổng hợp từ ghi chép cá nhân, cần rà soát trước khi sử dụng)';

export function meetingDoc(m, kind) {
  const ds = store.all('directive').filter((d) => d.meetingId === m.id);
  const ts = store.all('task').filter((t) => t.meetingId === m.id);
  const head = [`Thời gian: ${fmtDateTime(m.start)}${m.end ? ' – ' + fmtTime(m.end) : ''}`, m.location && `Địa điểm: ${m.location}`, m.chair && `Chủ trì: ${m.chair}`, m.attendees && `Thành phần: ${m.attendees}`, projText(m) && `Dự án: ${projText(m)}`].filter(Boolean);
  const out = [];
  const sec = (t, body) => body.length && out.push('', `## ${t}`, ...body);
  const dirLines = ds.filter((d) => d.kind !== 'ket_luan' && d.kind !== 'ghi_chu').map((d) => `- ${d.content}${d.by ? ` (${d.by})` : ''}${d.deadline ? ` – hạn ${fmtDate(d.deadline)}` : ''}`);
  const klLines = ds.filter((d) => d.kind === 'ket_luan').map((d) => `- ${d.content}`);
  const taskLines = ts.map((t) => `- ${titleOf(t)}${t.partners ? ` – phối hợp: ${t.partners}` : ''}${t.due ? ` – hạn ${fmtDate(t.due)}` : ''} [${STATUS[t.status]}]`);
  if (kind === 'bien_ban') {
    out.push(`# BIÊN BẢN LÀM VIỆC`, DRAFT, '', `Nội dung: ${m.title || MEETING_KIND[m.kind]}`, ...head);
    sec('I. Nội dung làm việc', bullets(m.agenda || m.notes));
    sec('II. Các vấn đề trao đổi', bullets(m.discussion));
    sec('III. Ý kiến của các bên', bullets(m.opinions));
    sec('IV. Ý kiến chỉ đạo', [...bullets(m.directives), ...dirLines]);
    sec('V. Kết luận', [...bullets(m.conclusions), ...klLines]);
    sec('VI. Nhiệm vụ cần thực hiện', [...bullets(m.followUp), ...taskLines]);
    out.push('', 'Biên bản được lập thành … bản, các bên thống nhất nội dung trên./.');
  } else if (kind === 'tong_hop') {
    out.push(`# TỔNG HỢP NỘI DUNG: ${m.title || MEETING_KIND[m.kind]}`, DRAFT, '', ...head);
    sec('Nội dung ghi chép', lines(m.notes));
    sec('Các vấn đề trao đổi', bullets(m.discussion));
    sec('Ý kiến các bên', bullets(m.opinions));
    sec('Ý kiến chỉ đạo', [...bullets(m.directives), ...dirLines]);
    sec('Kết luận', [...bullets(m.conclusions), ...klLines]);
    sec('Nhiệm vụ', [...bullets(m.followUp), ...taskLines]);
  } else if (kind === 'ket_luan') {
    out.push(`# DANH SÁCH KẾT LUẬN – ${m.title || ''}`, DRAFT, '', ...head);
    sec('Kết luận', [...bullets(m.conclusions), ...klLines]);
    sec('Ý kiến chỉ đạo', [...bullets(m.directives), ...dirLines]);
  } else if (kind === 'nhiem_vu') {
    out.push(`# DANH SÁCH NHIỆM VỤ – ${m.title || ''}`, DRAFT, '', ...head);
    sec('Nhiệm vụ đã tạo trong sổ', taskLines);
    sec('Nhiệm vụ ghi trong biên bản', bullets(m.followUp));
  } else if (kind === 'bao_cao') {
    out.push(`# BÁO CÁO NHANH KẾT QUẢ LÀM VIỆC`, DRAFT, '', `Kính gửi: …`, '', `Thực hiện …, ngày ${fmtDate(m.start)}, ${m.chair ? m.chair + ' chủ trì ' : ''}${(m.title || MEETING_KIND[m.kind]).toLowerCase()}${m.location ? ' tại ' + m.location : ''}. Báo cáo kết quả như sau:`);
    sec('1. Nội dung chính', bullets(m.discussion || m.agenda || m.notes).slice(0, 15));
    sec('2. Kết luận, chỉ đạo', [...bullets(m.conclusions), ...klLines, ...bullets(m.directives), ...dirLines]);
    sec('3. Nhiệm vụ triển khai', [...bullets(m.followUp), ...taskLines]);
    sec('4. Đề xuất, kiến nghị', ['- …']);
  }
  return out.join('\n');
}

/** Markdown đơn giản -> HTML cho Word/in */
export function mdToHtml(md, title = '') {
  const body = md
    .split('\n')
    .map((l) => {
      if (l.startsWith('# ')) return `<h1>${esc(l.slice(2))}</h1>`;
      if (l.startsWith('## ')) return `<h2>${esc(l.slice(3))}</h2>`;
      if (l.startsWith('### ')) return `<h3>${esc(l.slice(4))}</h3>`;
      if (l.startsWith('- ')) return `<p class="li">– ${esc(l.slice(2))}</p>`;
      if (l.startsWith('(DỰ THẢO')) return `<p class="draft">${esc(l)}</p>`;
      return l.trim() ? `<p>${esc(l)}</p>` : '';
    })
    .join('\n');
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
  body{font-family:"Times New Roman",serif;font-size:14pt;line-height:1.5;margin:2cm 2cm 2cm 3cm;color:#000}
  h1{font-size:15pt;text-align:center;text-transform:uppercase;margin:0 0 6pt}h2{font-size:14pt;margin:12pt 0 4pt}h3{font-size:14pt;font-style:italic}
  p{margin:0 0 4pt;text-align:justify}.li{padding-left:1cm;text-indent:-.5cm}.draft{text-align:center;font-style:italic;color:#555}
  </style></head><body>${body}</body></html>`;
}

/** Hộp xem trước văn bản sinh ra, cho phép sửa trước khi sao chép/tải */
export function previewDoc(title, md, filename) {
  const m = modal(title, `<p class="hint-box">Bản dự thảo được tổng hợp tự động từ ghi chép cá nhân. Có thể sửa trực tiếp trước khi sao chép hoặc tải về. Nội dung này <b>không tự lưu thành văn bản chính thức</b>.</p>
    <textarea class="inp area mono" rows="18" data-md>${esc(md)}</textarea>
    <div class="actions"><button class="btn" data-copy>Sao chép</button><button class="btn" data-md-dl>Tải .md</button><button class="btn" data-print>In / PDF</button><button class="btn primary" data-doc>Tải Word (.doc)</button></div>`, { wide: true });
  const ta = m.querySelector('[data-md]');
  m.querySelector('[data-copy]').onclick = async () => {
    try {
      await navigator.clipboard.writeText(ta.value);
      toast('Đã sao chép');
    } catch {
      ta.select();
      document.execCommand('copy');
      toast('Đã sao chép');
    }
  };
  m.querySelector('[data-md-dl]').onclick = () => download(`${filename}.md`, ta.value, 'text/markdown;charset=utf-8');
  m.querySelector('[data-doc]').onclick = () => download(`${filename}.doc`, '﻿' + mdToHtml(ta.value, title), 'application/msword');
  m.querySelector('[data-print]').onclick = () => {
    const w = window.open('', '_blank');
    if (!w) return toast('Trình duyệt chặn cửa sổ in', 'err');
    w.document.write(mdToHtml(ta.value, title));
    w.document.close();
    setTimeout(() => w.print(), 300);
  };
  return m;
}

export const fileSafe = (s) =>
  String(s || 'tai-lieu')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)
    .toLowerCase();

export { DIRECTIVE_KIND, dayKey };
