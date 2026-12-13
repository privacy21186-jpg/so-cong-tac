# 1. Kiến trúc phần mềm – Sổ công tác điện tử cá nhân

## 1.1. Lựa chọn công nghệ và lý do

| Quyết định | Lựa chọn | Lý do |
|---|---|---|
| Mô hình | **PWA** (ứng dụng web cài đặt được) | Một mã nguồn chạy trên Windows, iPad, iPhone; cài lên màn hình chính; chạy ngoại tuyến. |
| Ngôn ngữ | HTML + CSS + JavaScript chuẩn (ES modules), **không framework, không bước build, không thư viện ngoài** | Không bị "lỗi thời phụ thuộc" sau vài năm; chỉ cần một máy chủ web tĩnh; ai biết JavaScript cũng bảo trì được. |
| Kho dữ liệu | **IndexedDB** trên từng thiết bị | Có sẵn trong mọi trình duyệt, dung lượng lớn, giao dịch an toàn. Lớp `db.js` tách riêng để có thể thay thế. |
| Chống mất chữ | **Nhật ký ghi tức thời** (localStorage, ghi đồng bộ ở từng lần gõ) + ghi IndexedDB sau 250 ms + ghi ngay khi ẩn ứng dụng | Khắc phục lỗi "mất dữ liệu khi khóa màn hình" của sổ trước. |
| Đồng bộ | **Version vector** theo từng bản ghi + hợp nhất có phát hiện xung đột | Hoạt động qua bất kỳ kênh chuyển tệp nào; không cần máy chủ riêng; không ghi đè âm thầm. |
| Mã hóa | **WebCrypto**: PBKDF2-SHA256 (310.000 vòng) → AES-256-GCM | Chuẩn mạnh, có sẵn trong trình duyệt, không lưu mật khẩu. |
| Ngoại tuyến | **Service worker** lưu sẵn toàn bộ mã ứng dụng | Mở và dùng được khi không có mạng. |

## 1.2. Sơ đồ kiến trúc

```
┌──────────────────────────── GIAO DIỆN (js/views/*) ────────────────────────────┐
│ 1 Trang chủ │ 2 Dự án │ 3 Cuộc họp │ 4 Giao ban–Chỉ đạo │ 5 Ghi nhanh │          │
│ 6 Kho tra cứu │ 7 Nhận xét–KN │ 8 Nhật ký │ Nhiệm vụ (dùng chung) │ Tìm kiếm │ AI │
└──────────────┬───────────────────────────────────────────────┬──────────────────┘
               │ ui.js: trường tự lưu, liên kết, hộp thoại       │ export.js: biên bản,
               ▼                                                 │ báo cáo (.doc/.md/in)
┌──────────────────────── KHO DỮ LIỆU TRUNG TÂM (store.js) ─────────────────────────┐
│ Bộ nhớ đệm toàn bộ bản ghi ─ patch() theo từng trường ─ version vector ─ sự kiện │
│     │ ghi đồng bộ từng lần gõ             │ ghi sau 250 ms / khi ẩn / khi rời trang │
│     ▼                                      ▼                                       │
│ Nhật ký ghi tức thời (localStorage)   IndexedDB (records, meta, backups, audit)    │
│ → phục hồi khi khởi động              → mã hóa AES-GCM từng bản ghi (nếu bật)      │
└──────────────┬──────────────────────────────────────┬────────────────────────────┘
               │ backup.js                              │ crypto.js
               ▼                                        ▼
  Sao lưu tự động/thủ công, xuất/nhập tệp,     Khóa ứng dụng, mã hóa lưu trữ,
  kiểm tra SHA-256, phục hồi (thay/hợp nhất),  mã hóa tệp sao lưu và gói đồng bộ
  gói đồng bộ, thư mục đồng bộ (Windows)
               │
               ▼  (chỉ đọc / tham chiếu – không sửa dữ liệu gốc)
  Google Sheets API (đọc Dashboard) · Google Drive API (xem/tìm hồ sơ) ·
  Google Calendar API (đồng bộ hai chiều có kiểm soát) – từ v1.1, xem tài liệu 07 ·
  Microsoft Planner (giai đoạn sau) · Claude (tắt mặc định, phải chấp thuận)
```

## 1.3. Cấu trúc dữ liệu

Mọi nội dung là một **bản ghi** trong kho `records` (IndexedDB), có các trường hệ thống chung:

