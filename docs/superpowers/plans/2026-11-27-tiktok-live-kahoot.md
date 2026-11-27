# Kế Hoạch Triển Khai: Game Trắc Nghiệm Kiểu Kahoot! Tương Tác TikTok Live

> **Dành cho agent triển khai:** REQUIRED SUB-SKILL: Dùng `superpowers:subagent-driven-development` (khuyến nghị) hoặc `superpowers:executing-plans` để triển khai từng task theo thứ tự. Các bước theo dõi bằng checkbox (`- [ ]`).

**Mục tiêu:** Xây dựng ứng dụng Web App local chạy bằng Node.js + WebSocket cho phép tổ chức game trắc nghiệm kiểu Kahoot! tự động hoàn toàn trên TikTok Live (khung dọc 9:16), tương tác qua bình luận, thả tim, tặng quà, kèm kho 100+ câu hỏi tiếng Việt nội bộ, nhạc nền/hiệu ứng không bản quyền, giọng đọc MC tiếng Việt (TTS) và trang quản trị + giả lập `/admin`.

**Kiến trúc:** Server Node.js ESM (Express + `ws` + `tiktok-live-connector` + `msedge-tts`) giữ toàn bộ trạng thái game trong `GameEngine` làm nguồn sự thật duy nhất, đọc/ghi kho câu hỏi và cấu hình bằng JSON nội bộ, phát sự kiện thời gian thực qua WebSocket tới 2 trang frontend HTML/CSS/JS thuần: `/play` (khung dọc 9:16 gắn OBS / TikTok LIVE Studio) và `/admin` (kết nối live, quản lý câu hỏi, chỉnh âm thanh/luật chơi, giả lập & Bot khán giả).

**Công nghệ:** Node.js v26 (ESM, `node:test`), Express, `ws`, `tiktok-live-connector`, `msedge-tts`, Vanilla HTML/CSS/JS, Web Audio API, Web Speech API (dự phòng TTS).

**Bản thiết kế (Spec):** `docs/superpowers/specs/2026-11-27-tiktok-live-kahoot-design.md`

## Ràng buộc chung (Global Constraints)
- Chạy trên macOS với Node.js v26.4.0 (`"type": "module"`), không cần bước build frontend.
- Màn hình game `/play` tỷ lệ dọc 9:16 (1080×1920), chừa vùng an toàn TikTok Live: 8% trên cùng, 25% dưới cùng, 10% mép phải nửa dưới.
- Toàn bộ giao diện người chơi, câu hỏi, thông báo và giọng đọc MC dùng tiếng Việt tự nhiên.
- Vòng lặp game tự động 100%: không bao giờ bị treo khi TikTok ngắt kết nối, gặp dữ liệu lỗi, hoặc 0 người trả lời.
- Kết nối TikTok Live qua `@username` bằng `tiktok-live-connector`, không yêu cầu TikTok Developer API key.
- Nhạc nền & hiệu ứng tự tổng hợp bằng Web Audio API (không dùng file nhạc có bản quyền); giọng đọc ưu tiên Edge Neural TTS (`vi-VN-HoaiMyNeural` / `vi-VN-NamMinhNeural`) có fallback sang Web Speech API.

## Điểm cần rà soát kỹ (Review Focus)
1. **Chống spam và chống đoán nhiều lần:** Người xem bình luận `A`, rồi `B`, rồi `C` trong cùng 1 câu → chỉ tính đáp án hợp lệ đầu tiên (`A`), bỏ qua các bình luận sau.
2. **Chống đếm trùng quà tặng dạng chuỗi (TikTok streak gifts):** Quà `giftType === 1` phát nhiều sự kiện tăng `repeatCount` cho tới khi `repeatEnd === true` → chỉ kích hoạt quyền lợi 1 lần ứng với tổng `diamondCount * repeatCount` khi kết thúc chuỗi (hoặc không tặng trùng nhiều lần).
3. **50/50 không bao giờ gạch nhầm đáp án đúng và chỉ kích hoạt 1 lần/câu:** Kể cả khi nhận burst 500 tim liên tục, chỉ gạch đúng 2 đáp án sai và giữ nguyên đáp án đúng.
4. **Hết câu hỏi hoặc lọc chủ đề rỗng:** Khi xáo hết 100+ câu sẽ tự xáo vòng mới không lỗi; khi tắt hết chủ đề hoặc file import CSV có dòng lỗi sẽ báo lỗi rõ ràng thay vì làm sập game.
5. **Chống nghẽn hàng đợi giọng đọc MC khi đông người vào:** Nhận 20 sự kiện người mới tham gia trong 2 giây → áp dụng cooldown (8s) và gộp lời chào, đồng thời cho phép thông báo tặng quà/bảng xếp hạng chen hàng ưu tiên cao hơn.

