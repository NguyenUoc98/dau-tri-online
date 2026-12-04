/**
 * Ngân hàng mẫu câu MC tự nhiên, xoay vòng không lặp lại liên tiếp
 * để tránh bị thuật toán âm thanh TikTok nhận diện lặp khuôn bot.
 */

const lastPicked = new Map();

function pickVariant(key, variants) {
  if (!variants.length) return '';
  if (variants.length === 1) return variants[0];
  const prev = lastPicked.get(key) ?? -1;
  let idx = Math.floor(Math.random() * variants.length);
  if (idx === prev) idx = (idx + 1) % variants.length;
  lastPicked.set(key, idx);
  return variants[idx];
}

export function buildRevealLine(letter, correctText) {
  const templates = [
    `Hết giờ rồi! Đáp án chính xác là ${letter}, ${correctText}.`,
    `Đáp án đúng của câu này là ${letter}, ${correctText}!`,
    `Chính xác là phương án ${letter}, ${correctText}.`,
    `Và câu trả lời chuẩn nhất là ${letter}, ${correctText}!`,
    `Xin chúc mừng những bạn đã chọn ${letter}, ${correctText}.`,
    `Đáp án mở ra là ${letter}, ${correctText}!`
  ];
  return pickVariant('reveal', templates);
}

export function buildLeaderboardLine(name, score) {
  const templates = [
    `Tạm dẫn đầu bảng lúc này là ${name} với ${score} điểm!`,
    `${name} đang giữ vị trí số một với ${score} điểm.`,
    `Quá ấn tượng! ${name} đang đứng đầu bảng với ${score} điểm!`,
    `Vị trí top một hiện thuộc về ${name}, đạt ${score} điểm.`,
    `${name} đang bứt phá dẫn đầu với ${score} điểm!`
  ];
  return pickVariant('leaderboard', templates);
}

export function buildPodiumLine(top) {
  if (!top || top.length === 0 || top[0].score <= 0) {
    return pickVariant('podium_empty', [
      'Vòng đấu vừa khép lại! Cùng bước sang lượt câu hỏi mới nhé!',
      'Hết một trận đấu rồi, chuẩn bị đón bộ câu hỏi tiếp theo nào!'
    ]);
  }
  const first = top[0];
  let msg = pickVariant('podium_win', [
    `^Chúc mừng quán quân ${first.name} với ${first.score} điểm!`,
    `^Tuyệt vời! ${first.name} đã xuất sắc giành hạng nhất với ${first.score} điểm!`,
    `^Xin chúc mừng nhà vô địch ${first.name}, đạt ${first.score} điểm!`
  ]);
  if (top[1] && top[1].score > 0) {
    msg += ` | Hạng nhì thuộc về ${top[1].name}.`;
  }
  if (top[2] && top[2].score > 0) {
    msg += ` Và hạng ba là ${top[2].name}!`;
  }
  return msg;
}

export function buildFiftyFiftyLine() {
  return pickVariant('fifty_fifty', [
    '^Gợi ý năm mươi năm mươi đã mở! Hai đáp án sai vừa được loại bỏ.',
    '^Trợ giúp năm mươi năm mươi kích hoạt! Chỉ còn hai lựa chọn thôi nhé!',
    '^Tuyệt vời! Hai phương án sai đã bị gạch bỏ, dễ chọn hơn nhiều rồi!'
  ]);
}

export function buildGiftLine({ name, giftName, effectText, tier, safeMode }) {
  const hype = tier === 'small' ? '' : '^';
  if (safeMode) {
    // Chế độ an toàn TikTok: cảm ơn tự nhiên, không đọc câu đổi quà lấy điểm/quyền lợi
    const templates = [
      `${hype}Cảm ơn ${name} rất nhiều đã ủng hộ phòng chơi nhé!`,
      `${hype}Cảm ơn tấm lòng của ${name} nhé, chúc bạn chơi thật vui!`,
      `${hype}Xin cảm ơn ${name} đã ghé thăm và tiếp lửa cho cả phòng!`,
      `${hype}Quá tuyệt vời, cảm ơn ${name} nhiều nhé!`
    ];
    return pickVariant('gift_safe', templates);
  }
  return `${hype}Cảm ơn ${name} đã tặng ${giftName}! ${effectText}`;
}

export function buildLobbyStartLine() {
  return pickVariant('lobby_start', [
    '^Sắp bắt đầu rồi! Chuẩn bị tinh thần trong 5 giây nhé!',
    '^Đếm ngược 5 giây trước khi vào câu hỏi đầu tiên nào!',
    '^Mọi người sẵn sàng chưa? Trận đấu bắt đầu sau 5 giây!'
  ]);
}

export function pickCustomLine(key, lines, vars = {}) {
  const clean = Array.isArray(lines)
    ? lines.map((s) => String(s ?? '').trim()).filter(Boolean)
    : [];
  if (clean.length === 0) return '';
  let text = pickVariant(key, clean);
  if (vars.matchNumber !== undefined) {
    text = text.replace(/\{match\}/gi, String(vars.matchNumber));
  }
  if (vars.likeTarget !== undefined) {
    text = text.replace(/\{likeTarget\}/gi, String(vars.likeTarget));
  }
  return text;
}

export function buildIntermissionLine(matchNumber, customLines) {
  const custom = pickCustomLine('intermission_custom', customLines, { matchNumber });
  if (custom) return custom;
  return pickVariant('intermission', [
    `Nghỉ giải lao ít giây nhé! Trận số ${matchNumber} sắp bắt đầu, điểm số đã được làm mới cho tất cả mọi người!`,
    `Chuẩn bị bước vào trận số ${matchNumber} nào! Ai cũng có cơ hội giành top một ở ván mới này!`,
    `Thư giãn một chút nhé cả nhà! Trận số ${matchNumber} chuẩn bị khởi tranh ngay sau đây!`
  ]);
}

export function buildJoinLine(firstName, extraCount) {
  if (extraCount <= 0) {
    const templates = [
      `Chào mừng ${firstName} vừa ghé phòng chơi nhé!`,
      `Xin chào ${firstName}, cùng tham gia trả lời vui nhé!`,
      `Chào ${firstName} mới vào, thử sức với câu hỏi nào!`
    ];
    return pickVariant('join_one', templates);
  }
  const templates = [
    `Chào mừng ${firstName} và ${extraCount} bạn mới vừa tham gia!`,
    `Xin chào ${firstName} cùng ${extraCount} bạn mới ghé phòng chơi nhé!`
  ];
  return pickVariant('join_many', templates);
}
