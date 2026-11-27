# Bản Thiết Kế: Game Trắc Nghiệm Kiểu Kahoot! Tương Tác TikTok Live

## 1. Mục đích & Lý do
Xây dựng một trò chơi trắc nghiệm tương tác kiểu **Kahoot!** chạy **tự động hoàn toàn** dành riêng cho **TikTok Live** (tỷ lệ dọc 9:16). Người xem livestream chính là người chơi — tham gia trực tiếp qua **bình luận**, **thả tim**, và **tặng quà** mà không cần cài ứng dụng hay mở đường link ngoài.

Chủ kênh chạy ứng dụng ngay trên máy tính cá nhân (macOS), gắn màn hình game làm **Browser Source** trong OBS hoặc TikTok LIVE Studio, nhập `@username` đang live, và để game tự động vận hành liên tục theo từng trận đấu nhằm kéo bình luận và giữ chân người xem.

## 2. Mục tiêu, Ngoài phạm vi & Điều cần tránh

### Mục tiêu
- **Vòng lặp game tự động hoàn toàn:** Tự chuyển mạch mượt mà giữa các pha: `CÂU HỎI` → `MỞ ĐÁP ÁN` → `BẢNG XẾP HẠNG` → câu tiếp theo; sau mỗi trận (mặc định 10 câu) hiện màn hình `VINH DANH TOP 3 (PODIUM)` rồi tự động reset điểm bắt đầu trận mới.
- **Tận dụng rõ ràng cả 3 tương tác TikTok Live:**
  - **Bình luận:** Người xem gõ `A`/`B`/`C`/`D` hoặc `1`/`2`/`3`/`4` để chọn đáp án. Chỉ tính câu trả lời hợp lệ đầu tiên của mỗi người trong từng câu.
  - **Thả tim:** Thanh tiến độ tim chung của cả phòng cho từng câu. Đạt mốc (mặc định 100 tim) sẽ tự kích hoạt trợ giúp **50/50** (gạch bỏ 2 đáp án sai).
  - **Tặng quà:** Chia theo 3 mốc giá trị xu/kim cương với quyền lợi cụ thể (nhân điểm x2/x3/x5, cộng thêm +5 giây cho cả phòng, khiên giữ chuỗi streak, kèm hiệu ứng & âm thanh nổi bật hiện avatar người tặng).
- **Kho câu hỏi tiếng Việt nội bộ chất lượng:** Tích hợp sẵn 100+ câu hỏi trắc nghiệm tiếng Việt thuộc nhiều chủ đề gần gũi, lưu trong file JSON nội bộ, tự xáo trộn không lặp cho đến khi hết bộ, đồng thời cho phép xem/thêm/sửa/xóa và nhập hàng loạt (JSON/CSV) ngay trên trang quản trị.
- **Kiểm thử dễ dàng trước khi lên live:** Trang quản trị (`/admin`) tích hợp sẵn **Bộ Giả Lập (Simulator)** và chế độ **Bot khán giả tự động** để chạy thử bình luận, thả tim, tặng quà và xem toàn bộ trận đấu ngay trên máy mà không cần bật TikTok Live thật.
- **Giao diện dọc 9:16 chuẩn TikTok Live:** Phong cách Kahoot! rực rỡ, chữ lớn dễ đọc trên điện thoại, chừa vùng an toàn cho khung chat và các nút bên phải của TikTok, kèm **nhạc nền kiểu Kahoot!, hiệu ứng âm thanh (SFX), và giọng đọc MC tiếng Việt (TTS)** thông báo sự kiện trực tiếp.

### Ngoài phạm vi (Không làm ở bản này)
- Không dùng AI sinh câu hỏi tự động (người dùng đã chọn kho câu hỏi nội bộ).
- Không triển khai lên server đám mây / không làm hệ thống đăng nhập nhiều tài khoản.
- Không đóng gói thành ứng dụng Desktop Electron.
- Không tích hợp thanh toán hay đổi thưởng tiền thật.

### Điều cần tránh (Anti-Goals)
- **Không bao giờ treo hoặc sập giữa phiên live:** Nếu kết nối TikTok Live bị ngắt, gặp dữ liệu lỗi, hoặc không có người xem nào trả lời, vòng lặp game vẫn phải chạy trơn tru.
- **Không phụ thuộc bước duyệt TikTok Developer API:** Kết nối trực tiếp qua `@username` bằng `tiktok-live-connector`, không cần đăng ký ứng dụng phức tạp.
- **Không bị khuất nội dung trên điện thoại:** Không đặt đáp án hay thông tin quan trọng vào vùng bị che bởi khung bình luận (25% dưới cùng) và cụm nút tương tác (mép phải) của TikTok Live.