---

### Task 1: Khởi tạo dự án, Settings Store & Question Store (100+ câu hỏi tiếng Việt)

**Files:**
- Create: `package.json`
- Create: `data/settings.json`
- Create: `data/questions.json`
- Create: `server/settingsStore.js`
- Create: `server/questionStore.js`
- Test: `tests/questionStore.test.js`

**Interfaces:**
- Consumes: Không có.
- Produces:
  - `SettingsStore`: `new SettingsStore(filePath)` → `get()`, `update(partial)` trả về settings đã chuẩn hóa (`questionDurationSec: 20`, `revealDurationSec: 5`, `leaderboardDurationSec: 6`, `podiumDurationSec: 10`, `questionsPerMatch: 10`, `likeTarget: 100`, `giftMediumDiamonds: 10`, `giftLargeDiamonds: 100`, `enabledCategories: []`, `audio: { bgmEnabled, bgmVolume, sfxEnabled, sfxVolume, ttsEnabled, ttsVolume, ttsVoice, joinCooldownSec }`).
  - `QuestionStore`: `new QuestionStore(filePath)` → `getAll()`, `getCategories()`, `add(q)`, `update(id, q)`, `remove(id)`, `importJson(items)`, `importCsv(csvText)`, `nextQuestion(enabledCategories)` (xáo không lặp tới khi hết bộ).

- [ ] **Step 1: Khởi tạo repo git, `package.json` và cài dependencies**
  - Chạy `git init` (nếu chưa có) và tạo `package.json` với `"type": "module"`, script `"start": "node server/index.js"`, `"test": "node --test tests/*.test.js"`, dependencies: `express`, `ws`, `tiktok-live-connector`, `msedge-tts`.
  - Chạy `npm install` để xác nhận toàn bộ gói cài thành công trên Node v26.

- [ ] **Step 2: Viết unit test thất bại trong `tests/questionStore.test.js`**
  - Kiểm tra:
    - `validateQuestion`: chấp nhận câu có 4 đáp án + `correctIndex` 0–3; từ chối thiếu đáp án hoặc `correctIndex` ngoài 0–3.
    - `nextQuestion`: rút hết bộ không lặp lại câu nào cho tới khi hết vòng, sau đó tự xáo lại; nếu `enabledCategories` lọc rỗng thì fallback về toàn bộ kho (không throw/crash).
    - `importCsv`: parse chuẩn các cột `category,question,optionA,optionB,optionC,optionD,correct` (nhận cả `A/B/C/D`, `1/2/3/4`, `0/1/2/3`), hỗ trợ dấu phẩy trong dấu ngoặc kép, bỏ qua dòng lỗi và trả về `{ added, skipped, errors }`.
    - `add` / `update` / `remove`: lưu bền vững xuống file JSON tạm.

- [ ] **Step 3: Chạy test để xác nhận thất bại**
  - Run: `node --test tests/questionStore.test.js`
  - Expected: FAIL (module chưa tồn tại).

