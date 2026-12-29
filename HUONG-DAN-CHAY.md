# Hướng dẫn chạy mã nguồn Tiến Lên Miền Nam v4

Bản mã nguồn của website đã triển khai, commit 019e17f3c4a442af574863f2aae82f022390fd46.
Hỗ trợ bàn 2–4 người, bot, chat, timeout, điểm chặt heo, thua trắng khi còn đủ 13 lá lúc người đầu tiên về, bảng điểm từng ván và tổng điểm.

## Chạy thử trên Windows / macOS / Linux
Cài Node.js 24, giải nén ZIP rồi mở terminal trong thư mục Tien-Len-Mien-Nam-v4.
Không cần cài thêm package npm.
```sh
npm test
npm run dev
```
Truy cập http://localhost:4173. Để thử chơi nhiều ghế, mở tab/cửa sổ riêng và dùng mã phòng. Dữ liệu SQLite của bản dev nằm trong RAM, mất khi tắt tiến trình. Máy khác cùng LAN có thể kết nối địa chỉ IP của máy chạy server và cổng 4173 nếu mạng/tường lửa cho phép.

## Cấu trúc
- worker/index.js: giao diện HTML/CSS/JS, engine và API.
- drizzle/0000_rooms.sql: cấu trúc bảng lưu phòng trên D1.
- scripts/dev.mjs, local-db.mjs: server thử nghiệm và SQLite.
- scripts/test.mjs: kiểm thử luật và API.
- scripts/build.sh, validate-artifact.mjs: build và kiểm tra gói deploy.
- .openai/hosting.json: cấu hình site hiện tại; không chứa khóa hay mật khẩu.

Build trên Git Bash/WSL/Linux/macOS: npm run build; npm run validate.
Hosting online sử dụng Cloudflare Worker + D1; muốn tự triển khai nơi khác cần tạo database và binding DB tương ứng, chạy migration, cấu hình hosting phù hợp. GitHub Pages tĩnh không thể tự vận hành API multiplayer.
README gốc có dòng mô tả giới hạn của bản cũ; mục Xếp hạng và điểm ở cuối README phản ánh bản v4.
Gói này chỉ chứa mã nguồn và hướng dẫn, không chứa dữ liệu các phòng đang chơi, thông tin ghế, token truy cập hoặc lịch sử Git.