| Trường | Ý nghĩa |
|---|---|
| `id` | Mã định danh duy nhất (UUID) |
| `type` | Loại: `project`, `plog`, `meeting`, `directive`, `task`, `note`, `doc`, `insight`, `journal`, `conflict`, `aidraft` |
| `createdAt`, `updatedAt` | Thời điểm tạo/sửa (ISO) |
| `vv` | Version vector `{mã thiết bị: số lần sửa}` – dùng để đồng bộ |
| `deleted`, `deletedAt` | Thùng rác (xóa mềm, khôi phục được) |
| `projectIds[]` | Liên kết tới dự án (mã DA-XXX) |

Các loại bản ghi và trường nghiệp vụ (chi tiết trong `app/js/schema.js`):

| Loại | Phân hệ | Trường chính |
|---|---|---|
| `project` | 2 | code (DA-XXX), name, owner (CĐT), board (Ban QLDA), location, group, capital, period, phase, sheetUrl, driveUrl, attention, watch, assessment |
| `plog` | 2 | Nhật ký theo dõi dự án: kind (tình hình/vấn đề/kiểm tra/tham mưu/vướng mắc/ý kiến các bên/kết quả), party, content, resolved, result, meetingId, docId |
| `meeting` | 3, 4 | kind (họp/làm việc/giao ban/hội nghị/làm việc với lãnh đạo/lịch công tác), title, start, end, location, chair, attendees, units, agenda, notes, discussion, opinions, directives, conclusions, followUp, personal, extracted[] |
| `directive` | 4 | kind (**ý kiến chỉ đạo / kết luận chính thức / ghi chú cá nhân** / giao NV / báo cáo lại / kiểm tra / tham mưu), content, by, date, unit, deadline, meetingId, docId, docRef, status (7 trạng thái), followUp, result |
| `task` | Nhiệm vụ | title, content, source (lãnh đạo giao / kết luận HN / dự án / cá nhân / nghiên cứu), projectIds, directiveId, meetingId, docId, partners, due, priority, status, result, evidence, notes, followUp, completedAt |
| `note` | 5 | text, cat, inbox (chưa phân loại), processedTo |
| `doc` | 6 | number, date, issuer, cat, summary, url, notes, study, template |
| `insight` | 7 | cat (10 nhóm), title, content, meetingId, docId, taskId, important |
| `journal` | 8 | date, done, units, issues, tomorrow, reflect (mỗi ngày một bản, id `journal-yyyy-mm-dd`) |
| `conflict` | Đồng bộ | recordId, mine, theirs (chỉ lưu tại máy, không đồng bộ) |
| `aidraft` | AI | fn, output, engine, state (chờ/duyệt/bỏ) |

Kho phụ: `meta` (mã thiết bị, cài đặt, cấu hình mã hóa, khóa bí mật đã mã hóa), `backups` (bản sao lưu nội bộ), `audit` (nhật ký thao tác quan trọng).

## 1.4. Mối liên kết giữa 8 phân hệ

```
               Ghi nhanh (note) ──chuyển thành──► Nhiệm vụ / Chỉ đạo / Nhật ký DA / Nhận xét / Văn bản
                                                         │
 Cuộc họp/Giao ban (meeting) ──"Xử lý sau họp"──► Chỉ đạo (directive) ──"Tạo nhiệm vụ"──► Nhiệm vụ (task)
        │  meetingId                                  │ meetingId, docId                    │ directiveId
        ▼                                              ▼                                     ▼
                         Dự án (project) ◄──── projectIds[] ──── mọi loại bản ghi
                                │
            Trang dự án tổng hợp: lịch sử ghi chép, vấn đề, họp, nhiệm vụ, chỉ đạo, văn bản, nhận xét
 Văn bản (doc) ◄── docId ── chỉ đạo, nhiệm vụ, nhận xét, nhật ký DA
 Nhật ký công tác (journal) ◄── tự tổng hợp theo ngày từ: họp, nhiệm vụ hoàn thành, văn bản, nhật ký DA
 Trang chủ ◄── tổng hợp từ tất cả
```

Nguyên tắc "ghi một lần": mỗi nội dung là một bản ghi; các phân hệ chỉ **liên kết** tới nhau, không sao chép.

## 1.5. Cơ chế lưu và chống mất dữ liệu

1. Mỗi lần gõ: bộ nhớ đệm đổi ngay → **ghi đồng bộ** bản ghi vào nhật ký tức thời (localStorage).
2. Sau 250 ms ngừng gõ: ghi xuống IndexedDB trong một giao dịch `durability: strict`; ghi xong mới xóa mục nhật ký tức thời và báo "Đã lưu hh:mm:ss".
3. Khi trang bị ẩn (khóa màn hình, chuyển ứng dụng), rời ô nhập, đổi trang, đóng trang: ghi ngay.
4. Khi khởi động: mọi mục còn trong nhật ký tức thời (do ứng dụng bị đóng đột ngột) được **phục hồi** và thông báo.
5. Lỗi ghi: hiển thị "Lỗi lưu – đang thử lại", tự thử lại sau 2 giây, dữ liệu vẫn trong bộ nhớ và nhật ký tức thời.
6. Khi bật mã hóa: không ghi bản rõ ra localStorage (bước 1 bỏ qua) – vẫn còn bước 2, 3 (đánh đổi an toàn/độ bền đã được nêu trong tài liệu sao lưu).

