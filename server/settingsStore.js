import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_INTERMISSION_LINES = Object.freeze([
  'Nghỉ giải lao ít giây nhé cả nhà! Trận số {match} sắp bắt đầu, điểm số đã được làm mới cho tất cả mọi người!',
  'Chuẩn bị bước vào trận số {match} nào! Ai cũng có cơ hội bứt phá lên top một ở ván mới này!',
  'Thư giãn một chút nhé mọi người! Bấm theo dõi kênh để không bỏ lỡ các trận đấu trí vui nhộn tiếp theo!',
  'Trận số {match} sắp khởi tranh rồi! Nhớ thả tim nhiệt tình để mở gợi ý năm mươi năm mươi cho cả phòng nhé!',
  'Điểm trận mới đã về không, cơ hội chia đều cho tất cả! Sẵn sàng gõ A, B, C hoặc D ngay khi câu hỏi hiện ra nhé!'
]);

export const DEFAULT_RANDOM_MATCH_LINES = Object.freeze([
  'Nhanh tay gõ A, B, C hoặc D nhé cả nhà, trả lời càng nhanh điểm tốc độ càng cao!',
  'Cả phòng cùng thả tim đều tay để mở khóa trợ giúp năm mươi năm mươi loại hai đáp án sai nhé!',
  'Trả lời đúng liên tiếp sẽ tích chuỗi thắng, cộng thưởng thêm tới năm mươi phần trăm điểm mỗi câu đấy!',
  'Đừng quên bấm theo dõi kênh để giao lưu đấu trí cùng mọi người mỗi ngày nhé!',
  'Câu này không dễ đâu nha, đọc kỹ cả bốn đáp án trước khi chốt nhé các bạn!',
  'Ai đang đứng top đầu giữ phong độ nào, các bạn phía sau hoàn toàn có thể lội ngược dòng bất cứ lúc nào!'
]);

export const DEFAULT_SETTINGS = Object.freeze({
  questionDurationSec: 20,
  revealDurationSec: 5,
  leaderboardDurationSec: 6,
  podiumDurationSec: 10,
  intermissionDurationSec: 8,
  lobbyEnabled: true,
  lobbyMinPlayers: 10,
  botZeroAtPlayers: 15,
  spinDurationSec: 6,
  questionsPerMatch: 10,
  likeTarget: 100,
  giftMediumDiamonds: 10,
  giftLargeDiamonds: 100,
  tiktokSafeMode: true,
  enabledCategories: [],
  audio: {
    bgmEnabled: true,
    bgmSource: 'files',
    bgmVolume: 0.35,
    sfxEnabled: true,
    sfxVolume: 0.75,
    ttsEnabled: true,
    ttsLevel: 'normal',
    ttsVolume: 0.95,
    ttsVoice: 'Mỹ Duyên',
    ttsRate: 1.3,
    ttsTemperature: 1.0,
    ttsPitch: '-4%',
    joinCooldownSec: 8,
    intermissionLines: [...DEFAULT_INTERMISSION_LINES],
    randomMatchLines: [...DEFAULT_RANDOM_MATCH_LINES],
    randomLineEveryQuestions: 3
  }
});

function clampNumber(val, min, max, fallback) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function normalizeLineList(raw, fallback) {
  if (!Array.isArray(raw)) return [...fallback];
  return raw
    .map((s) => String(s ?? '').trim())
    .filter(Boolean)
    .slice(0, 40)
    .map((s) => s.slice(0, 300));
}

