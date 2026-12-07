import fs from 'node:fs';
import path from 'node:path';

export const QUESTION_TYPES = Object.freeze(['quiz', 'word_scramble', 'vi_to_en', 'hidden_word']);
export const GAME_MODES = Object.freeze(['mixed', 'quiz', 'word_scramble', 'vi_to_en', 'hidden_word']);
export const TTS_ENGINES = Object.freeze(['edge', 'hybrid', 'local', 'browser']);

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

export const DEFAULT_MODE_VOICE_LINES = Object.freeze({
  mixed: Object.freeze({
    intermissionLines: Object.freeze([
      'Nghỉ giải lao ít giây nhé cả nhà! Trận đấu tổng hợp bốn trong một số {match} sắp bắt đầu, điểm số đã về không cho tất cả!',
      'Chuẩn bị bước vào trận số {match} với đủ bốn thử thách trắc nghiệm, ghép chữ, dịch Việt Anh và lật ô chữ nhé!',
      'Thư giãn một chút nhé mọi người! Bấm theo dõi kênh để cùng chinh phục đại tiệc đấu trí bốn trong một ngay sau đây!'
    ]),
    randomMatchLines: Object.freeze([
      'Mỗi câu là một thử thách bất ngờ từ bốn thể loại khác nhau, nhìn kỹ giao diện để trả lời thật chuẩn nhé cả nhà!',
      'Trắc nghiệm gõ A, B, C hoặc D; còn các câu chữ thì bình luận đáp án hoàn chỉnh ngay nhé!',
      'Đừng quên thả tim đều tay để mở trợ giúp năm mươi năm mươi hoặc lật mở chữ cái gợi ý cho cả phòng!',
      'Giữ chuỗi thắng liên tiếp qua từng vòng để cộng thưởng thêm tới năm mươi phần trăm điểm mỗi câu đấy!'
    ])
  }),
  quiz: Object.freeze({
    intermissionLines: DEFAULT_INTERMISSION_LINES,
    randomMatchLines: DEFAULT_RANDOM_MATCH_LINES
  }),
  word_scramble: Object.freeze({
    intermissionLines: Object.freeze([
      'Nghỉ giải lao ít giây nhé cả nhà! Trận ghép chữ số {match} sắp bắt đầu, điểm số đã làm mới cho tất cả mọi người!',
      'Chuẩn bị bước vào ván sắp xếp từ số {match} nào! Ai tinh mắt ghép chuẩn sẽ bứt phá lên top một ngay!',
      'Thư giãn một chút nhé mọi người! Bấm theo dõi kênh để không bỏ lỡ các ván giải mã từ thú vị tiếp theo!'
    ]),
    randomMatchLines: Object.freeze([
      'Nhìn kỹ các chữ cái đang xáo trộn và gõ đáp án chuẩn nhé cả nhà, trả lời càng nhanh điểm càng cao!',
      'Mỗi người chỉ có một lượt chốt đáp án cho mỗi câu thôi nhé, suy nghĩ thật kỹ rồi hãy bình luận!',
      'Cả phòng cùng thả tim đều tay để khóa sẵn một chữ cái đúng vào đúng vị trí nhé!',
      'Trả lời đúng liên tiếp sẽ tích chuỗi thắng, cộng thưởng thêm tới phần trăm điểm cực hấp dẫn đấy!'
    ])
  }),
  vi_to_en: Object.freeze({
    intermissionLines: Object.freeze([
      'Nghỉ giải lao ít giây nhé cả nhà! Trận dịch Việt sang Anh số {match} sắp bắt đầu, điểm đã về không cho tất cả!',
      'Chuẩn bị bước vào trận đấu từ vựng tiếng Anh số {match} nào! Nhìn nghĩa tiếng Việt và số ô chữ để đoán thật chuẩn nhé!',
      'Thư giãn một chút nhé mọi người! Bấm theo dõi kênh để cùng luyện phản xạ tiếng Anh mỗi ngày!'
    ]),
    randomMatchLines: Object.freeze([
      'Nhìn từ tiếng Việt cùng số lượng ô chữ trên màn hình và bình luận đúng từ tiếng Anh nhé cả nhà!',
      'Mỗi người chỉ có một lượt trả lời mỗi câu thôi nhé, đếm kỹ số ký tự và kiểm tra chính tả trước khi gửi nha!',
      'Cả phòng cùng thả tim đều tay để lật mở một chữ cái gợi ý trên dãy ô chữ tiếng Anh nào!',
      'Trả lời đúng nhanh và giữ chuỗi thắng liên tiếp để bứt phá lên dẫn đầu bảng xếp hạng nào!'
    ])
  }),
  hidden_word: Object.freeze({
    intermissionLines: Object.freeze([
      'Nghỉ giải lao ít giây nhé cả nhà! Trận lật ô chữ số {match} sắp bắt đầu, cơ hội chia đều cho tất cả!',
      'Chuẩn bị bước vào ván đoán từ ẩn số {match} nào! Ô chữ sẽ tự mở dần theo thời gian đấy!',
      'Thư giãn một chút nhé mọi người! Bấm theo dõi kênh để cùng tham gia lật ô chữ vui nhộn mỗi ngày!'
    ]),
    randomMatchLines: Object.freeze([
      'Các ô chữ đang dần hé lộ, ai đoán ra đáp án thì bình luận ngay để giành điểm tốc độ tối đa nhé!',
      'Mỗi bạn chỉ được chốt đáp án một lần mỗi câu thôi nhé, đoán chắc rồi hãy bình luận nha!',
      'Cả phòng cùng thả tim đều tay để lật mở thêm một ký tự bí mật trên bảng chữ nào!',
      'Ai đang giữ chuỗi thắng đừng để đứt mạch nhé, cơ hội lội ngược dòng luôn rộng mở!'
    ])
  })
});