## 3. Các hướng kỹ thuật đã cân nhắc

| Hướng tiếp cận | Mô tả | Đánh đổi | Quyết định |
| :--- | :--- | :--- | :--- |
| **A. Web App Local (Node.js + WebSocket)** | Server Node.js dùng `tiktok-live-connector`, Express và `ws`, phục vụ `/play` (màn hình dọc 9:16 cho OBS/TikTok LIVE Studio) và `/admin` (kết nối live, quản lý câu hỏi, giả lập). | Nhẹ, hình ảnh nét căng qua Browser Source, tương thích tốt với Node v26 có sẵn trên máy, dễ tùy biến. Khởi động gọn qua file click đúp `start.command`. | **Đã chọn** |
| **B. Ứng dụng Desktop (Electron)** | Đóng gói lõi Hướng A thành file `.app` macOS. | Mở như app thường nhưng nặng RAM/CPU khi chạy cùng OBS/LIVE Studio, quay cửa sổ kém linh hoạt hơn Browser Source. | Loại |
| **C. Backend Python (`TikTokLive`) + Web** | Server Python FastAPI/WebSocket + giao diện web. | Máy đang dùng Python 3.9.6 khá cũ, dễ vướng lỗi tương thích với bản mới của `TikTokLive`. | Loại |

## 4. Luật chơi & Cơ chế chi tiết

### 4.1 Vòng lặp tự động (State Machine)
1. **`QUESTION` — Đang hỏi (mặc định 20 giây):**
   - Hiển thị tiến độ trận (`Câu 3 / 10`), nhãn chủ đề, nội dung câu hỏi, 4 thẻ đáp án màu đặc trưng (`A` Đỏ, `B` Xanh dương, `C` Vàng, `D` Xanh lá), thanh đếm ngược, số lượng người đã trả lời và **Thanh tim 50/50**.
   - Khi có người bình luận hợp lệ, thanh thông báo nhỏ hiện avatar + tên người vừa chốt đáp án (nhưng **không lộ** họ chọn đáp án nào để tránh nhìn nhau).
   - Nếu lượng tim đạt mốc trước khi hết giờ (và chưa dùng 50/50 ở câu này), 2 đáp án **sai** ngẫu nhiên sẽ bị gạch mờ kèm hiệu ứng + âm thanh.
2. **`REVEAL` — Mở đáp án (mặc định 5 giây):**
   - Khóa đáp án, làm nổi bật đáp án đúng, làm mờ 3 đáp án sai, hiển thị biểu đồ cột số lượng / tỷ lệ người chọn từng đáp án `A/B/C/D`.
   - Vinh danh **Top 3 trả lời đúng nhanh nhất** câu vừa rồi kèm điểm cộng.
3. **`LEADERBOARD` — Bảng xếp hạng (mặc định 6 giây):**
   - Hiển thị **Top 5 người chơi** dẫn đầu trận hiện tại với avatar TikTok, tên hiển thị, tổng điểm, điểm vừa cộng và chuỗi thắng liên tiếp (`🔥 3`).
4. **`PODIUM` — Vinh danh chung cuộc (mặc định 10 giây, sau mỗi `questionsPerMatch` câu — mặc định 10 câu):**
   - Bục vinh quang Top 3 (Hạng 1 / 2 / 3 kèm vương miện, pháo giấy confetti và nhạc chúc mừng) + thống kê trận đấu.
   - Sau khi đếm hết 10 giây, tự động reset bảng điểm trận và bắt đầu trận mới.

*(Khi chưa có ai trả lời hoặc chưa kết nối live, game vẫn tự động chạy tiếp qua các câu để màn hình live luôn sinh động.)*

### 4.2 Quy tắc đọc bình luận (Comment Parsing)
- Chuẩn hóa chuỗi bình luận: bỏ khoảng trắng đầu/cuối, chuyển in hoa, bỏ dấu câu ở đầu.
- Hợp lệ khi bắt đầu bằng một ký tự đáp án độc lập (`A`, `B`, `C`, `D` hoặc `1`, `2`, `3`, `4` — quy đổi `1→A`, `2→B`, `3→C`, `4→D`), theo sau là hết câu, khoảng trắng hoặc dấu câu.
  - Ví dụ hợp lệ: `"a"`, `"B!"`, `"2"`, `"c nhé"`, `"A."` → nhận `A`, `B`, `B`, `C`, `A`.
  - Bình luận trò chuyện thường (ví dụ `"chào shop"`, `"hay quá"`, `"anh ơi"`) sẽ bị bỏ qua.
