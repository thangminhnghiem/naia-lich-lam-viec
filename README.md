# Lịch làm việc Naia Hội An

App web để xếp lịch làm việc cho nhân sự Naia: xếp ca theo giờ, xem lịch theo team, xin nghỉ phép, đổi ca và nhận thông báo. Dùng trực tiếp trên trình duyệt (điện thoại hoặc máy tính), không cần cài đặt.

## Tính năng

| Tab | Dùng để |
|---|---|
| **Lịch tháng** | Bảng lịch cả tháng, chia theo team. Quản lý bấm vào ô để nhập giờ ca (ví dụ 08:00–16:00), hoặc dùng "Tô nhanh" với các mẫu giờ hay dùng. Có cảnh báo khi team nào thiếu người, đánh dấu ngày lễ Việt Nam, nút lặp lại tuần cuối tháng trước, nút sao chép lịch gửi Zalo. |
| **Lịch cá nhân** | Lịch dạng tờ lịch của từng người, số ca trong tháng, số ngày phép năm còn lại. |
| **Nghỉ phép** | Nhân viên gửi đơn nghỉ. Quản lý duyệt hoặc từ chối, xem trước số ngày phép còn lại và team có bị thiếu người không. |
| **Đổi ca** | Nhân viên xin đổi ca với người khác. Quản lý xác nhận thì lịch tự cập nhật. |
| **Nhân sự** | Thêm/sửa nhân viên (tên, team, vị trí, Gmail đăng nhập, số ngày phép), quản lý team và số người tối thiểu mỗi ngày, mẫu giờ ca. |
| **Thông báo** | Thông báo khi có đơn nghỉ mới, đơn được duyệt/từ chối, đổi ca, lịch tháng được cập nhật. Có thể bật thông báo hiện trên máy. |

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
css/app.css           Giao diện
js/config.js          Cấu hình Firebase (dán vào đây)
js/store.js           Lưu và đọc dữ liệu (Firebase hoặc dùng thử)
js/app.js             Các màn hình và chức năng
js/holidays.js        Danh sách ngày lễ Việt Nam (thêm năm mới ở đây)
firestore.rules       Quy tắc bảo mật dữ liệu cho Firebase
docs/                 Hướng dẫn tiếng Việt
```

Không cần cài Node.js hay chạy lệnh build: GitHub Pages phục vụ thẳng các file này.
