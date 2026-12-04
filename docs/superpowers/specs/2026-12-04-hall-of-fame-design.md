# Thiết kế: Vinh danh người chơi thắng nhiều trận (Hall of Fame)

## Mục tiêu & Lý do
- Ghi nhận và vinh danh những người chơi thật giành Top 1 nhiều trận trong buổi livestream, tạo động lực cạnh tranh xuyên suốt nhiều trận liên tiếp.

## Quy tắc & Lưu trữ
- Khi kết thúc trận (`_enterPodium()` trong `server/gameEngine.js`), kiểm tra người chơi Top 1 của trận: nếu **không phải bot** (`!p.isBot`) và có `score > 0`, cộng `+1` vào số trận thắng (`wins`) của `userId` đó trong `this.matchWinners` (lưu trong bộ nhớ theo phiên live).
- Không ghi nhận bot vào bảng vinh danh.

## Giao diện & Dữ liệu
- **`server/gameEngine.js`**:
  - Thêm `this.matchWinners` (`Map<userId, { userId, nickname, avatar, wins, lastWinMatch, totalScore }>`) và method `getHallOfFame(limit = 5)` sắp xếp theo `wins` giảm dần (hòa thì ưu tiên người thắng gần nhất / tổng điểm cao hơn).
  - Đính kèm `wins` vào mỗi phần tử trả về của `getLeaderboard(...)` (bao gồm `podium`).
  - Trả thêm `hallOfFame: this.getHallOfFame(5)` trong `getPublicState()`.
- **`src/pages/PlayStage.jsx`**:
  - **Màn `PODIUM`**: Nếu người chơi trong Top 3 có `wins > 0`, hiển thị huy hiệu `🏆 {wins} trận thắng` ngay trên thẻ Top 3.
  - **Màn `INTERMISSION`**: Khi `gameState.hallOfFame?.length > 0`, hiển thị card **"Vua Thắng Trận"** liệt kê tối đa 5 người thắng nhiều trận nhất (avatar, tên, số trận thắng nổi bật cho hạng 1).

## Phạm vi không làm
- Không tạo thêm phase mới.
- Không lưu file ra ổ cứng (reset khi khởi động lại server).
