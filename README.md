# AnhemBanker · Game Hub

Năm tab độc lập trên cùng một Worker. `/` là Tiến Lên Miền Nam, `/ludo` là Cờ cá ngựa (2–4 người, một xúc xắc, luật thang 3–6), `/chess` là Cờ vua và `/xiangqi` là Cờ tướng (2 người); /moto là Đua xe máy Moto Rush (1 người + 5 bot). Chọn **Luyện với bot** để chơi ngay, hoặc **Tạo phòng online** rồi chép link cho bạn bè. Tất cả chỉ để giải trí, không dùng tiền thật.

## Tổ chức source

- `worker/index.js`: router; URL, API và dữ liệu Tiến Lên hiện có được giữ nguyên.
- `worker/games/tien-len/{engine,api,client,page}.js`: luật/AI, API, tương tác trình duyệt và giao diện Tiến Lên.
- `worker/games/{ludo,chess,xiangqi}.js`: một module mỗi game gồm luật, khởi tạo, các nước hợp lệ, bot, bàn cờ, CSS và hướng dẫn. Client chỉ nhận module của game đang mở.
- `worker/shared/navigation.js`: năm tab. `board-page.js` và `board-client.js`: sảnh, phòng chờ, bot, bàn chơi, chia sẻ link, chat và khôi phục ghế trong cùng tab trình duyệt.
- `worker/shared/rooms.js`: API có thẩm quyền dưới `/board/api/<game>/`. D1 giữ phòng tại `board:<game>:<code>` trong bảng `rooms` hiện có; ghế xác thực theo token, cập nhật có điều kiện theo revision. Chat không làm mất nước đang chọn. Bỏ tab xuống nền sẽ tạm dừng polling; bot online hành động theo nhịp poll của phòng. Máy chủ tự gieo xúc xắc, không nhận điểm xúc xắc từ client. Không cần migration mới.
- `scripts/test.mjs`: hồi quy Tiến Lên; `tests/`: luật từng game và kiểm thử phòng online nhiều người; `scripts/smoke-pages.mjs`: chạy JavaScript trích từ HTML đã đóng gói. Phòng chess dùng luật giải trí, không đồng hồ; xiangqi dùng hòa đơn giản khi lặp lại/kéo dài, không phân xử trường chiếu thi đấu. Từng màn có luật đầy đủ.
- `npm ci && npm test` (Node 24); `npm run dev` khởi chạy preview với SQLite bộ nhớ. `npm run build && npm run validate` tạo và kiểm thử `dist/server/index.js` (một ESM). Build dùng Vite không minify vì hàm luật/UI còn được gửi chạy nguyên bản trên trình duyệt. Xem mục Cloudflare bên dưới để dùng pipeline build/prebuilt và **D1 cũ**.

## Tiến Lên Miền Nam


Web game giải trí, phòng bốn người qua mã phòng và chế độ luyện tập với ba bot. Server Worker xác thực ghế và lượt, chỉ trả bài riêng của ghế đang đăng nhập. Đồng bộ theo revision và kiểm tra nguyên tử bằng D1. Phòng không hoạt động 24 giờ hết hạn. Không cược, tiền, xu hoặc giao dịch.

`npm test`: luật, 100 ván bot và một ván qua API bốn ghế; `npm run dev`: preview cục bộ bằng SQLite in-memory; `npm run build` và `npm run validate`: đóng gói Worker + migration D1.

Luật được ghi trong bảng Luật chơi; hỗ trợ tới trắng ngay khi chia bài, chưa tính thối bài/đền.

## Cập nhật
Chủ phòng nhập timeout 10–180 giây, 0 để tắt. Đồng hồ dùng thời gian máy chủ; khi hết hạn trạng thái tự tiến qua polling của người trong phòng, tự bỏ lượt khi có bài trên bàn, tự đánh lá nhỏ nhất hợp lệ khi bắt đầu vòng. Chat chỉ dành cho ghế trong phòng, tối đa 240 ký tự/tin và giữ 60 tin gần nhất trong phòng. Tứ quý/3 hoặc 4 đôi thông chặt heo tạo thông báo hoạt ảnh đồng bộ bằng sự kiện game. Giữ nguyên điều kiện chặt và luật chơi. Không gửi chat ra ngoài phòng.

