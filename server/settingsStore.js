import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_SETTINGS = Object.freeze({
  questionDurationSec: 20,
  revealDurationSec: 5,
  leaderboardDurationSec: 6,
  podiumDurationSec: 10,
  questionsPerMatch: 10,
  likeTarget: 100,
  giftMediumDiamonds: 10,
  giftLargeDiamonds: 100,
  enabledCategories: [],
  audio: {
    bgmEnabled: true,
    bgmVolume: 0.35,
    sfxEnabled: true,
    sfxVolume: 0.75,
    ttsEnabled: true,
    ttsVolume: 0.95,
    ttsVoice: 'vi-VN-HoaiMyNeural',
    ttsRate: 1.05,
    ttsPitch: '-4%',
    joinCooldownSec: 8
  }
});

function clampNumber(val, min, max, fallback) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function normalizeSettings(raw = {}) {
  const audioRaw = raw.audio || {};
  return {
    questionDurationSec: Math.round(clampNumber(raw.questionDurationSec, 5, 120, DEFAULT_SETTINGS.questionDurationSec)),
    revealDurationSec: Math.round(clampNumber(raw.revealDurationSec, 2, 30, DEFAULT_SETTINGS.revealDurationSec)),
    leaderboardDurationSec: Math.round(clampNumber(raw.leaderboardDurationSec, 2, 30, DEFAULT_SETTINGS.leaderboardDurationSec)),
    podiumDurationSec: Math.round(clampNumber(raw.podiumDurationSec, 3, 60, DEFAULT_SETTINGS.podiumDurationSec)),
    questionsPerMatch: Math.round(clampNumber(raw.questionsPerMatch, 1, 50, DEFAULT_SETTINGS.questionsPerMatch)),
    likeTarget: Math.round(clampNumber(raw.likeTarget, 5, 100000, DEFAULT_SETTINGS.likeTarget)),
    giftMediumDiamonds: Math.round(clampNumber(raw.giftMediumDiamonds, 2, 10000, DEFAULT_SETTINGS.giftMediumDiamonds)),
    giftLargeDiamonds: Math.round(clampNumber(raw.giftLargeDiamonds, 5, 100000, DEFAULT_SETTINGS.giftLargeDiamonds)),
    enabledCategories: Array.isArray(raw.enabledCategories)
      ? raw.enabledCategories.map(String).filter(Boolean)
      : [],
    audio: {
      bgmEnabled: typeof audioRaw.bgmEnabled === 'boolean' ? audioRaw.bgmEnabled : DEFAULT_SETTINGS.audio.bgmEnabled,
      bgmVolume: clampNumber(audioRaw.bgmVolume, 0, 1, DEFAULT_SETTINGS.audio.bgmVolume),
      sfxEnabled: typeof audioRaw.sfxEnabled === 'boolean' ? audioRaw.sfxEnabled : DEFAULT_SETTINGS.audio.sfxEnabled,
      sfxVolume: clampNumber(audioRaw.sfxVolume, 0, 1, DEFAULT_SETTINGS.audio.sfxVolume),
      ttsEnabled: typeof audioRaw.ttsEnabled === 'boolean' ? audioRaw.ttsEnabled : DEFAULT_SETTINGS.audio.ttsEnabled,
      ttsVolume: clampNumber(audioRaw.ttsVolume, 0, 1, DEFAULT_SETTINGS.audio.ttsVolume),
      ttsVoice: typeof audioRaw.ttsVoice === 'string' && audioRaw.ttsVoice.trim()
        ? audioRaw.ttsVoice.trim()
        : DEFAULT_SETTINGS.audio.ttsVoice,
      ttsRate: clampNumber(audioRaw.ttsRate, 0.75, 1.4, DEFAULT_SETTINGS.audio.ttsRate),
      ttsPitch: typeof audioRaw.ttsPitch === 'string' && /^[+-]?\d{1,2}%$/.test(audioRaw.ttsPitch.trim())
        ? audioRaw.ttsPitch.trim()
        : DEFAULT_SETTINGS.audio.ttsPitch,
      joinCooldownSec: Math.round(clampNumber(audioRaw.joinCooldownSec, 2, 60, DEFAULT_SETTINGS.audio.joinCooldownSec))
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
