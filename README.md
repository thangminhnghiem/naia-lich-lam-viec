# Lịch làm việc Naia Hội An

App web để xếp lịch làm việc cho nhân sự Naia: xếp ca theo giờ, xem lịch theo team, xin nghỉ phép, đổi ca và nhận thông báo. Dùng trực tiếp trên trình duyệt (điện thoại hoặc máy tính), không cần cài đặt.

## Tính năng

Thiết kế cho điện thoại trước (giao diện kiểu iOS giống app Naia Retreat), có thể cài lên màn hình chính như một app.

| Màn (thanh dưới) | Dùng để |
|---|---|
| **Của tôi** | Ca hôm nay, 7 ngày tới, số ca trong tháng, số ngày phép còn lại, lịch tháng của mình. Quản lý thấy thêm mục "Cần xử lý" (đơn chờ duyệt, đổi ca, team thiếu người hôm nay/ngày mai). |
| **Lịch** | Quản lý thêm ghi chú cho từng ngày (ví dụ "Đoàn khách 20 người"), cho cả khách sạn hoặc một team, có chấm vàng trên lịch. "Theo ngày": vuốt chọn ngày, xem ai làm ca nào theo từng team, team thiếu người hiện màu đỏ. "Cả tháng": bảng cả tháng, quản lý bấm ô để nhập giờ hoặc tô nhanh bằng mẫu giờ. Có ngày lễ Việt Nam, lặp tuần cuối tháng trước, gửi lịch qua Zalo. |
| **Bảng tin** | Ai cũng đăng bài được; quản lý ghim thông báo quan trọng lên đầu (hiện luôn ở đầu màn Của tôi). Bình luận dưới bài, gõ @ để nhắc tên. |
| **Đơn từ** (Nghỉ phép / Đổi ca) | Gửi đơn nghỉ, xin đổi ca. Quản lý duyệt hoặc từ chối (bắt buộc ghi lý do), xem trước số ngày phép còn lại và team có bị thiếu người không. Mỗi đơn có phần bình luận để trao đổi. Đổi ca được xác nhận thì lịch tự cập nhật. |
| **Nhân sự** (chỉ quản lý) | Thêm/sửa nhân viên (tên, team, vị trí, Gmail đăng nhập, số ngày phép), team và số người tối thiểu mỗi ngày, mẫu giờ ca. |
| Chuông thông báo (góc trên) | Đơn nghỉ mới, đơn được duyệt/từ chối, đổi ca, lịch tháng đã xong, bình luận mới, được @nhắc tên, bài và ghi chú mới. |

Team mặc định: Sale online, Marketing, Spa, Bếp, Lễ Tân, Housekeeping (sửa được trong tab Nhân sự).

## Hai chế độ chạy

- **Chế độ dùng thử** (khi `js/config.js` còn để `null`): dữ liệu chỉ lưu trên trình duyệt đang mở. Dùng để xem thử app. Ở góc trên có ô "Xem như" để thử vai trò quản lý hoặc nhân viên.
- **Chế độ Firebase** (sau khi dán cấu hình Firebase): mọi người đăng nhập bằng Gmail và dùng chung một dữ liệu.

## Cài đặt

1. Bật trang web bằng GitHub Pages: xem [docs/huong-dan-github-pages.md](docs/huong-dan-github-pages.md)
2. Kết nối Firebase: xem [docs/huong-dan-firebase.md](docs/huong-dan-firebase.md)
3. Kết nối Google Sheets (bước sau): xem [docs/ke-hoach-google-sheets.md](docs/ke-hoach-google-sheets.md)

## Cấu trúc thư mục

```
index.html            Trang chính
manifest.webmanifest  Thông tin để cài app lên màn hình chính
sw.js                 Lưu sẵn giao diện (tăng PHIEN_BAN mỗi lần sửa app)
icons/                Logo Naia
css/app.css           Giao diện
js/config.js          Cấu hình Firebase (dán vào đây)
js/store.js           Lưu và đọc dữ liệu (Firebase hoặc dùng thử)
js/app.js             Các màn hình và chức năng
js/holidays.js        Danh sách ngày lễ Việt Nam (thêm năm mới ở đây)
firestore.rules       Quy tắc bảo mật dữ liệu cho Firebase
docs/                 Hướng dẫn tiếng Việt
```

Không cần cài Node.js hay chạy lệnh build: GitHub Pages phục vụ thẳng các file này.