- [ ] **Step 4: Triển khai `server/settingsStore.js`, `server/questionStore.js`, `data/settings.json` và biên soạn 100+ câu hỏi tiếng Việt trong `data/questions.json`**
  - Chia 100+ câu hỏi tiếng Việt chuẩn xác, thú vị thành 6 chủ đề: `Kiến thức chung`, `Đố mẹo`, `Văn hóa & Giải trí`, `Địa lý & Lịch sử`, `Khoa học & Công nghệ`, `Thể thao & Đời sống`.
  - Đảm bảo mọi câu hỏi trong `data/questions.json` đều qua hàm kiểm tra hợp lệ (đúng 4 đáp án, `correctIndex` chính xác).

- [ ] **Step 5: Chạy test xác nhận pass + kiểm tra dữ liệu `data/questions.json`**
  - Run: `node --test tests/questionStore.test.js`
  - Expected: PASS toàn bộ test, xác nhận `data/questions.json` có >= 100 câu hợp lệ.

- [ ] **Step 6: Commit**
  - `git add package.json package-lock.json data/ server/settingsStore.js server/questionStore.js tests/questionStore.test.js && git commit -m "feat: initialize project, settings store, and 100+ Vietnamese question bank"`

---

### Task 2: Game Engine Tự Động (State Machine, Comment Parser, Scoring, 50/50, Gift Tiers & Voice Triggers)

**Files:**
- Create: `server/gameEngine.js`
- Test: `tests/gameEngine.test.js`

**Interfaces:**
- Consumes: `QuestionStore`, `SettingsStore`.
- Produces:
  - `parseAnswer(text)` → `0 | 1 | 2 | 3 | null`
  - `GameEngine` (extends `EventEmitter`):
    - `start()`, `stop()`, `pause()`, `resume()`, `skipPhase()`, `resetMatch()`
    - `handleComment({ userId, nickname, avatar, comment })`
    - `handleLike({ userId, nickname, likeCount })`
    - `handleGift({ userId, nickname, avatar, giftName, diamondCount, repeatCount })`
    - `handleMemberJoin({ userId, nickname, avatar })`
    - `getPublicState()` → snapshot đầy đủ cho WebSocket `state`
    - Events phát ra: `state`, `tick`, `answer_feed`, `like_progress`, `gift_event`, `voice_announce`.

- [ ] **Step 1: Viết unit test thất bại trong `tests/gameEngine.test.js`**
  - Kiểm tra:
    - `parseAnswer`: `"a"`→0, `"B!"`→1, `"2"`→1, `"c nhé"`→2, `"4."`→3, `"hello shop"`→`null`, `"anh ơi"`→`null`.
    - Chống đoán nhiều lần: cùng `userId` gửi `"A"` rồi `"B"` trong 1 câu → chỉ ghi nhận `A`.
    - Công thức điểm: `Math.round((500 + speedBonus) * streakMultiplier * giftMultiplier)` với streak cap `+50%` (`1.5x`).
    - Streak Shield: quà lớn (`>= 100` xu) cấp `x5` + 1 khiên; trả lời sai câu tiếp theo giữ nguyên streak và tiêu thụ khiên.
    - 50/50 Likes: đạt `likeTarget` gạch đúng 2 đáp án sai (không bao giờ gạch `correctIndex`), gửi thêm tim không kích hoạt lần 2.
    - Quà vừa (`10–99` xu): cấp `x3` + cộng `+5000ms` thời gian (tối đa 1 lần/câu). Quà tặng khi đang ở pha `REVEAL`/`LEADERBOARD` được lưu sang câu kế tiếp cho người tặng.
    - Chuyển pha tự động: `QUESTION` → `REVEAL` → `LEADERBOARD` → `QUESTION`, và sau câu thứ `questionsPerMatch` chuyển sang `PODIUM` rồi tự reset điểm bắt đầu trận mới (kể cả khi 0 người chơi).
    - Giọng đọc chào người mới (`handleMemberJoin`): nhận 5 người vào liên tiếp trong 1 giây → áp dụng cooldown (8s) và gộp lời chào (*"Chào mừng [Tên] và 4 bạn mới tham gia!"*), không phát 5 event rời rạc.

