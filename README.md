# SỔ CÔNG TÁC ĐIỆN TỬ CÁ NHÂN – TRỢ LÝ QUẢN LÝ ĐẦU TƯ CÔNG

Ứng dụng web cài đặt được (PWA) cho Windows, iPad, iPhone: ghi nhanh, sổ họp, giao ban – chỉ đạo, theo dõi dự án, nhiệm vụ, kho văn bản, nhận xét – kinh nghiệm, nhật ký công tác. Tự lưu, chạy ngoại tuyến, sao lưu – phục hồi, đồng bộ có phát hiện xung đột, mã hóa AES-256.

> Công cụ hỗ trợ cá nhân, **không phải** phần mềm quản lý chính thức và không thay thế hồ sơ, sổ sách nghiệp vụ theo quy định. Không đưa thông tin mật lên dịch vụ đám mây/AI.

## Chạy thử nhanh

```
node tools/serve.js        # mở http://localhost:8080
```
Lần đầu mở, chọn "Nạp dữ liệu mẫu" (hư cấu) để làm quen.

## Cấu trúc

```
app/                    Toàn bộ ứng dụng (sao chép thư mục này lên máy chủ web HTTPS)
  index.html, sw.js, manifest.webmanifest, css/, icons/
  js/store.js           Kho dữ liệu: tự lưu, nhật ký ghi tức thời, version vector, mã hóa, hợp nhất
  js/db.js              Lớp IndexedDB
  js/crypto.js          PBKDF2 + AES-GCM
  js/backup.js          Sao lưu, phục hồi, gói đồng bộ, thư mục đồng bộ
  js/schema.js          Mô hình dữ liệu, danh mục, trạng thái
  js/google/            Kết nối Google: OAuth (auth), Dashboard (sheets), Drive, Calendar
  js/views/             Các phân hệ (calendar.js: Lịch công tác, google.js: Kết nối Google/Dashboard/Drive)
tests/acceptance.test.mjs   Bộ kiểm thử nghiệm thu (17 tình huống)
tests/integration.test.mjs  Kiểm thử tích hợp Google với máy chủ giả lập (16 tình huống)
tools/serve.js          Máy chủ tĩnh để chạy thử
docs/                   Tài liệu
```

## Tài liệu

1. [Kiến trúc và cấu trúc dữ liệu](docs/01-kien-truc.md)
2. [Cài đặt trên Windows, iPad, iPhone](docs/02-cai-dat.md)
3. [Sao lưu, phục hồi, đồng bộ](docs/03-sao-luu-phuc-hoi-dong-bo.md)
4. [Hướng dẫn sử dụng](docs/04-huong-dan-su-dung.md)
5. [Kết quả kiểm thử](docs/05-ket-qua-kiem-thu.md)
6. [Chức năng đã/chưa hoàn thành, hướng phát triển](docs/06-chuc-nang-va-huong-phat-trien.md)
7. [Kết nối Google: Dashboard, Drive, Calendar – cấp/thu hồi quyền](docs/07-ket-noi-google.md)

## Kiểm thử

```
node --test tests/     # cần Playwright + Chromium
```
