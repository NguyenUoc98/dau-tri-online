# Thiết kế: Màn kết quả trận 3D (Podium) & Bỏ chú giải dưới bục

## Mục tiêu & Lý do
- Nâng cấp màn kết quả trận (`phase === 'PODIUM'`) từ bục HTML/CSS giả lập 3D sang bục vinh danh 3D thật bằng Three.js, đồng bộ với nền thành phố isometric của `ArenaBackground`.
- Bỏ hẳn khung chú giải/đếm ngược ở `<footer>` phía dưới bục vinh danh Top 3 để giao diện gọn, thoáng và tập trung hoàn toàn vào Top 3 trên livestream.

## Phạm vi
- **Làm**:
  - Dựng cụm bục Top 3 bằng Three.js (hạng 2 bên trái, hạng 1 ở giữa cao nhất, hạng 3 bên phải) với khối hộp có chiều sâu, nắp/viền màu vàng (`#f2a91a`), bạc (`#b8c2d3`), đồng (`#d9874a`), đổ bóng mềm trên sân khấu, và hiệu ứng trồi lên theo thứ tự 3 → 2 → 1.
  - Bổ sung chi tiết vinh danh 3D (cúp/vương miện 3D hoặc hào quang nhẹ trên bục hạng 1) cùng confetti 3D sẵn có; tạm ẩn 4 khối đáp án A/B/C/D khi đang ở `podium` để nhường không gian sân khấu.
  - Giữ phần thông tin người chơi (avatar TikTok, nickname, điểm `CountUp`, vương miện hạng 1) bằng HTML/Motion overlay đặt khít phía trên đỉnh mỗi bục 3D (tính tọa độ chiếu 2D từ Three.js hoặc neo chuẩn theo góc camera) để chữ tiếng Việt và ảnh luôn sắc nét, không bị lỗi CORS.
  - Xóa hoàn toàn khối card `phase === 'PODIUM'` trong `<footer>` của `PlayStage.jsx`.
- **Không làm**:
  - Không thay đổi logic server, cấu trúc `gameState.podium`, hoặc giao diện các phase khác (`QUESTION`, `REVEAL`, `LEADERBOARD`).
  - Không vẽ text/avatar vào canvas WebGL.

## Phương án đã chọn
- **Hướng A (Three.js 3D thật + HTML Overlay sắc nét)** — tận dụng trực tiếp engine `three` đã có trong `ArenaBackground.jsx` để bục hòa chung ánh sáng, bóng đổ và camera với cảnh 3D nền, thay vì dựng khối hộp bằng CSS `preserve-3d` (Hướng B).

## Tệp thay đổi dự kiến
- `src/components/ArenaBackground.jsx`: Thêm cụm bục vinh danh 3D cho `variant === 'podium'`, điều chỉnh góc camera/target mượt khi vào `podium`, hiệu ứng trồi bục + ẩn khối đáp án, và trả về tọa độ neo đỉnh 3 bục (nếu cần đồng bộ vị trí overlay).
- `src/pages/PlayStage.jsx`: Thay phần bục CSS trong `phase === 'PODIUM'` bằng overlay thẻ Top 3 đặt phía trên bục 3D; xóa hẳn khối card `phase === 'PODIUM'` ở `<footer>`.