- [ ] **Step 2: Chạy test xác nhận thất bại**
  - Run: `node --test tests/gameEngine.test.js`
  - Expected: FAIL.

- [ ] **Step 3: Triển khai `server/gameEngine.js`**
  - Tách đồng hồ có thể inject (`nowFn` / manual `advanceTime` hoặc timer thật) để unit test chạy tức thì không cần `setTimeout` dài.
  - Phát `voice_announce` với `priority`: `'high'` (quà vừa/lớn, podium, leaderboard dẫn đầu), `'medium'` (50/50, mở đáp án, quà nhỏ), `'low'` (chào người mới đã gộp).

- [ ] **Step 4: Chạy test xác nhận pass**
  - Run: `node --test tests/gameEngine.test.js`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add server/gameEngine.js tests/gameEngine.test.js && git commit -m "feat: add automated Kahoot game engine with scoring, 50/50, gifts, and voice events"`

---

### Task 3: TikTok Live Adapter & Vietnamese TTS Service

**Files:**
- Create: `server/tiktokAdapter.js`
- Create: `server/ttsService.js`
- Test: `tests/tiktokAdapter.test.js`

**Interfaces:**
- Consumes: `tiktok-live-connector`, `msedge-tts`.
- Produces:
  - `TikTokAdapter` (extends `EventEmitter`):
    - `connect(username)`, `disconnect()`, `getStatus()` → `{ connected, connecting, username, viewerCount, error }`
    - Chuẩn hóa và phát: `comment`, `like`, `gift` (chống đếm trùng streak gift `giftType === 1` chỉ phát khi `repeatEnd === true`), `member`, `status`.
    - Tự động reconnect với backoff (3s → 6s → 12s, tối đa 5 lần) nếu đứt kết nối ngoài ý muốn; không bao giờ ném uncaught exception.
  - `TtsService`:
    - `synthesize(text, voice)` → `Promise<Buffer | null>` (MP3 buffer từ Edge Neural TTS `vi-VN-HoaiMyNeural` / `vi-VN-NamMinhNeural`, có LRU cache tối đa 100 câu trong RAM, timeout 4s và trả `null` an toàn khi offline để client fallback Web Speech API).

- [ ] **Step 1: Viết unit test thất bại trong `tests/tiktokAdapter.test.js`**
  - Dùng mock connector factory inject vào `TikTokAdapter` để kiểm tra:
    - Chống đếm trùng streak gift: `giftType: 1, repeatEnd: false, repeatCount: 1` → không phát `gift`; sau đó `giftType: 1, repeatEnd: true, repeatCount: 5, diamondCount: 1` → phát đúng 1 event `gift` với tổng 5 kim cương.
    - Quà thường (`giftType: 0` hoặc khác 1) → phát ngay 1 event `gift`.
    - Chuẩn hóa `chat`, `like`, `member`, `roomUser` (`viewerCount`).
    - Lỗi kết nối không làm crash process và cập nhật `status.error`.

- [ ] **Step 2: Chạy test xác nhận thất bại**
  - Run: `node --test tests/tiktokAdapter.test.js`
  - Expected: FAIL.

- [ ] **Step 3: Triển khai `server/tiktokAdapter.js` và `server/ttsService.js`**
  - Kiểm tra API thực tế của gói `tiktok-live-connector` và `msedge-tts` đã cài trong `node_modules` để dùng đúng class/method.

- [ ] **Step 4: Chạy test xác nhận pass**
  - Run: `node --test tests/tiktokAdapter.test.js`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add server/tiktokAdapter.js server/ttsService.js tests/tiktokAdapter.test.js && git commit -m "feat: add TikTok Live adapter with gift deduplication and Edge TTS service"`

---

### Task 4: HTTP + WebSocket Server, Simulator API & macOS Launcher

**Files:**
- Create: `server/index.js`
- Create: `start.command`
- Test: `tests/server.test.js`