function normalizeSettings(raw = {}) {
  const audioRaw = raw.audio || {};
  return {
    questionDurationSec: Math.round(clampNumber(raw.questionDurationSec, 5, 120, DEFAULT_SETTINGS.questionDurationSec)),
    revealDurationSec: Math.round(clampNumber(raw.revealDurationSec, 2, 30, DEFAULT_SETTINGS.revealDurationSec)),
    leaderboardDurationSec: Math.round(clampNumber(raw.leaderboardDurationSec, 2, 30, DEFAULT_SETTINGS.leaderboardDurationSec)),
    podiumDurationSec: Math.round(clampNumber(raw.podiumDurationSec, 3, 60, DEFAULT_SETTINGS.podiumDurationSec)),
    intermissionDurationSec: Math.round(clampNumber(raw.intermissionDurationSec, 0, 300, DEFAULT_SETTINGS.intermissionDurationSec)),
    lobbyEnabled: typeof raw.lobbyEnabled === 'boolean' ? raw.lobbyEnabled : DEFAULT_SETTINGS.lobbyEnabled,
    lobbyMinPlayers: Math.round(clampNumber(raw.lobbyMinPlayers, 0, 10000, DEFAULT_SETTINGS.lobbyMinPlayers)),
    botZeroAtPlayers: Math.round(clampNumber(raw.botZeroAtPlayers, 0, 10000, DEFAULT_SETTINGS.botZeroAtPlayers)),
    spinDurationSec: Math.round(clampNumber(raw.spinDurationSec, 0, 30, DEFAULT_SETTINGS.spinDurationSec)),
    questionsPerMatch: Math.round(clampNumber(raw.questionsPerMatch, 1, 50, DEFAULT_SETTINGS.questionsPerMatch)),
    likeTarget: Math.round(clampNumber(raw.likeTarget, 5, 100000, DEFAULT_SETTINGS.likeTarget)),
    giftMediumDiamonds: Math.round(clampNumber(raw.giftMediumDiamonds, 2, 10000, DEFAULT_SETTINGS.giftMediumDiamonds)),
    giftLargeDiamonds: Math.round(clampNumber(raw.giftLargeDiamonds, 5, 100000, DEFAULT_SETTINGS.giftLargeDiamonds)),
    tiktokSafeMode: typeof raw.tiktokSafeMode === 'boolean' ? raw.tiktokSafeMode : DEFAULT_SETTINGS.tiktokSafeMode,
    enabledCategories: Array.isArray(raw.enabledCategories)
      ? raw.enabledCategories.map(String).filter(Boolean)
      : [],
    audio: {
      bgmEnabled: typeof audioRaw.bgmEnabled === 'boolean' ? audioRaw.bgmEnabled : DEFAULT_SETTINGS.audio.bgmEnabled,
      bgmSource: ['files', 'synth', 'off'].includes(audioRaw.bgmSource) ? audioRaw.bgmSource : DEFAULT_SETTINGS.audio.bgmSource,
      bgmVolume: clampNumber(audioRaw.bgmVolume, 0, 1, DEFAULT_SETTINGS.audio.bgmVolume),
      sfxEnabled: typeof audioRaw.sfxEnabled === 'boolean' ? audioRaw.sfxEnabled : DEFAULT_SETTINGS.audio.sfxEnabled,
      sfxVolume: clampNumber(audioRaw.sfxVolume, 0, 1, DEFAULT_SETTINGS.audio.sfxVolume),
      ttsEnabled: typeof audioRaw.ttsEnabled === 'boolean' ? audioRaw.ttsEnabled : DEFAULT_SETTINGS.audio.ttsEnabled,
      ttsLevel: ['off', 'low', 'normal'].includes(audioRaw.ttsLevel) ? audioRaw.ttsLevel : DEFAULT_SETTINGS.audio.ttsLevel,
      ttsVolume: clampNumber(audioRaw.ttsVolume, 0, 1, DEFAULT_SETTINGS.audio.ttsVolume),
      ttsVoice: typeof audioRaw.ttsVoice === 'string' && audioRaw.ttsVoice.trim()
        ? audioRaw.ttsVoice.trim()
        : DEFAULT_SETTINGS.audio.ttsVoice,
      ttsRate: clampNumber(audioRaw.ttsRate, 0.75, 1.5, DEFAULT_SETTINGS.audio.ttsRate),
      ttsTemperature: clampNumber(audioRaw.ttsTemperature, 0.1, 1.5, DEFAULT_SETTINGS.audio.ttsTemperature),
      ttsPitch: typeof audioRaw.ttsPitch === 'string' && /^[+-]?\d{1,2}%$/.test(audioRaw.ttsPitch.trim())
        ? audioRaw.ttsPitch.trim()
        : DEFAULT_SETTINGS.audio.ttsPitch,
      joinCooldownSec: Math.round(clampNumber(audioRaw.joinCooldownSec, 2, 60, DEFAULT_SETTINGS.audio.joinCooldownSec)),
      intermissionLines: normalizeLineList(audioRaw.intermissionLines, DEFAULT_INTERMISSION_LINES),
      randomMatchLines: normalizeLineList(audioRaw.randomMatchLines, DEFAULT_RANDOM_MATCH_LINES),
      randomLineEveryQuestions: Math.round(clampNumber(audioRaw.randomLineEveryQuestions, 0, 20, DEFAULT_SETTINGS.audio.randomLineEveryQuestions))
    }
  };
}

export class SettingsStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.settings = this._load();
  }

  _load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
        return normalizeSettings(raw);
      }
    } catch {
      // Fall back to defaults if file is missing or corrupted
    }
    const defaults = normalizeSettings(DEFAULT_SETTINGS);
    this._save(defaults);
    return defaults;
  }

  _save(data) {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(data, null, 2), 'utf8');
  }

  get() {
    return structuredClone(this.settings);
  }

  update(partial = {}) {
    const merged = {
      ...this.settings,
      ...partial,
      audio: {
        ...this.settings.audio,
        ...(partial.audio || {})
      }
    };
    this.settings = normalizeSettings(merged);
    this._save(this.settings);
    return this.get();
  }
}