- **Tính đáp án đầu tiên:** Mỗi `userId` chỉ được ghi nhận 1 lần trả lời hợp lệ đầu tiên cho mỗi câu hỏi (tránh spam đoán cả 4 chữ).

### 4.3 Công thức tính điểm
Khi trả lời **đúng**:
- **Điểm cơ bản:** `500`
- **Điểm tốc độ:** `Math.round(500 * (thời_gian_còn_lại / tổng_thời_gian))` (từ `0` đến `500`)
- **Hệ số chuỗi đúng (Streak):** Từ câu đúng liên tiếp thứ 2 trở đi cộng `+10%` mỗi cấp, tối đa `+50%` (ví dụ chuỗi 2 = `1.1x`, chuỗi 6 trở lên = `1.5x`).
- **Hệ số quà tặng (Gift Multiplier):** Lấy hệ số quà cao nhất người chơi đang có cho câu đó (mặc định `1x`, hoặc `2x` / `3x` / `5x`).
- **Tổng điểm nhận được:** `Math.round((500 + điểm_tốc_độ) * hệ_số_streak * hệ_số_quà)`

Khi trả lời **sai** hoặc **không trả lời**:
- `0` điểm.
- Chuỗi streak bị đặt lại về `0`, **trừ khi** người chơi đang có **Khiên giữ streak (Streak Shield)** (sẽ tiêu thụ 1 khiên để giữ nguyên chuỗi).

### 4.4 Quy tắc Thả tim & Tặng quà
- **Thả tim (`like`):** Cộng dồn `likeCount` vào thanh tim của câu hiện tại. Khi `likes >= likeTarget` (mặc định `100`, chỉnh được trong `/admin`), kích hoạt **50/50** (tối đa 1 lần/câu).
- **Tặng quà (`gift`):** Tính theo tổng giá trị kim cương `diamondCount * repeatCount` (xử lý chống đếm trùng đối với quà tặng theo chuỗi `giftType === 1` bằng `repeatEnd` hoặc chênh lệch `repeatCount`):
  - **Quà nhỏ (`1–9` kim cương, vd Hoa hồng):** Tặng người gửi **nhân `x2` điểm** (áp dụng cho câu hiện tại nếu đang ở pha `QUESTION`, hoặc tự động lưu sang câu kế tiếp nếu đang mở đáp án/bảng xếp hạng) + hiện thẻ thông báo nổi kèm avatar.
  - **Quà vừa (`10–99` kim cương):** Tặng người gửi **nhân `x3` điểm** + cộng thêm **`+5 giây`** cho đồng hồ câu hiện tại (tối đa 1 lần/câu) + banner hiệu ứng nổi bật.
  - **Quà lớn (`100+` kim cương):** Tặng người gửi **nhân `x5` điểm** + **`1 Khiên giữ streak`** + hiệu ứng chúc mừng toàn màn hình kèm avatar và âm thanh đặc biệt.

### 4.5 Hệ thống Âm thanh, Nhạc nền & Giọng đọc MC (TTS)
Game có hệ thống âm thanh 3 lớp độc lập, đều chỉnh được âm lượng và bật/tắt riêng trong `/admin`:
1. **Nhạc nền kiểu Kahoot! (BGM không bản quyền):**
   - Giai điệu vui nhộn, sôi động tự tổng hợp bằng Web Audio API (100% không lo dính bản quyền TikTok), tự động **tăng nhịp (tempo)** trong 5 giây cuối mỗi câu hỏi để tạo kịch tính.
   - Hỗ trợ **Auto-Ducking:** tự động hạ nhỏ nhạc nền khi giọng MC đang đọc rồi tăng lại mượt mà.
2. **Nhạc hiệu ứng (SFX):**
   - Hiệu ứng riêng cho từng khoảnh khắc: hiện câu hỏi mới, tiếng *ting* khi có người chốt đáp án, tiếng *tick-tock* 5 giây cuối, tiếng bùng nổ **50/50**, tiếng chuông quà nhỏ / kèn fanfare quà vừa & lớn, tiếng mở đáp án, và nhạc pháo hoa chúc mừng Podium Top 3.