**Interfaces:**
- Consumes: `SettingsStore`, `QuestionStore`, `GameEngine`, `TikTokAdapter`, `TtsService`.
- Produces:
  - `createAppServer({ port, dataDir })` → `{ app, server, start, close }` (dễ test bằng port `0`).
  - Routes:
    - `GET /` & `GET /play` → `public/index.html`
    - `GET /admin` → `public/admin.html`
    - `GET /api/state`, `POST /api/tiktok/connect`, `POST /api/tiktok/disconnect`, `POST /api/game/control`, `GET/PUT /api/settings`, `GET/POST/PUT/DELETE /api/questions`, `POST /api/questions/import`, `POST /api/simulate` (hỗ trợ `comment`, `like`, `gift`, `member`, `botCrowd`), `GET /api/tts?text=...&voice=...` (trả `audio/mpeg` hoặc `204` nếu fallback).
  - WebSocket broadcast mọi sự kiện từ `GameEngine` và `TikTokAdapter`.
  - `start.command` (chmod `+x`): mở terminal, chạy `npm start` và in link `http://localhost:3000/play` + `http://localhost:3000/admin`.

- [ ] **Step 1: Viết integration test trong `tests/server.test.js`**
  - Khởi động server ở port ngẫu nhiên (`0`) với thư mục data tạm.
  - Kiểm tra `GET /api/state` trả 200 kèm `phase` và `settings`.
  - Kiểm tra `POST /api/questions` + `GET /api/questions` + `DELETE /api/questions/:id`.
  - Kiểm tra `POST /api/simulate` (comment + like + gift) kích hoạt cập nhật trạng thái và broadcast qua WebSocket client thật.

- [ ] **Step 2: Chạy test xác nhận thất bại**
  - Run: `node --test tests/server.test.js`
  - Expected: FAIL.

- [ ] **Step 3: Triển khai `server/index.js` và `start.command`**
  - Tích hợp **Bot Crowd Simulator** chạy nền trên server khi bật từ `/admin` (tạo 15–25 người xem ảo với tên tiếng Việt + avatar SVG/DiceBear, tự động tham gia, comment A/B/C/D, thả tim và thỉnh thoảng tặng quà).

- [ ] **Step 4: Chạy toàn bộ test backend**
  - Run: `node --test tests/*.test.js`
  - Expected: PASS toàn bộ.

- [ ] **Step 5: Commit**
  - `git add server/index.js start.command tests/server.test.js && git commit -m "feat: add Express + WebSocket server, simulator endpoints, and macOS launcher"`

---

### Task 5: Màn hình Game Dọc 9:16 (`/play`), Nhạc nền Kahoot!, SFX & Hàng đợi Giọng MC

**Files:**
- Create: `public/audioEngine.js`
- Create: `public/index.html`
- Create: `public/play.css`
- Create: `public/play.js`

**Interfaces:**
- Consumes: WebSocket `ws://<host>` (`state`, `tick`, `answer_feed`, `like_progress`, `gift_event`, `voice_announce`, `tiktok_status`) và `GET /api/tts`.
- Produces:
  - Giao diện dọc 9:16 phong cách Kahoot! (nền gradient tím đậm sống động, 4 nút đáp án Đỏ/Xanh dương/Vàng/Xanh lá với biểu tượng hình học ▲ ◆ ● ■, thanh thời gian mượt, thanh tim 50/50 phát sáng, thẻ quà tặng nổi bật, pháo giấy confetti cho Podium Top 3, vùng an toàn TikTok Live).
  - `AudioEngine` (`public/audioEngine.js`):
    - Nhạc nền BGM tổng hợp kiểu Kahoot! (tăng tempo ở 5 giây cuối, auto-ducking khi MC đọc).
    - SFX riêng cho từng sự kiện (câu mới, chốt đáp án, tick-tock, 50/50, quà nhỏ/vừa/lớn, mở đáp án, podium).
    - Hàng đợi giọng đọc MC có ưu tiên (`high` > `medium` > `low`): gọi `/api/tts`, nếu lỗi/204 tự fallback sang `window.speechSynthesis` (giọng tiếng Việt).
    - Nút bật âm thanh (unlock AudioContext trên trình duyệt thường; trong OBS Browser Source tự phát được ngay).

