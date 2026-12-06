# CLAUDE.md — Naia Lịch làm việc (ghi chú bàn giao cho Claude)

- Người dùng: trả lời **tiếng Việt**, hướng dẫn từng bước (người dùng chưa biết code). Repo PUBLIC: không commit dữ liệu nhân sự thật hay khoá bí mật (firebaseConfig web là công khai được).
- App tĩnh (HTML + JS module, không build) chạy trên GitHub Pages. `js/config.js` = `null` → chế độ DEMO (localStorage, nút "Dùng thử với vai trò" trong sheet Tài khoản). Có firebaseConfig → Firestore + đăng nhập Google.
- Giao diện: cùng họ với repo `naia-retreat` (kiểu iOS: font hệ thống, nền trắng + thẻ #f5f5f7, tiêu đề lớn, thanh dưới viên nhộng kính mờ, bảng trượt `<dialog class="sheet">`). Màu nhấn riêng: xanh biển `#2c6e8f`. Thiết kế cho điện thoại 375–430px trước.
- Dữ liệu Firestore: `teams/{id}` {name, order, minStaff, color}; `staff/{id}` {name, teamId, position, email, phone, annual, isManager, active, order}; `sched/{YYYY-MM}` {cells: {staffId: {ngày: "HH:MM-HH:MM" | ca gãy "HH:MM-HH:MM+HH:MM-HH:MM" | "OFF"}}}; `leaves`, `swaps` (status cho/duyet/tuchoi, byEmail); `comments` {target: 'leaves/<id>'|'swaps/<id>'|'posts/<id>', by, byEmail, byMgr, text}; `notes` {date, teamId ('' = tất cả), text} (quản lý ghi); `posts` {text, by, byEmail, byMgr, pinned} (chỉ Admin đăng/ghim; nhân viên đọc + bình luận); `notifs` {to: staffId|'mgr'|'all', text, view, createdAt, by}; @nhắc tên = chuỗi "@Họ Tên" đúng tên trong staff. Thêm bộ sưu tập mới thì sửa 4 chỗ trong store.js (data, subscribeAll, loadDemo, saveDemo); `config/main` {annual, presets}; `config/access` {owner, managers[], emails[]} (người đăng nhập đầu tiên = quản lý). Quy tắc: `firestore.rules`.
- Mỗi lần đổi file web: tăng `PHIEN_BAN` trong `sw.js`.
- Thử: `python3 -m http.server` ở thư mục gốc, mở khung 390×844, sáng + tối.
- Chưa làm: kết nối Firebase thật (người dùng để sau), Google Sheets (xem docs/ke-hoach-google-sheets.md), thông báo khi app đóng (cần FCM + gói Blaze).
- Naia không phải khách sạn: đừng dùng chữ "khách sạn" trong app. Vai trò quản lý hiển thị là "Admin" trong app (code vẫn dùng isMgr/isManager, "mgr").
- Không chia ca sáng/chiều/tối: mọi ngày đi làm cùng một màu (.t-lam).