## Bàn 2–4 ghế linh hoạt
Chủ phòng được thêm/xóa bot, đóng/mở ghế chưa dùng trước khi bắt đầu. Mọi ghế chưa có người hoặc bot cần đóng; tối thiểu 2 ghế chơi. Mỗi ghế 13 lá, phần dư không dùng. Ván đầu lá thấp nhất thực tế đã chia mở lượt, ván tiếp người thắng mở lượt. Bot phía máy chủ tự chọn nước hợp lệ khi tới lượt, không cần tài khoản hay thời gian chờ của người thật. Không thể sửa ghế giữa ván.

## Xếp hạng và điểm
Tới trắng ngay khi chia đủ 13 lá: cả bốn lá 2 hoặc sáu đôi thuộc sáu hạng khác nhau (tứ quý tính một đôi). Nếu nhiều người cùng đạt, xét lần lượt từ người sẽ mở lượt theo chiều chơi. Người thắng nhận +N−1 điểm, mỗi đối thủ −1 điểm với N ghế chơi; ván kết thúc ngay, không áp dụng điểm hạng thường, thua trắng −4 hay chặt heo. Điểm và lý do lưu bảng theo ván; bài riêng của đối phương vẫn được giấu.
Mỗi vòng chặn được reset khi mọi đối thủ hợp lệ đã bỏ; người đánh cuối mở mới tự do, nếu người đó đã về, ghế còn bài kế tiếp mở vòng. Bàn sáng vàng ở lượt bản thân, đỏ trong 5 giây cuối. Một ván tiếp tục đến khi xếp hạng tất cả ghế; nhất +2, nhì +1, thứ ba -1, chót -2, ưu tiên mức chót ở bàn 2/3 người. Khi có người về nhất, mọi đối thủ giữ nguyên 13 lá bị xếp đồng hạng chót với -4 điểm và không thể tham gia lượt nữa. Điểm tùy chỉnh heo đen/đỏ (0–100, mặc định 1/2) được chuyển từ người bị chặt sang người chặt cho từng lá heo theo bộ hợp lệ. Điểm là điểm giải trí, không giá trị tiền. Bảng điểm có mỗi ván một dòng, dòng tổng gồm điểm ván hiện tại; lưu qua các ván mới cùng một phòng.

## Hiện/ẩn số lá đối phương
Tùy chọn khi tạo phòng mặc định bật. Khi tắt, API chỉ trả số lá của chính ghế yêu cầu (số lá đối phương là null); giao diện không hiển thị số hoặc mặt lưng bài theo số lá đối phương. Bài đã đánh, lượt chơi, lịch sử công khai và xếp hạng vẫn giữ nguyên. Không thay đổi giữa các ván; phòng cũ mặc định hiện số lá, luyện tập không thay đổi.

## AI phối hợp khi luyện tập 1 người + 3 bot
Chỉ kích hoạt nếu bàn đủ bốn ghế, đúng một người thật và người đó còn tham gia ván. Ba bot dùng chung thông tin bài của chính các bot và các lá công khai đã đánh; không đọc danh tính lá bài trên tay người thật, không hoán đổi lá hay sửa bài đã chia. Ưu tiên bộ chặt heo hợp lệ của người thật, giữ lượt cho đồng đội, nhường cho bot có thể về trước, và chặn/giành lượt nếu người thật còn 1–3 lá. Khi người thật đã xếp hạng hoặc có nhiều người thật, trở lại AI cũ. Không gửi thông tin bài của bot qua API. Áp dụng cho luyện tập và phòng online một người + ba bot, điểm và luật chơi không đổi.

