/**
 * AudioEngine v2:
 * - Nhạc nền Kahoot! không bản quyền (Web Audio API, tăng nhịp 5 giây cuối, auto-ducking)
 * - Hiệu ứng SFX cho từng pha & quà tặng
 * - Giọng đọc MC tiếng Việt tự nhiên (96kbps Edge Neural TTS với pitch -4%, rate, hype ^,
 *   tách đoạn |, đổi giọng M:/F:, prefetch câu kế tiếp, playSafe chống treo, single-speaker election,
 *   và fallback Web Speech API).
 */

const START_TIMEOUT_MS = 10_000;
const OVERRUN_MS = 4_000;
const MAX_WAIT_PRIORITY_MS = 25_000;
const MAX_WAIT_NORMAL_MS = 12_000;

function playSafe(audio) {
  return new Promise((resolve) => {
    let over = false;
    let guard = setTimeout(finish, START_TIMEOUT_MS);

    function finish() {
      if (over) return;
      over = true;
      clearTimeout(guard);
      audio.pause();
      if (!audio.ended) {
        audio.removeAttribute('src');
        audio.load();
      }
      resolve();
    }

    audio.onplaying = () => {
      if (over) {
        audio.pause();
        return;
      }
      clearTimeout(guard);
      const ms = Number.isFinite(audio.duration) ? audio.duration * 1000 + OVERRUN_MS : 25_000;
      guard = setTimeout(finish, ms);
    };
    audio.onended = finish;
    audio.onerror = finish;

    const tryPlay = (left) => {
      if (over) return;
      audio.play().catch(() => {
        if (left > 0) setTimeout(() => tryPlay(left - 1), 1200);
        else finish();
      });
    };
    tryPlay(3);
  });
}

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.unlocked = false;
    this.isSpeaker = true;

    this.settings = {
      bgmEnabled: true,
      bgmVolume: 0.35,
      sfxEnabled: true,
      sfxVolume: 0.75,
      ttsEnabled: true,
      ttsVolume: 0.95,
      ttsVoice: 'vi-VN-HoaiMyNeural',
      ttsRate: 1.05,
      ttsPitch: '-4%'
    };

    this._bgmTimer = null;
    this._bgmStep = 0;
    this._bgmFast = false;
    this._bgmActive = false;

    this._priorityQueue = [];
    this._normalQueue = [];
    this._ttsSpeaking = false;
    this._currentAudio = null;
    this._prefetched = new Set();
    this._ducked = false;
  }

  setSpeaker(isMine) {
    this.isSpeaker = Boolean(isMine);
    if (!this.isSpeaker) {
      this.stopAllAudio();
    }
  }

  stopAllAudio() {
    this.stopBgm();
    this._priorityQueue = [];
    this._normalQueue = [];
    if (this._currentAudio) {
      this._currentAudio.pause();
      this._currentAudio = null;
    }
    this._ttsSpeaking = false;
    this._setDucking(false);
  }

  updateSettings(audioSettings) {
    if (!audioSettings) return;
    this.settings = { ...this.settings, ...audioSettings };
    this._applyGains();
    if (!this.settings.bgmEnabled) {
      this._pauseBgmLoop();
    } else if (this._bgmActive && !this._bgmTimer && this.unlocked && this.isSpeaker) {
      this._scheduleBgmLoop();
    }
  }

  ensureContext() {
    if (!this.isSpeaker) return false;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();
      this.bgmGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.bgmGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.ctx.destination);
      this._applyGains();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().then(() => {
        this.unlocked = true;
        if (this._bgmActive && this.settings.bgmEnabled && !this._bgmTimer && this.isSpeaker) {
          this._scheduleBgmLoop();
        }
      }).catch(() => {});
    } else {
      this.unlocked = true;
    }
    return this.ctx.state === 'running';
  }

  unlock() {
    this.ensureContext();
    if (this.ctx && this.ctx.state === 'suspended') {
      return this.ctx.resume().then(() => {
        this.unlocked = true;
        this._applyGains();
        if (this._bgmActive && this.settings.bgmEnabled && !this._bgmTimer && this.isSpeaker) {
          this._scheduleBgmLoop();
        }
        return true;
      }).catch(() => false);
    }
    this.unlocked = true;
    return Promise.resolve(true);
  }

  _applyGains() {
    if (!this.ctx || !this.bgmGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const duckFactor = this._ducked ? 0.2 : 1.0;
    const bgmTarget = (this.isSpeaker && this.settings.bgmEnabled)
      ? this.settings.bgmVolume * 0.3 * duckFactor
      : 0;
    const sfxTarget = (this.isSpeaker && this.settings.sfxEnabled)
      ? this.settings.sfxVolume * 0.55
      : 0;
    this.bgmGain.gain.setTargetAtTime(bgmTarget, now, 0.08);
    this.sfxGain.gain.setTargetAtTime(sfxTarget, now, 0.03);
  }

  _setDucking(isDucked) {
    this._ducked = isDucked;
    this._applyGains();
  }

  // --- BGM ---
  startBgm(fast = false) {
    this._bgmActive = true;
    this._bgmFast = fast;
    if (!this.isSpeaker || !this.settings.bgmEnabled) return;
    this.ensureContext();
    if (!this._bgmTimer) this._scheduleBgmLoop();
  }

  setBgmFast(fast) {
    if (this._bgmFast === fast) return;
    this._bgmFast = fast;
    if (this._bgmTimer) {
      clearTimeout(this._bgmTimer);
      this._bgmTimer = null;
      if (this._bgmActive && this.settings.bgmEnabled && this.isSpeaker) {
        this._scheduleBgmLoop();
      }
    }
  }

  _pauseBgmLoop() {
    if (this._bgmTimer) {
      clearTimeout(this._bgmTimer);
      this._bgmTimer = null;
    }
  }

  stopBgm() {
    this._bgmActive = false;
    this._pauseBgmLoop();
  }

  _scheduleBgmLoop() {
    if (!this._bgmActive || !this.settings.bgmEnabled || !this.isSpeaker) return;
    if (this.ctx && this.ctx.state === 'running') {
      this._playBgmStep(this._bgmStep);
      this._bgmStep = (this._bgmStep + 1) % 16;
    }
    const stepMs = this._bgmFast ? 155 : 215;
    this._bgmTimer = setTimeout(() => this._scheduleBgmLoop(), stepMs);
  }

  _playBgmStep(step) {
    const now = this.ctx.currentTime;
    const bassNotes = [130.81, 0, 196.0, 0, 146.83, 0, 220.0, 0, 164.81, 0, 196.0, 0, 146.83, 0, 196.0, 0];
    const leadNotes = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880.0, 698.46, 659.25, 783.99, 1046.5, 783.99, 587.33, 783.99, 659.25, 523.25];
    if (bassNotes[step] > 0) this._tone(bassNotes[step], 'triangle', 0.14, 0.55, this.bgmGain, now);
    if (step % 2 === 0 || this._bgmFast) this._tone(leadNotes[step], 'sine', 0.1, 0.24, this.bgmGain, now);
  }

  _tone(freq, type, duration, gainPeak, dest, startTime = null) {
    if (!this.ctx || !dest) return;
    const t0 = startTime ?? this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, gainPeak), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(g);
    g.connect(dest);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  // --- SFX ---
  playSfx(name) {
    if (!this.isSpeaker || !this.settings.sfxEnabled) return;
    if (!this.ensureContext()) return;
    const now = this.ctx.currentTime;

    if (name === 'questionStart') {
      [440, 554.37, 659.25].forEach((f, i) => this._tone(f, 'triangle', 0.16, 0.5, this.sfxGain, now + i * 0.07));
    } else if (name === 'answerPop') {
      this._tone(880, 'sine', 0.07, 0.2, this.sfxGain, now);
    } else if (name === 'tick') {
      this._tone(1046.5, 'square', 0.05, 0.18, this.sfxGain, now);
    } else if (name === 'fiftyFifty') {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this._tone(f, 'sawtooth', 0.14, 0.28, this.sfxGain, now + i * 0.06));
    } else if (name === 'giftSmall') {
      [659.25, 987.77].forEach((f, i) => this._tone(f, 'sine', 0.18, 0.45, this.sfxGain, now + i * 0.08));
    } else if (name === 'giftMedium') {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this._tone(f, 'triangle', 0.2, 0.55, this.sfxGain, now + i * 0.07));
    } else if (name === 'giftLarge') {
      [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) =>
        this._tone(f, 'triangle', 0.28, 0.65, this.sfxGain, now + i * 0.08)
      );
    } else if (name === 'reveal') {
      [587.33, 880, 1174.66].forEach((f, i) => this._tone(f, 'triangle', 0.25, 0.55, this.sfxGain, now + i * 0.09));
    } else if (name === 'podium') {
      const fanfare = [523.25, 523.25, 523.25, 659.25, 783.99, 1046.5];
      const times = [0, 0.12, 0.24, 0.36, 0.5, 0.68];
      fanfare.forEach((f, i) => this._tone(f, 'triangle', 0.32, 0.65, this.sfxGain, now + times[i]));
    }
  }

  // --- Natural MC Voice Queue (prefetched, hype ^, M:/F:, playSafe) ---
  _parseParts(text) {
    let voice = this.settings.ttsVoice || 'vi-VN-HoaiMyNeural';
    const out = [];
    for (let raw of String(text || '').split('|')) {
      raw = raw.trim();
      const sp = /^(M|F):\s*/.exec(raw);
      if (sp) {
        voice = sp[1] === 'M' ? 'vi-VN-NamMinhNeural' : 'vi-VN-HoaiMyNeural';
        raw = raw.slice(sp[0].length);
      }
      const hype = raw.startsWith('^');
      const cleaned = raw.replace(/^\^+\s*/, '').trim();
      if (cleaned) out.push({ voice, hype, text: cleaned });
    }
    return out;
  }

  _ttsUrl(part) {
    const params = new URLSearchParams({
      text: part.text,
      voice: part.voice,
      rate: String(this.settings.ttsRate ?? 1.05),
      pitch: this.settings.ttsPitch || '-4%'
    });
    if (part.hype) params.set('hype', '1');
    return `/api/tts?${params.toString()}`;
  }

  prefetch(text) {
    for (const p of this._parseParts(text)) {
      const url = this._ttsUrl(p);
      if (this._prefetched.has(url)) continue;
      if (this._prefetched.size > 200) this._prefetched.clear();
      this._prefetched.add(url);
      fetch(url).then(r => r.arrayBuffer()).catch(() => this._prefetched.delete(url));
    }
  }

  enqueueVoice({ text, priority = 'medium' }) {
    if (!this.isSpeaker || !this.settings.ttsEnabled || !text) return;
    const isPriority = priority === 'high';
    const q = isPriority ? this._priorityQueue : this._normalQueue;
    q.push({ text: String(text).trim(), at: Date.now() });
    if (q.length > 5) q.shift();
    if (isPriority) {
      this._normalQueue = []; // Clear low-priority chatter when gift/podium arrives
      this.prefetch(text);
    }
    if (!this._ttsSpeaking) {
      void this._processNextVoice();
    }
  }

  _takeNextLine() {
    const now = Date.now();
    let line;
    while ((line = this._priorityQueue.shift())) {
      if (now - line.at < MAX_WAIT_PRIORITY_MS) return line;
    }
    while ((line = this._normalQueue.shift())) {
      if (now - line.at < MAX_WAIT_NORMAL_MS) return line;
    }
    return null;
  }

  async _processNextVoice() {
    if (this._ttsSpeaking || !this.isSpeaker) return;
    const line = this._takeNextLine();
    if (!line) return;

    this._ttsSpeaking = true;
    this._setDucking(true);

    // Prefetch upcoming line while speaking current one
    const upcoming = this._priorityQueue[0] ?? this._normalQueue[0];
    if (upcoming) this.prefetch(upcoming.text);

    try {
      for (const part of this._parseParts(line.text)) {
        if (!this.isSpeaker) break;
        const ok = await this._playPart(part);
        if (!ok) {
          await this._playWebSpeechFallback(part.text);
        }
      }
    } finally {
      this._currentAudio = null;
      this._ttsSpeaking = false;
      this._setDucking(false);
      if (this.isSpeaker && (this._priorityQueue.length > 0 || this._normalQueue.length > 0)) {
        setTimeout(() => this._processNextVoice(), 100);
      }
    }
  }

  async _playPart(part) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const res = await fetch(this._ttsUrl(part), { signal: controller.signal });
      clearTimeout(timer);
      if (res.status !== 200) return false;
      const blob = await res.blob();
      if (!blob || blob.size === 0) return false;
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.volume = Math.max(0, Math.min(1, this.settings.ttsVolume));
      this._currentAudio = audio;
      await playSafe(audio);
      URL.revokeObjectURL(url);
      return true;
    } catch {
      clearTimeout(timer);
      return false;
    }
  }

  _playWebSpeechFallback(text) {
    return new Promise((resolve) => {
      if (!('speechSynthesis' in window)) return resolve();
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(guard);
        resolve();
      };
      const guard = setTimeout(() => {
        try { window.speechSynthesis.cancel(); } catch {}
        done();
      }, 12_000);
      try {
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'vi-VN';
        utter.volume = Math.max(0, Math.min(1, this.settings.ttsVolume));
        utter.rate = this.settings.ttsRate ?? 1.05;
        const viVoice = window.speechSynthesis.getVoices().find(v => v.lang?.toLowerCase().startsWith('vi'));
        if (viVoice) utter.voice = viVoice;
        utter.onend = done;
        utter.onerror = done;
        window.speechSynthesis.speak(utter);
      } catch {
        done();
      }
    });
  }
}
