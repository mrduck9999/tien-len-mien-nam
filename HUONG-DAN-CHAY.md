# Chạy AnhemBanker Game Hub

Cài Node.js 24, mở terminal ở thư mục có `package.json`:

```sh
npm ci
npm test
npm run dev
```

Vào http://localhost:4173 và chọn tab Tiến Lên, Cờ cá ngựa, Cờ vua hoặc Cờ tướng. Để thử hai người trên máy, mở thêm cửa sổ ẩn danh và nhập mã phòng. Để chơi qua mạng dùng bản HTTPS tại https://giaitri.anhembanker.workers.dev/; không cần mở port trên laptop. Preview local dùng SQLite trong RAM, dừng server sẽ mất các phòng thử.

**Ba trò bàn cờ:** nhập tên và tạo phòng, gửi liên kết hoặc mã 6 ký tự cho bạn bè, chờ họ bấm **Vào phòng**, rồi chủ phòng bấm **Bắt đầu**. Có thể thêm bot trước ván hoặc bấm **Luyện với bot** ngay tại sảnh. Cờ vua và cờ tướng cần hai ghế; cờ cá ngựa chơi từ hai đến bốn người. Link chỉ mang mã phòng, không mang quyền người chơi. Chuyển tab game rồi quay lại trong cùng tab trình duyệt để trở về ghế. Nếu bấm **Rời bàn** giữa ván online, bot sẽ thế chỗ.

Xem luật riêng ở mục **Luật & cách chơi** của từng bàn. Xem README về cấu trúc source, kiểm thử, D1 và triển khai.