export const DEFAULT_SETTINGS = Object.freeze({
  gameMode: 'quiz',
  enabledGameModes: [...QUESTION_TYPES],
  modeAnnounceDurationSec: 3,
  wordDynamicDuration: true,
  wordLikeStep: 10,
  hiddenRevealIntervalSec: 10,
  questionDurationSec: 20,
  revealDurationSec: 5,
  streamDelaySec: 0,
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
  giftShieldDiamonds: 50,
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
    ttsEngine: 'edge',
    ttsLevel: 'normal',
    ttsVolume: 0.95,
    ttsVoice: 'Mỹ Duyên',
    ttsRate: 1.3,
    ttsTemperature: 1.0,
    ttsPitch: '-4%',
    joinCooldownSec: 8,
    intermissionLines: [...DEFAULT_INTERMISSION_LINES],
    randomMatchLines: [...DEFAULT_RANDOM_MATCH_LINES],
    modeLines: {
      mixed: {
        intermissionLines: [...DEFAULT_MODE_VOICE_LINES.mixed.intermissionLines],
        randomMatchLines: [...DEFAULT_MODE_VOICE_LINES.mixed.randomMatchLines]
      },
      quiz: {
        intermissionLines: [...DEFAULT_MODE_VOICE_LINES.quiz.intermissionLines],
        randomMatchLines: [...DEFAULT_MODE_VOICE_LINES.quiz.randomMatchLines]
      },
      word_scramble: {
        intermissionLines: [...DEFAULT_MODE_VOICE_LINES.word_scramble.intermissionLines],
        randomMatchLines: [...DEFAULT_MODE_VOICE_LINES.word_scramble.randomMatchLines]
      },
      vi_to_en: {
        intermissionLines: [...DEFAULT_MODE_VOICE_LINES.vi_to_en.intermissionLines],
        randomMatchLines: [...DEFAULT_MODE_VOICE_LINES.vi_to_en.randomMatchLines]
      },
      hidden_word: {
        intermissionLines: [...DEFAULT_MODE_VOICE_LINES.hidden_word.intermissionLines],
        randomMatchLines: [...DEFAULT_MODE_VOICE_LINES.hidden_word.randomMatchLines]
      }
    },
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

function normalizeModeLines(audioRaw = {}) {
  const rawModeLines = audioRaw.modeLines && typeof audioRaw.modeLines === 'object' ? audioRaw.modeLines : {};
  const result = {};
  for (const mode of GAME_MODES) {
    const defaults = DEFAULT_MODE_VOICE_LINES[mode];
    const modeEntry = rawModeLines[mode] && typeof rawModeLines[mode] === 'object' ? rawModeLines[mode] : {};
    const intermissionRaw = mode === 'quiz'
      ? (modeEntry.intermissionLines ?? audioRaw.intermissionLines)
      : modeEntry.intermissionLines;
    const randomRaw = mode === 'quiz'
      ? (modeEntry.randomMatchLines ?? audioRaw.randomMatchLines)
      : modeEntry.randomMatchLines;
    result[mode] = {
      intermissionLines: normalizeLineList(intermissionRaw, defaults.intermissionLines),
      randomMatchLines: normalizeLineList(randomRaw, defaults.randomMatchLines)
    };
  }
  return result;
}

function normalizeSettings(raw = {}) {
  const audioRaw = raw.audio || {};
  const modeLines = normalizeModeLines(audioRaw);
  const normalizedEnabledModes = Array.isArray(raw.enabledGameModes)
    ? [...new Set(raw.enabledGameModes.map(String).filter((m) => QUESTION_TYPES.includes(m)))]
    : [...DEFAULT_SETTINGS.enabledGameModes];
  const enabledGameModes = normalizedEnabledModes.length > 0
    ? normalizedEnabledModes
    : [...DEFAULT_SETTINGS.enabledGameModes];

  return {
    gameMode: GAME_MODES.includes(raw.gameMode) ? raw.gameMode : DEFAULT_SETTINGS.gameMode,
    enabledGameModes,
    modeAnnounceDurationSec: Math.round(clampNumber(raw.modeAnnounceDurationSec, 0, 10, DEFAULT_SETTINGS.modeAnnounceDurationSec)),
    wordDynamicDuration: typeof raw.wordDynamicDuration === 'boolean' ? raw.wordDynamicDuration : DEFAULT_SETTINGS.wordDynamicDuration,
    wordLikeStep: Math.round(clampNumber(raw.wordLikeStep, 1, 10000, DEFAULT_SETTINGS.wordLikeStep)),
    hiddenRevealIntervalSec: Math.round(clampNumber(raw.hiddenRevealIntervalSec, 1, 60, DEFAULT_SETTINGS.hiddenRevealIntervalSec)),
    questionDurationSec: Math.round(clampNumber(raw.questionDurationSec, 5, 120, DEFAULT_SETTINGS.questionDurationSec)),
    revealDurationSec: Math.round(clampNumber(raw.revealDurationSec, 2, 30, DEFAULT_SETTINGS.revealDurationSec)),
    streamDelaySec: Math.round(clampNumber(raw.streamDelaySec, 0, 30, DEFAULT_SETTINGS.streamDelaySec)),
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
    giftShieldDiamonds: Math.round(clampNumber(raw.giftShieldDiamonds, 3, 100000, DEFAULT_SETTINGS.giftShieldDiamonds)),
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
      ttsEngine: TTS_ENGINES.includes(audioRaw.ttsEngine) ? audioRaw.ttsEngine : DEFAULT_SETTINGS.audio.ttsEngine,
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
      intermissionLines: [...modeLines.quiz.intermissionLines],
      randomMatchLines: [...modeLines.quiz.randomMatchLines],
      modeLines,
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
    const partialAudio = partial.audio || {};
    const mergedModeLines = {};
    const existingModeLines = this.settings.audio?.modeLines || {};
    const partialModeLines = partialAudio.modeLines && typeof partialAudio.modeLines === 'object' ? partialAudio.modeLines : {};
    for (const mode of GAME_MODES) {
      mergedModeLines[mode] = {
        ...(existingModeLines[mode] || {}),
        ...(partialModeLines[mode] && typeof partialModeLines[mode] === 'object' ? partialModeLines[mode] : {})
      };
    }
    if (partialAudio.intermissionLines !== undefined && !partialModeLines.quiz?.intermissionLines) {
      mergedModeLines.quiz.intermissionLines = partialAudio.intermissionLines;
    }
    if (partialAudio.randomMatchLines !== undefined && !partialModeLines.quiz?.randomMatchLines) {
      mergedModeLines.quiz.randomMatchLines = partialAudio.randomMatchLines;
    }
    const merged = {
      ...this.settings,
      ...partial,
      audio: {
        ...this.settings.audio,
        ...partialAudio,
        modeLines: mergedModeLines
      }
    };
    this.settings = normalizeSettings(merged);
    this._save(this.settings);
    return this.get();
  }
}
