# Luật chơi và cách tính điểm - Tiến Lên Miền Nam

Cập nhật: 2026-12-31. Ký hiệu: **B** = điểm heo đen (chủ phòng nhập, 0-100, mặc định 1).

## 1. Bài và bàn chơi
- 52 lá. Hạng: 3 4 5 6 7 8 9 10 J Q K A 2. Chất: ♠ < ♣ < ♦ < ♥. Heo đen ♠ ♣, heo đỏ ♦ ♥.
- 2 đến 4 ghế, mỗi ghế 13 lá. Ván đầu: người có lá nhỏ nhất mở và phải đánh lá đó. Ván sau: người về nhất (hoặc tới trắng) mở.

## 2. Bộ bài và chặn
| Bộ | Mô tả |
|---|---|
| Lẻ, đôi, sám, tứ quý | 1 đến 4 lá cùng hạng |
| Sảnh | từ 3 lá liên tiếp, không có 2 |
| Đôi thông | từ 3 đôi liên tiếp, không có 2 |

| Bài trên bàn | Chặn đặc biệt bằng |
|---|---|
| 2 lẻ | tứ quý, từ 3 đôi thông |
| Đôi 2 | tứ quý, từ 4 đôi thông |
| 3 đôi thông | tứ quý, từ 4 đôi thông |
| Tứ quý | từ 4 đôi thông |

## 3. Bảng giá
| Mục | Giá |
|---|---|
| Heo đen | B |
| Heo đỏ | 2B |
| Đôi 2, tứ quý 2 | tổng giá các lá heo |
| 3 đôi thông | 2B |
| Tứ quý (không phải tứ quý 2) | 3B |
| Từ 4 đôi thông | 4B |

## 4. Điểm hạng (nhân B, cố định, mỗi hàng tổng = 0)
| Ghế | Nhất | Nhì | Ba | Chót |
|---|---|---|---|---|
| 4 | 2B | 1B | -1B | -2B |
| 3 | 3B | -1B | | -2B |
| 2 | 2B | | | -2B |

## 5. Thua trắng
- Còn nguyên 13 lá khi có người về nhất: mất 4B cho người về nhất, dừng đánh.
- Người về nhất chỉ nhận 4B từ mỗi người thua trắng, không dùng bảng hạng.
- Chỉ còn 1 người còn bài: ván kết thúc, người đó về nhì, 0 điểm, không bị thối.

| Bàn | Nhất | Nhì | Ba | Thua trắng |
|---|---|---|---|---|
| 4 người, 1 thua trắng | +4B | +1B | -1B | -4B |
| 4 người, 2 thua trắng | +8B | 0 | | -4B mỗi người |
| 4 người, 3 thua trắng | +12B | | | -4B mỗi người |
| 3 người, 1 thua trắng | +4B | 0 | | -4B |
| 2 người | +4B | | | -4B |

- Các dòng trên là ván đánh bình thường (có người đánh hết bài trước), không phải tới trắng.
- Người thua trắng còn trả thêm thối (mục 6) cho người về nhất. VD bàn 4, 3 người thua trắng: nhất nhận 12B + thối của cả 3 người.

## 6. Thối (tùy chọn, mặc định bật)
- Cộng dồn: heo (đen B, đỏ 2B mỗi lá) + đôi thông dài nhất một lần (3 đôi 2B, 4 đôi 4B) + tứ quý 3B mỗi bộ (không tính tứ quý 2).
- VD: 33445566 = 4B, không cộng thêm 3 đôi thông.
- Người cuối còn bài trả cho người về liền trước (VD về chót trả về ba).
- Người thua trắng trả cho người về nhất.

## 7. Chặt và chặt chồng
- Chặt = đánh tứ quý hoặc đôi thông (kể cả cùng loại) đè lên bài có giá của người khác. Heo lẻ đè heo lẻ không phải chặt.
- Tùy chọn "Đôi 2 đè đôi 2" (mặc định tắt): bật thì đôi 2 lớn hơn đè đôi 2 là chặt, giá bằng tổng hai lá heo bị đè.
- Chặt chồng bật (mặc định): người bị chặt cuối trả cho người chặt cuối tổng giá mọi bộ có giá trong vòng. Khoản chặt trước bị hủy.
  - VD: A heo đen, B heo đỏ, C chặt 3 đôi thông: B trả C 3B. A chặt lại 4 đôi thông: chỉ C trả A 5B.
- Chặt chồng tắt: mỗi lần chặt tính riêng giá bộ bị chặt. VD trên: B trả C 2B, C trả A 2B.

## 8. Lượt thêm sau khi chặt
- Sau mỗi lần chặt, mọi ghế đã bỏ lượt (còn bài) được thêm 1 lượt.
- Ghế đó chỉ được đánh từ 4 đôi thông hoặc bỏ lại. Giao diện tự chọn sẵn 4 đôi thông nếu có.
- Đồng hồ cố định 15 giây, chạy cả khi phòng tắt giới hạn thời gian. Hết giờ là bỏ lượt.

## 9. Tới trắng (luôn áp dụng)
| Ưu tiên | Loại |
|---|---|
| 1 | 4 con heo |
| 2 | Sảnh rồng đủ 13 hạng |
| 3 | 5 đôi thông |
| 4 | 6 đôi |
- Mỗi đối thủ -2B. Người tới trắng nhận 2B x số đối thủ. Bàn 4: +6B.
- Trùng loại: ghế gần người mở lượt hơn thắng.

## 10. Bảng điểm
- Header: tên người chơi, dưới là (tổng điểm).
- Mỗi dòng là một ván. Chủ phòng sửa điểm ván đã xong; tổng ván phải bằng 0.
- Dòng đã sửa tô vàng, có nút "Lịch sử sửa".

## 11. Tổng ván luôn bằng 0
Hạng, thua trắng, chặt, thối, tới trắng đều chuyển điểm hai chiều.

## 12. Tùy chọn phòng
| Tùy chọn | Mặc định |
|---|---|
| Thời gian mỗi lượt | 30 giây (0 = tắt) |
| B (điểm heo đen) | 1 |
| Thối | bật |
| Chặt chồng | bật |
| Đôi 2 đè đôi 2 tính là chặt | tắt |

Cố định, không có trong tùy chọn: heo đỏ 2B, lượt thêm 15 giây, bảng điểm hạng ở mục 4, tới trắng luôn bật.