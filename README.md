# Tiến Lên Miền Nam

Web game giải trí, phòng bốn người qua mã phòng và chế độ luyện tập với ba bot. Server Worker xác thực ghế và lượt, chỉ trả bài riêng của ghế đang đăng nhập. Đồng bộ theo revision và kiểm tra nguyên tử bằng D1. Phòng không hoạt động 24 giờ hết hạn. Không cược, tiền, xu hoặc giao dịch.

`npm test`: luật, 100 ván bot và một ván qua API bốn ghế; `npm run dev`: preview cục bộ bằng SQLite in-memory; `npm run build` và `npm run validate`: đóng gói Worker + migration D1.

Luật của phiên bản này được ghi trong bảng Luật chơi; chưa tính tới trắng, thối bài/đền và phân hạng sau người về nhất.

## Cập nhật
Chủ phòng nhập timeout 10–180 giây, 0 để tắt. Đồng hồ dùng thời gian máy chủ; khi hết hạn trạng thái tự tiến qua polling của người trong phòng, tự bỏ lượt khi có bài trên bàn, tự đánh lá nhỏ nhất hợp lệ khi bắt đầu vòng. Chat chỉ dành cho ghế trong phòng, tối đa 240 ký tự/tin và giữ 60 tin gần nhất trong phòng. Tứ quý/3 hoặc 4 đôi thông chặt heo tạo thông báo hoạt ảnh đồng bộ bằng sự kiện game. Giữ nguyên điều kiện chặt và luật chơi. Không gửi chat ra ngoài phòng.

## Bàn 2–4 ghế linh hoạt
Chủ phòng được thêm/xóa bot, đóng/mở ghế chưa dùng trước khi bắt đầu. Mọi ghế chưa có người hoặc bot cần đóng; tối thiểu 2 ghế chơi. Mỗi ghế 13 lá, phần dư không dùng. Ván đầu lá thấp nhất thực tế đã chia mở lượt, ván tiếp người thắng mở lượt. Bot phía máy chủ tự chọn nước hợp lệ khi tới lượt, không cần tài khoản hay thời gian chờ của người thật. Không thể sửa ghế giữa ván.

## Xếp hạng và điểm
Mỗi vòng chặn được reset khi mọi đối thủ hợp lệ đã bỏ; người đánh cuối mở mới tự do, nếu người đó đã về, ghế còn bài kế tiếp mở vòng. Bàn sáng vàng ở lượt bản thân, đỏ trong 5 giây cuối. Một ván tiếp tục đến khi xếp hạng tất cả ghế; nhất +2, nhì +1, thứ ba -1, chót -2, ưu tiên mức chót ở bàn 2/3 người. Khi có người về nhất, mọi đối thủ giữ nguyên 13 lá bị xếp đồng hạng chót với -4 điểm và không thể tham gia lượt nữa. Điểm tùy chỉnh heo đen/đỏ (0–100, mặc định 1/2) được chuyển từ người bị chặt sang người chặt cho từng lá heo theo bộ hợp lệ. Điểm là điểm giải trí, không giá trị tiền. Bảng điểm có mỗi ván một dòng, dòng tổng gồm điểm ván hiện tại; lưu qua các ván mới cùng một phòng.
