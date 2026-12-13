# 2. Hướng dẫn cài đặt

Sổ công tác là ứng dụng web cài đặt được (PWA). Mã ứng dụng nằm ở thư mục `app/`; **dữ liệu không nằm trên máy chủ** mà lưu riêng trên từng thiết bị (IndexedDB), nên máy chủ chỉ cần phục vụ các tệp tĩnh.

## 2.1. Đưa ứng dụng lên một địa chỉ HTTPS (làm một lần)

iPad/iPhone chỉ cài được PWA và chạy ngoại tuyến khi ứng dụng được mở qua **HTTPS**. Các phương án (chọn một):

| Phương án | Ưu điểm | Lưu ý |
|---|---|---|
| Máy chủ web nội bộ của cơ quan có HTTPS | Dữ liệu và mã ở trong mạng cơ quan | Cần cán bộ CNTT cấu hình; thiết bị phải truy cập được máy chủ khi cài lần đầu. |
| GitHub Pages / Cloudflare Pages / Netlify (miễn phí) | Nhanh, có HTTPS sẵn | Chỉ **mã ứng dụng** được đưa lên (không có dữ liệu). Cần đồng ý của người dùng trước khi công khai mã. |
| Chạy trên máy Windows (`node tools/serve.js`) | Không cần Internet | Chỉ dùng được trên chính máy đó (`http://localhost:8080`). |

Cách đưa lên máy chủ: sao chép **toàn bộ nội dung thư mục `app/`** vào thư mục gốc (hoặc thư mục con) của máy chủ web. Không cần cấu hình đặc biệt.

## 2.2. Cài trên Windows

1. Mở **Microsoft Edge** hoặc **Google Chrome**, vào địa chỉ của ứng dụng.
2. Nhấn biểu tượng **Cài đặt ứng dụng** ở thanh địa chỉ (hình màn hình có dấu +) → **Cài đặt**.
3. Ứng dụng xuất hiện trong menu Start, chạy trong cửa sổ riêng. Có thể ghim vào thanh tác vụ.
4. Vào **Cài đặt – Sao lưu** → nhấn **Yêu cầu lưu trữ bền vững**.
5. (Khuyến nghị) Chọn **Thư mục sao lưu ngoài** (ví dụ một thư mục trong OneDrive) để bản sao lưu tự động được ghi thêm ra tệp.

Chạy cục bộ không cần máy chủ ngoài: cài Node.js, mở PowerShell tại thư mục phần mềm, chạy `node tools/serve.js`, mở `http://localhost:8080`.

Phím tắt: **Alt+N** ghi nhanh · **Ctrl+K** tìm kiếm · **Ctrl+S** ghi ngay (dù luôn tự lưu) · **Esc** đóng hộp thoại.

## 2.3. Cài trên iPad / iPhone

1. Mở **Safari** (bắt buộc dùng Safari để cài), vào địa chỉ ứng dụng.
2. Nhấn nút **Chia sẻ** (hình vuông có mũi tên) → **Thêm vào MH chính** → **Thêm**.
3. Mở ứng dụng **từ biểu tượng trên Màn hình chính** (không mở trong Safari) – khi đó:
   - dữ liệu không bị Safari tự xóa sau 7 ngày không dùng;
   - ứng dụng chạy toàn màn hình, ngoại tuyến được.
4. Mở một lần khi có mạng để ứng dụng tải đủ tệp; sau đó dùng được khi không có mạng.
5. Bàn phím ngoài trên iPad: dùng các phím tắt như trên Windows. **Apple Pencil**: viết tay trực tiếp vào mọi ô nhập – iPadOS (Scribble) tự chuyển chữ viết tay thành văn bản.

**Lưu ý quan trọng:** mỗi thiết bị có kho dữ liệu riêng. Dữ liệu trên iPad và trên máy tính được hợp nhất bằng chức năng **Đồng bộ** (tài liệu 03).

## 2.4. Cập nhật phiên bản

Khi có phiên bản mới trên máy chủ, ứng dụng hiện thanh "Có phiên bản mới" → nhấn **Cập nhật**. Dữ liệu được ghi xuống trước khi tải lại; dữ liệu không bị ảnh hưởng khi cập nhật.

Người bảo trì: khi phát hành, tăng `VERSION` trong `app/sw.js` và `APP_VERSION` trong `app/js/version.js`.

## 2.5. Yêu cầu trình duyệt

Windows: Edge/Chrome bản 2023 trở lên. iPad/iPhone: iPadOS/iOS 16.4 trở lên (Safari). Chức năng **thư mục đồng bộ tự động** chỉ có trên Edge/Chrome máy tính.