- [ ] **Step 1: Viết `public/audioEngine.js`**
  - Triển khai BGM synthesizer loop, SFX generator, auto-ducking, và Priority TTS Queue (Edge MP3 + Web Speech fallback).

- [ ] **Step 2: Viết `public/index.html`, `public/play.css`, `public/play.js`**
  - Đảm bảo 4 màn hình chính (`QUESTION`, `REVEAL`, `LEADERBOARD`, `PODIUM`) chuyển cảnh mượt, chữ lớn sắc nét trên màn hình điện thoại 9:16, không bị khuất ở 8% trên cùng và 25% dưới cùng.
  - Tự động kết nối lại WebSocket nếu server khởi động lại.

- [ ] **Step 3: Kiểm tra cú pháp JS và render thực tế**
  - Run: `node --check public/audioEngine.js && node --check public/play.js`
  - Expected: Exit code 0 (không lỗi cú pháp).

- [ ] **Step 4: Commit**
  - `git add public/audioEngine.js public/index.html public/play.css public/play.js && git commit -m "feat: add 9:16 Kahoot play screen with BGM, SFX, and priority Vietnamese TTS"`

---

### Task 6: Trang Quản Trị & Giả Lập (`/admin`) + Kiểm Thử Tổng Thể

**Files:**
- Create: `public/admin.html`
- Create: `public/admin.css`
- Create: `public/admin.js`

**Interfaces:**
- Consumes: Toàn bộ `/api/*` REST endpoints và WebSocket để xem live log + preview trạng thái.
- Produces:
  - Giao diện quản trị gọn gàng bằng tiếng Việt gồm 4 khu vực:
    1. **Kết nối TikTok Live & Điều khiển nhanh:** Nhập `@username`, nút Kết nối / Ngắt kết nối, trạng thái mắt xem, link copy nhanh `http://localhost:3000/play` cho OBS/TikTok LIVE Studio, nút Tạm dừng / Tiếp tục / Bỏ qua câu / Reset trận.
    2. **Bộ Giả Lập & Bot Khán Giả (Test không cần live):** Nút bật/tắt **Bot Khán Giả Tự Động**, gửi nhanh bình luận `A/B/C/D`, bơm `+25/+100 tim`, thả Quà nhỏ (Hoa hồng 1 xu) / Quà vừa (Gấu 25 xu) / Quà lớn (Sư tử 200 xu), giả lập người mới vào phòng, kèm nút thử giọng MC.
    3. **Cài đặt Game & Âm thanh:** Thời gian từng pha, số câu/trận, mốc tim 50/50, mốc xu quà tặng, chọn chủ đề câu hỏi, thanh trượt âm lượng & bật/tắt riêng cho **Nhạc nền / Hiệu ứng / Giọng MC** + chọn giọng (Nữ Hoài My / Nam Minh).
    4. **Quản lý Kho Câu Hỏi:** Tìm kiếm, lọc chủ đề, thêm/sửa/xóa câu hỏi, và nhập hàng loạt bằng dán JSON hoặc chọn file CSV.

- [ ] **Step 1: Viết `public/admin.html`, `public/admin.css`, `public/admin.js`**
  - Kiểm tra cú pháp bằng `node --check public/admin.js`.

- [ ] **Step 2: Chạy toàn bộ bộ test tự động**
  - Run: `npm test`
  - Expected: Toàn bộ unit test và integration test PASS 100%.

- [ ] **Step 3: Khởi động server và kiểm thử trực quan**
  - Chạy server local, kiểm tra phản hồi `/play`, `/admin`, `/api/state`, `/api/tts`, và bật thử Bot Khán Giả để xác nhận không có lỗi runtime.

- [ ] **Step 4: Commit**
  - `git add public/admin.html public/admin.css public/admin.js && git commit -m "feat: add Vietnamese admin dashboard, question manager, and live simulator"`