3. **Giọng đọc MC tiếng Việt (TTS) có hàng đợi ưu tiên & chống spam:**
   - **Nguồn giọng:** Ưu tiên giọng Neural tiếng Việt tự nhiên kiểu TikTok (`vi-VN-HoaiMyNeural` / `vi-VN-NamMinhNeural` qua Edge TTS ở server, có cache các câu cố định), và **tự động dự phòng (fallback)** sang Web Speech API tích hợp sẵn của trình duyệt/macOS nếu mất mạng.
   - **Các tình huống MC tự động đọc:**
     - **Tặng quà (Ưu tiên cao):** *"Cảm ơn [Tên] đã tặng [Tên quà], kích hoạt nhân [X] điểm!"* (kèm thông báo +5 giây hoặc khiên giữ chuỗi nếu là quà vừa/lớn).
     - **Bảng xếp hạng & Bục vinh danh (Ưu tiên cao):** *"Hiện tại [Tên] đang dẫn đầu với [X] điểm!"* ở pha Leaderboard; và đọc tên Top 3 nhà vô địch ở pha Podium.
     - **Mở trợ giúp 50/50 & Mở đáp án (Ưu tiên trung bình):** *"Cả phòng đã đủ tim, mở trợ giúp 50/50!"*, *"Hết giờ! Đáp án đúng là [A/B/C/D]!"*.
     - **Người chơi mới tham gia (Ưu tiên thấp + chống spam):** Khi người chơi lần đầu tham gia trong trận (hoặc sự kiện `member` vào phòng), MC chào *"Chào mừng [Tên] vừa tham gia!"*. Để tránh đọc dồn khi đông người, hệ thống áp dụng **cooldown (mặc định 8 giây/lần)** và tự gộp nếu nhiều người vào cùng lúc (*"Chào mừng [Tên] và 3 bạn mới tham gia!"*), đồng thời bỏ qua các câu chào cũ nếu hàng đợi đã có thông báo ưu tiên cao hơn.

## 5. Kiến trúc hệ thống & Cấu trúc thư mục

```text
livestream/
├── package.json
├── start.command                # File click đúp trên macOS để khởi động server & hiện đường dẫn
├── server/
│   ├── index.js                 # Express HTTP + WebSocket server + REST API
│   ├── gameEngine.js            # Máy trạng thái tự động, tính điểm, 50/50, hiệu ứng quà, xáo bài
│   ├── tiktokAdapter.js         # Bọc thư viện tiktok-live-connector (tự kết nối lại, chuẩn hóa sự kiện)
│   ├── ttsService.js            # Sinh giọng đọc tiếng Việt (Edge Neural TTS + bộ nhớ đệm)
│   ├── questionStore.js         # Đọc/ghi/kiểm tra/nhập (JSON & CSV) cho data/questions.json
│   └── settingsStore.js         # Đọc/ghi cấu hình lưu tại data/settings.json
├── data/
│   ├── questions.json           # Kho 100+ câu hỏi tiếng Việt phân theo chủ đề
│   └── settings.json            # Cấu hình mặc định
├── public/
│   ├── index.html               # Màn hình game dọc 9:16 (/ và /play) gắn OBS / TikTok LIVE Studio
│   ├── play.css                 # Giao diện dọc 9:16 với vùng an toàn TikTok Live & hoạt ảnh
│   ├── play.js                  # Client WebSocket, dựng giao diện, confetti, âm thanh Web Audio API
│   ├── admin.html               # Trang quản lý & giả lập (/admin)
│   ├── admin.css
│   └── admin.js                 # Kết nối TikTok, CRUD/Import câu hỏi, Cài đặt, Giả lập & Bot khán giả
└── tests/
    ├── gameEngine.test.js       # Unit test cho vòng lặp, đọc comment, tính điểm, 50/50, quà tặng
    └── questionStore.test.js    # Unit test cho nhập JSON/CSV, kiểm tra dữ liệu, xáo câu hỏi không lặp
```