## 1.6. Đồng bộ và xử lý xung đột

- Mỗi thiết bị có mã riêng; mỗi lần sửa tăng bộ đếm của thiết bị trong `vv`.
- Hợp nhất bản ghi đến: nếu bản đến **mới hơn** (vv lớn hơn) → nhận; **cũ hơn/bằng** → bỏ qua; **đồng thời** (hai nơi cùng sửa) → giữ bản tại máy, lưu bản kia vào bản ghi `conflict`, báo trên Trang chủ. Người dùng chọn: giữ bản này / dùng bản kia / gộp cả hai.
- Xóa vĩnh viễn để lại "bia mộ" để thiết bị khác không làm sống lại bản ghi.
- Kênh truyền hiện có: (a) xuất/nhập gói đồng bộ qua ứng dụng Tệp (iCloud Drive, OneDrive, Google Drive, USB); (b) trên Windows (Chrome/Edge) chọn một thư mục đồng bộ – ứng dụng tự ghi/đọc gói mỗi 5 phút. Gói có thể mã hóa bằng mật khẩu đồng bộ.
- Kênh đồng bộ đám mây tự động (Google Drive API/OneDrive API) là bước tiếp theo – cần cấp quyền ứng dụng OAuth, xem tài liệu 06.

## 1.7. Bảo mật

- Mật khẩu ứng dụng → PBKDF2 → khóa AES-256; mỗi bản ghi mã hóa riêng (IV ngẫu nhiên). Chỉ lưu salt và một mẫu kiểm tra đã mã hóa. **Không lưu mật khẩu.**
- Khóa ứng dụng: khóa ngay, tự khóa khi không dùng hoặc khi ẩn quá N phút; khi khóa, khóa giải mã và dữ liệu bị xóa khỏi bộ nhớ.
- PIN/khóa giao diện **không** thay cho mã hóa: phần mềm chỉ có một cơ chế – mật khẩu đồng thời là khóa mã hóa.
- Khóa API Claude chỉ được lưu khi đã bật mã hóa, và được lưu dạng mã hóa.
- Content-Security-Policy chặn mã lạ; chỉ cho phép kết nối ra `api.anthropic.com` (và chỉ khi người dùng bật).
- Nhật ký thao tác quan trọng: sao lưu, phục hồi, xóa, mã hóa, đồng bộ, nhập danh mục, gọi/chấp thuận AI.

## 1.8. Tích hợp hệ thống quản lý đầu tư công

Chi tiết kiến trúc, quyền truy cập và quy tắc đồng bộ Google: [tài liệu 07](07-ket-noi-google.md). Mã nguồn: `app/js/google/` (auth, sheets, drive, calendar), giao diện `app/js/views/calendar.js`, `app/js/views/google.js`.


| Hệ thống | Vai trò | Cách sổ dùng |
|---|---|---|
| Google Sheets (Dashboard) | Dữ liệu chính thức về dự án, nhiệm vụ, văn bản, chỉ đạo, vướng mắc, tiến độ, lịch báo cáo | v1.1: đọc trực tiếp qua Sheets API (`spreadsheets.readonly`) thành bản chụp có thời điểm tải; đọc theo tên cột. Không ghi; cập nhật chính thức qua *Đề xuất* → duyệt → xuất CSV. Nhập CSV vẫn dùng được khi chưa kết nối. |
| Google Drive | Hồ sơ gốc | v1.1: xem cây thư mục dự án, tìm tệp, chọn tệp để đính kèm đường dẫn (`drive.metadata.readonly`). Không tải lên, không sửa/di chuyển/xóa. |
| Google Calendar | Lịch công tác | v1.1: đồng bộ hai chiều có kiểm soát (`calendar.events`): chống trùng bằng mã ẩn, xung đột theo etag, hủy không xóa. |
| Microsoft Planner | Nhiệm vụ chính thức | Giai đoạn sau: xuất nhiệm vụ sang Planner/đối chiếu (cần cấp quyền Microsoft Graph). |
| Claude | Hỗ trợ phân tích | Trợ lý cục bộ (mặc định) / sao chép lời nhắc / gọi API (tắt mặc định). Kết quả luôn là bản nháp chờ chấp thuận. |
