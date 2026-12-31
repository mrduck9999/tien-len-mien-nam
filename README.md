# AnhemBanker · Game Hub (Giaitri v8.1.1)

Năm tab độc lập: [Tiến Lên](/), [Cờ cá ngựa](/ludo), [Cờ vua](/chess), [Cờ tướng](/xiangqi), [Moto Rush](/moto). Chơi giải trí bằng điểm; không có tiền cược. Bản online: https://giaitri.anhembanker.workers.dev/.

## Tiến Lên: luật mới 31/12/2026

Áp dụng tài liệu [Luật và cách tính điểm do chủ dự án cung cấp](docs/tien-len-rules-20261231.md). B=điểm heo đen (0-100), đỏ luôn 2B; thối và chặt chồng mặc định bật, đôi 2 đè đôi 2 mặc định tắt. Tới trắng 4 heo, sảnh rồng, 5 đôi thông, 6 đôi theo ưu tiên; x2B mỗi đối thủ. Điểm hạng/thua trắng, thối và chặt chuyển điểm hai chiều, tổng ván hoàn thành = 0. Sau chặt, mỗi ghế đã bỏ lượt mà còn bài được 15 giây riêng, chỉ đánh từ 4 đôi thông hoặc bỏ. Khi cinematic còn chạy, server chặn lượt và tạm dừng giờ/bot. Người chơi cũ có thể hoàn tất ván đang có, nhưng số điểm cũ không được tính lại; luật đầy đủ từ ván mới.
Chủ phòng chỉnh điểm ván đã kết thúc, yêu cầu tổng 0, ghi audit và bôi vàng dòng sửa. Số bài đối phương vẫn có thể ẩn theo tùy chọn. Bot phối hợp chỉ trong bàn 1 người + 3 bot, không đổi bài và không lộ tay bài người khác.

Hiệu ứng chặt heo: màn đen 1,1 giây đồng bộ + video VP9 alpha 8 giây khi trực tiếp chặt heo bằng 3 đôi thông; bộ khác 2,3 giây hiệu ứng chung. Hết cinematic mới hiện ảnh tại ghế: smile_1 người chặt, cry_1 → cry_2 người bị chặt; supr_1 nếu người vừa bị chặt hợp lệ chặt đè trực tiếp bộ 3 đôi thông. Các hình meme do chủ dự án cung cấp, đã tối ưu kích thước; video hình ảnh từ đoạn tham chiếu Thỏ Bảy Màu – Thần Bài Miền Tây (https://www.youtube.com/watch?v=U_6xHKGf3Ho), bổ sung hoạt ảnh cháy nổ, không có âm thanh. Tài nguyên hình ảnh thuộc chủ sở hữu tương ứng.

## Tổ chức source

- worker/index.js: router; worker/shared/release.js: số version hiển thị mọi tab.
- worker/games/tien-len/{engine,api,client,page,reaction-media,three-pairs-media}.js: luật, tính điểm, API, UI, ảnh và video riêng.
- worker/games/{chess,xiangqi,ludo}.js: luật, bot, bàn cờ; worker/shared/{navigation,board-page,board-client,rooms}.js: giao diện/phòng/chat.
- Moto Rush source gốc riêng tại https://github.com/mrduck9999/moto-rush-offline (private). Web lưu release HTML từ commit cụ thể trong worker/games/moto-release.js, wrapper moto-page.js; không gọi GitHub lúc chơi. Để cập nhật: clone/pull repo Moto, node tests.cjs và node build-offline.cjs, commit/push source/HTML, chạy node scripts/sync-moto.mjs <checkout> <commit> ở GameHub rồi test/build/push/deploy. Phiên bản online vẫn pin commit d12d7d777dac0cc99558020cff7527318fad6705. Bốn đường đua, 1 người + 5 bot, lưu kỷ lục trình duyệt.

## Kiểm thử và triển khai

Node >=24, npm ci, npm test, npm run build, npm run validate. npm run dev: SQLite local, không dùng DB production. Chrome tests: node scripts/test-three-pairs-browser.mjs, node scripts/test-instant-win-browser.mjs, node scripts/test-mate-browser.mjs, node scripts/test-moto-browser.mjs. Các fixture chỉ chạy cục bộ.

Cloudflare Worker giaitri; giữ route workers.dev miễn phí, previews tắt; D1 hiện có tien-len-mien-nam-v5. Đặt biến NODE_VERSION=24 và TIENLEN_D1_ID bằng UUID database hiện có. Build npm test && npm run build && npm run validate && npm run build:cloudflare, deploy npm run deploy:prebuilt. Không tự tạo DB, không tự chạy migration, giữ bản Worker cũ tien-len-mien-nam. Repo GitHub là nguồn triển khai; kết nối Builds tự động cần quyền riêng cho repo. Bump HUB_VERSION mỗi lần phát hành; trong GAME_RELEASES chỉ tăng version và ngày cập nhật của game có thay đổi code/luật/asset. Menu hiển thị version riêng từng tab, cả desktop và mobile.

## Tiến Lên v8.1.0: phòng công khai và hàng chờ

Phòng mới mặc định hiển thị trong danh sách công khai (chủ phòng có thể tắt); phòng cũ tiếp tục vào bằng mã. Phòng có mật khẩu mở popup khi bấm tham gia hoặc nhập mã phòng; phải nhập mật khẩu đúng mới vào sảnh trước khi bắt đầu. Phòng khóa đã bắt đầu không nhận hàng chờ. Danh sách chỉ hiển thị mã, trạng thái, số ghế/bot/người chờ; không lộ danh tính, token, bài hay mật khẩu. Phòng đang chơi còn bot có thể nhận người chờ theo FIFO, không xem bài hoặc tham gia ván hiện tại. Khi chủ phòng bắt đầu ván tiếp theo, người đang chờ còn kết nối thay thế ghế bot. Đội hình thay đổi thì lịch sử trận mới bắt đầu từ ván 1 và điểm nền mọi ghế bằng 0; nếu không thay người thì vẫn cộng dồn. Bảng điểm cũ được lưu giới hạn trên máy chủ. Hàng chờ có thể hủy hoặc hết hạn nếu mất kết nối.

Về nhất: chọn ngẫu nhiên smile_1 hoặc smile_2 một lần, đồng bộ tất cả trình duyệt. Về chót: sos_1. Hiện hoạt ảnh tại đúng ghế (cả solo và online), không lẫn cinematic chặt heo, không phát lại sau khi hết thời gian. Hai ảnh bổ sung do chủ dự án cung cấp.
## CI/CD tự động (GitHub Actions)
Push vào main kích hoạt workflow Giaitri CI/CD: npm ci, test, build, validate, build Cloudflare; chỉ sau khi toàn bộ bước thành công mới deploy. Token riêng loại Individual Workers Editor giới hạn giaitri được lưu encrypted GitHub Secret CLOUDFLARE_API_TOKEN; CLOUDFLARE_ACCOUNT_ID và TIENLEN_D1_ID là repository variables. Script deploy-ci.mjs chỉ cập nhật Worker đã tồn tại, giữ D1 binding và domain; không gọi API quản lý D1/routing. Không bật Cloudflare Builds song song với Actions. Xem trạng thái tại tab Actions.