### Các quyết định kỹ thuật mặc định
- **Môi trường chạy:** Node.js ESM (`"type": "module"`), Express, `ws`, `tiktok-live-connector`.
- **Frontend:** HTML/CSS/JS thuần — không cần bước build phức tạp, khởi động tức thì, cực nhẹ khi chạy song song OBS/TikTok LIVE Studio.
- **Âm thanh & Giọng đọc:** Nhạc nền BGM kiểu Kahoot! và SFX tổng hợp bằng Web Audio API (không lo bản quyền nhạc TikTok), kết hợp giọng đọc tiếng Việt tự nhiên qua Edge Neural TTS (`vi-VN-HoaiMyNeural` / `vi-VN-NamMinhNeural`) với fallback Web Speech API. Có auto-ducking giảm nhạc nền khi MC nói và điều chỉnh âm lượng độc lập từng kênh trong `/admin`.
- **Vùng an toàn TikTok Live (khung 9:16 — 1080×1920):**
  - **8% trên cùng:** Chừa trống cho thanh thông tin chủ kênh & số mắt xem của TikTok.
  - **65% giữa màn hình:** Khu vực chính hiển thị câu hỏi, 4 đáp án, đồng hồ, thanh tim 50/50, bảng xếp hạng/bục vinh danh.
  - **25% dưới cùng:** Giữ thoáng (chỉ đặt hướng dẫn nhỏ hoặc dòng người mới trả lời) để khung bình luận TikTok không che mất đáp án.
  - **10% mép phải (nửa dưới):** Tránh đặt chữ quan trọng phía sau cụm nút tim/chia sẻ của TikTok.

## 6. Định dạng kho câu hỏi

Mỗi câu hỏi trong `data/questions.json`:
```json
{
  "id": "q-001",
  "category": "Kiến thức chung",
  "question": "Thủ đô của nước Úc là thành phố nào?",
  "options": ["Sydney", "Melbourne", "Canberra", "Perth"],
  "correctIndex": 2
}
```
- `options`: Luôn gồm đúng 4 chuỗi không rỗng (tương ứng `A`, `B`, `C`, `D`).
- `correctIndex`: Số nguyên từ `0` đến `3`.
- Hỗ trợ nhập hàng loạt CSV trong `/admin` theo cột: `category,question,optionA,optionB,optionC,optionD,correct` (cột `correct` chấp nhận `A/B/C/D`, `1/2/3/4` hoặc `0/1/2/3`).

## 7. Giao tiếp REST API & WebSocket

### REST API (phục vụ `/admin`)
- `GET /api/state` — Trạng thái game hiện tại, trạng thái kết nối TikTok, cấu hình.
- `POST /api/tiktok/connect` — `{ username }` → kết nối `tiktok-live-connector`.
- `POST /api/tiktok/disconnect` — Ngắt kết nối phiên live.
- `POST /api/game/control` — `{ action: "pause" | "resume" | "skip" | "resetMatch" }`.
- `GET /api/settings` & `PUT /api/settings` — Đọc/cập nhật thời gian các pha, số câu mỗi trận, mốc tim 50/50, chủ đề bật/tắt, mốc kim cương quà tặng.
- `GET /api/questions`, `POST /api/questions`, `PUT /api/questions/:id`, `DELETE /api/questions/:id`, `POST /api/questions/import` — Quản lý & nhập kho câu hỏi.
- `POST /api/simulate` — `{ type: "comment" | "like" | "gift" | "botCrowd", payload }` — Đẩy sự kiện giả lập vào thẳng `GameEngine` qua cùng luồng xử lý với sự kiện TikTok thật.

### WebSocket (`ws://localhost:3000`)
- Server phát sự kiện thời gian thực:
  - `state` — Toàn bộ trạng thái khi mới kết nối và mỗi lần chuyển pha.
  - `tick` — Cập nhật đồng hồ và số lượng người trả lời định kỳ (250ms–500ms) trong pha `QUESTION`.
  - `answer_feed` — `{ user, avatar }` khi có người chốt đáp án hợp lệ (không tiết lộ chữ cái đã chọn).
  - `like_progress` — `{ likes, target, fiftyFiftyTriggered, eliminatedIndices }`.
  - `gift_event` — `{ user, avatar, giftName, diamonds, tier, effectText }`.
  - `voice_announce` — `{ id, text, priority, category }` kích hoạt hàng đợi giọng đọc MC phía client (lấy audio từ `/api/tts` hoặc fallback Web Speech).
  - `tiktok_status` — `{ connected, username, viewerCount, error }`.

## 8. Phần để lập trình viên linh hoạt khi triển khai
- Chi tiết màu sắc, font chữ, hoạt ảnh theo phong cách Kahoot! hiện đại, độ tương phản cao.
- Biên soạn sẵn 100+ câu hỏi tiếng Việt chuẩn xác, thú vị thuộc 5–6 chủ đề.
- Xử lý tương thích phiên bản `tiktok-live-connector` trên Node v26 và hiển thị thông báo lỗi rõ ràng trên `/admin` nếu kênh chưa live hoặc bị TikTok giới hạn tốc độ.