## Triển khai Cloudflare từ GitHub
- Worker đích: `giaitri`; URL mới: https://giaitri.anhembanker.workers.dev/. Worker cũ `tien-len-mien-nam` và URL cũ https://tien-len-mien-nam.anhembanker.workers.dev/ không bị xóa hoặc đổi cấu hình bởi lần triển khai này.
- Dùng Node.js 24 và `npm ci`. Trong Workers & Pages > Worker > Settings > Builds, kết nối repo này, production branch `main`, root `/`. Tắt Previews để không dùng chung database production.
- Build variables: `NODE_VERSION=24`, `TIENLEN_D1_ID` = UUID của database D1 hiện có `tien-len-mien-nam-v5` (không đưa token hay UUID vào repo).
- Build command: `npm test && npm run build && npm run validate && npm run build:cloudflare`. Deploy command: `npm run deploy:prebuilt`.
- Cấu hình `cloudflare.config.ts` đặt tên Worker mới `giaitri`, vẫn bật route miễn phí workers.dev và dùng binding DB cũ. Không cần mua domain. Hai Worker dùng cùng database để giữ phòng Tiến Lên; token ghế trong trình duyệt thuộc riêng từng origin. Thiếu UUID thì build dừng, không tự tạo DB mới. Dependency được khóa trong package-lock.json. Không chạy migration tự động và không sửa dữ liệu phòng khi deploy.
- Chạy local để chơi thử bằng `npm run dev` (SQLite tạm, không dùng D1 production).

## Hiệu ứng 3 đôi thông
Video VP9 alpha 640×360, 24 fps, 8 giây, không có âm thanh; tối ưu từ file hiệu ứng đã tạo theo đoạn tham chiếu Thỏ Bảy Màu – Thần Bài Miền Tây (https://www.youtube.com/watch?v=U_6xHKGf3Ho, 14:42–14:50 và 13:39–13:41), bổ sung hoạt ảnh cháy nổ. Tài nguyên hình gốc thuộc chủ sở hữu tương ứng. Module media chỉ phục vụ URL phiên bản hóa, hỗ trợ HTTP Range/cache. Không cần tải từ YouTube, CDN, hay gọi dịch vụ bên ngoài khi chơi; hiệu ứng mở màn cinematic đồng bộ; lượt tiếp tục khi cinematic kết thúc. Tứ quý và 4 đôi thông vẫn dùng thông báo cũ. Browser không hỗ trợ VP9 hoặc bật giảm chuyển động vẫn thấy thông báo điểm chặt heo.

## Đua xe máy Moto Rush
Source gốc riêng: mrduck9999/moto-rush-offline (repo riêng, không cần quyền truy cập repo đó để chạy web). GameHub lưu bản phát hành HTML đã đóng gói từ commit cụ thể trong worker/games/moto-release.js, cùng lớp giao diện moto-page.js. Để đồng bộ phiên bản mới: clone/pull repo Moto Rush, chạy node tests.cjs và node build-offline.cjs ở repo đó, commit/push HTML cùng source; ở đây chạy node scripts/sync-moto.mjs <đường-dẫn-checkout-Moto> <commit> rồi test/build/push/deploy. Không tải source từ GitHub lúc người chơi mở game. Game chạy một người + 5 bot, 4 đường đua ngày/đêm, lưu kỷ lục tại trình duyệt; các game phòng online khác vẫn giữ nguyên.

### Cinematic chặt heo
Khi chặt heo, server ghi mốc mở và kết thúc cùng lượt đánh/điểm; mọi client che toàn bộ bàn bằng màn đen, khóa tương tác. 3 đôi thông: 1,1 giây đồng bộ + video 8 giây; tứ quý và các bộ đôi thông khác: 1,1 giây + hiệu ứng chung 2,3 giây. Timeout và bot bắt đầu tính lại sau mốc kết thúc, không phụ thuộc việc client phát được video. Vào lại giữa chừng chỉ xem thời gian còn lại. Không đổi luật và điểm chặt heo.
