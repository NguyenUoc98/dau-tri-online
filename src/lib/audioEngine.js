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
// 1 mẫu WAV im lặng hợp lệ (46 byte) dùng để mở khóa HTMLAudioElement ngay trong cú chạm đầu trên iOS Safari
const SILENT_WAV_URI = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';

const IS_IOS = typeof navigator !== 'undefined' && (
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
);
// iOS: giới hạn dung lượng file nhạc nền được giải mã vào bộ nhớ
const IOS_MAX_TRACK_BYTES = 12 * 1024 * 1024;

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
    this.musicGain = null;
    this.ttsGain = null;
    this.unlocked = false;
    this.isSpeaker = true;

    this.settings = {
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
      ttsPitch: '-4%'
    };

    this._bgmTimer = null;
    this._bgmStep = 0;
    this._bgmFast = false;
    this._bgmActive = false;

    this._musicTracks = [];
    this._musicLoaded = false;
    this._musicIndex = 0;
    this._musicAudio = null;
    this._musicNode = null;
    this._musicPrimed = false;
    this._musicFadeTimer = null;

    this._priorityQueue = [];
    this._normalQueue = [];
    this._ttsSpeaking = false;
    this._currentAudio = null;
    this._currentSource = null;
    this._prefetched = new Set();
    this._ducked = false;
    this._bgmPhaseScale = 1.0;
  }

  isUnlocked() {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  setSpeaker(isMine) {
    const was = this.isSpeaker;
    this.isSpeaker = Boolean(isMine);
    if (!this.isSpeaker) {
      this.stopAllAudio();
    } else if (!was && this._bgmWanted) {
      // Vừa được chọn làm thiết bị phát tiếng: bật lại nhạc nền đang cần chạy
      this.startBgm(this._bgmFast);
    }
  }

  stopAllAudio() {
    this.stopBgm(true);
    this._priorityQueue = [];
    this._normalQueue = [];
    if (this._currentSource) {
      try { this._currentSource.stop(); } catch {}
      this._currentSource = null;
    }
    if (this._currentAudio) {
      this._currentAudio.pause();
      this._currentAudio = null;
    }
    this._ttsSpeaking = false;
    this._setDucking(false);
  }

  updateSettings(audioSettings) {
    if (!audioSettings) return;
    const prevSource = this.settings.bgmSource;
    this.settings = { ...this.settings, ...audioSettings };
    this._applyGains();

    if (!this.settings.bgmEnabled || this.settings.bgmSource === 'off') {
      this._pauseBgmLoop();
      this._pauseMusicFile();
    } else if (prevSource !== this.settings.bgmSource) {
      this._pauseBgmLoop();
      this._pauseMusicFile();
      if (this._bgmActive && this.isSpeaker) {
        this._startActiveBgm();
      }
    } else if (this._bgmActive && this.isSpeaker) {
      if (this.settings.bgmSource === 'synth' && !this._bgmTimer && this.unlocked) {
        this._scheduleBgmLoop();
      } else if (this.settings.bgmSource === 'files' && this.unlocked) {
        void this._playMusicFile();
      }
    }

    if (!this.settings.ttsEnabled || this.settings.ttsLevel === 'off') {
      this._priorityQueue = [];
      this._normalQueue = [];
    }
  }

  _ensureMusicElement() {
    if (!this._musicAudio) {
      const el = new Audio();
      el.preload = 'auto';
      el.playsInline = true;
      el.crossOrigin = 'anonymous';
      el.onended = () => {
        if (el.src === SILENT_WAV_URI || this._musicTracks.length === 0) return;
        this._musicIndex = (this._musicIndex + 1) % this._musicTracks.length;
        if (this._bgmActive && this.settings.bgmEnabled && this.settings.bgmSource === 'files' && this.isSpeaker) {
          el.src = this._musicTracks[this._musicIndex].url;
          this._applyGains();
          el.play().catch(() => {});
        }
      };
      this._musicAudio = el;
    }
    this._attachMusicNode();
    return this._musicAudio;
  }

  _attachMusicNode() {
    if (IS_IOS || !this.ctx || !this.musicGain || !this._musicAudio || this._musicNode) return;
    try {
      this._musicNode = this.ctx.createMediaElementSource(this._musicAudio);
      this._musicNode.connect(this.musicGain);
      this._musicAudio.volume = 1;
    } catch {
      this._musicNode = null;
    }
  }

  ensureContext() {
    if (!this.isSpeaker) return false;
    if (typeof navigator !== 'undefined' && navigator.audioSession && navigator.audioSession.type !== 'playback') {
      try { navigator.audioSession.type = 'playback'; } catch {}
    }
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();
      this.bgmGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.ttsGain = this.ctx.createGain();
      this.bgmGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.ctx.destination);
      this.musicGain.connect(this.ctx.destination);
      this.ttsGain.connect(this.ctx.destination);
      this._attachMusicNode();
      this._applyGains();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().then(() => {
        this.unlocked = true;
        this._applyGains();
        if (this._bgmActive && this.settings.bgmEnabled && this.isSpeaker) {
          this._startActiveBgm();
        }
      }).catch(() => {});
    } else {
      this.unlocked = true;
    }
    return this.ctx.state === 'running';
  }

  unlock(fromGesture = false) {
    this.ensureContext();
    // Chơi 1 mẫu im lặng trên AudioContext để mở khóa iOS Safari ngay lập tức
    if (fromGesture && this.ctx) {
      try {
        const silent = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = silent;
        src.connect(this.ctx.destination);
        src.start(0);
      } catch {}
    }
    // Mở khóa phần tử HTMLAudioElement của nhạc nền ngay trong cử chỉ chạm của người dùng trên iOS
    if (fromGesture && this.isSpeaker) {
      const el = this._ensureMusicElement();
      if (!this._musicPrimed && el.paused) {
        if (!el.src) {
          el.src = SILENT_WAV_URI;
          el.play().then(() => {
            this._musicPrimed = true;
            if (el.src === SILENT_WAV_URI) {
              el.pause();
              el.removeAttribute('src');
            }
            if (this._bgmActive && this.settings.bgmEnabled && this.settings.bgmSource === 'files' && this.isSpeaker) {
              void this._playMusicFile();
            }
          }).catch(() => {});
        } else if (this._bgmActive && this.settings.bgmEnabled && this.settings.bgmSource === 'files') {
          this._musicPrimed = true;
          el.play().catch(() => {});
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      return this.ctx.resume().then(() => {
        this.unlocked = true;
        this._applyGains();
        if (this._bgmActive && this.settings.bgmEnabled && this.isSpeaker) {
          this._startActiveBgm();
        }
        return true;
      }).catch(() => false);
    }
    this.unlocked = Boolean(this.ctx && this.ctx.state === 'running');
    if (this.unlocked && this._bgmActive && this.settings.bgmEnabled && this.settings.bgmSource === 'files' && this.isSpeaker) {
      void this._playMusicFile();
    }
    return Promise.resolve(this.unlocked);
  }

  _rampMusicVolume(targetVol) {
    if (!this._musicAudio) return;
    const clamped = Math.max(0, Math.min(1, Number(targetVol) || 0));
    if (this._musicFadeTimer) {
      clearInterval(this._musicFadeTimer);
      this._musicFadeTimer = null;
    }
    const startVol = Number.isFinite(this._musicAudio.volume) ? this._musicAudio.volume : clamped;
    if (Math.abs(clamped - startVol) < 0.015 || this._musicAudio.paused) {
      this._musicAudio.volume = clamped;
      return;
    }
    const steps = 10;
    let step = 0;
    this._musicFadeTimer = setInterval(() => {
      if (!this._musicAudio) {
        clearInterval(this._musicFadeTimer);
        this._musicFadeTimer = null;
        return;
      }
      step += 1;
      const ratio = step / steps;
      const next = startVol + (clamped - startVol) * ratio;
      this._musicAudio.volume = Math.max(0, Math.min(1, next));
      if (step >= steps) {
        clearInterval(this._musicFadeTimer);
        this._musicFadeTimer = null;
      }
    }, 35);
  }

  _applyGains() {
    const phaseScale = Math.max(0, Math.min(1, this._bgmPhaseScale));
    const effectiveScale = this._ducked ? Math.min(phaseScale, 0.2) : phaseScale;
    const fileVol = (this.isSpeaker && this.settings.bgmEnabled && this.settings.bgmSource === 'files')
      ? Math.max(0, Math.min(1, this.settings.bgmVolume * 0.75 * effectiveScale))
      : 0;
    if (this._musicAudio) {
      if (this._musicNode && this.musicGain && this.ctx) {
        this._musicAudio.volume = 1;
        this.musicGain.gain.setTargetAtTime(fileVol, this.ctx.currentTime, 0.12);
      } else {
        this._rampMusicVolume(fileVol);
      }
    }
    if (!this.ctx || !this.bgmGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const bgmTarget = (this.isSpeaker && this.settings.bgmEnabled && this.settings.bgmSource === 'synth')
      ? this.settings.bgmVolume * 0.3 * effectiveScale
      : 0;
    const sfxTarget = (this.isSpeaker && this.settings.sfxEnabled)
      ? this.settings.sfxVolume * 0.55
      : 0;
    const ttsTarget = this.isSpeaker
      ? Math.max(0, Math.min(1, this.settings.ttsVolume))
      : 0;
    this.bgmGain.gain.setTargetAtTime(bgmTarget, now, 0.12);
    this.sfxGain.gain.setTargetAtTime(sfxTarget, now, 0.03);
    if (this.musicGain) {
      this.musicGain.gain.setTargetAtTime(fileVol, now, 0.12);
    }
    if (this.ttsGain) {
      this.ttsGain.gain.setTargetAtTime(ttsTarget, now, 0.03);
    }
  }

  setBgmLevel(scale = 1.0) {
    const clamped = Math.max(0, Math.min(1, Number(scale)));
    if (Math.abs(clamped - this._bgmPhaseScale) < 0.005) return;
    this._bgmPhaseScale = clamped;
    this._applyGains();
  }

  _setDucking(isDucked) {
    this._ducked = isDucked;
    this._applyGains();
  }

  // --- BGM (playlist MP3 dài trong music/ hoặc synth biến tấu 64 bước) ---
  async _loadMusicTracks() {
    if (this._musicLoaded) return this._musicTracks;
    this._musicLoaded = true;
    try {
      const res = await fetch('/api/music');
      if (res.ok) {
        const data = await res.json();
        const tracks = Array.isArray(data.tracks) ? [...data.tracks] : [];
        for (let i = tracks.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [tracks[i], tracks[j]] = [tracks[j], tracks[i]];
        }
        this._musicTracks = tracks;
      }
    } catch {
      this._musicTracks = [];
    }
    return this._musicTracks;
  }

  async _playMusicFile() {
    if (!this.isSpeaker || !this.settings.bgmEnabled || this.settings.bgmSource !== 'files') return;
    const tracks = await this._loadMusicTracks();
    if (tracks.length === 0) return;

    if (IS_IOS) {
      void this._playMusicBuffer(tracks);
      return;
    }

    this.ensureContext();
    const el = this._ensureMusicElement();

    if (!el.src || el.src === SILENT_WAV_URI) {
      el.src = tracks[this._musicIndex % tracks.length].url;
    }
    this._applyGains();
    if (el.paused) {
      el.play().then(() => {
        this._musicPrimed = true;
      }).catch(() => {});
    }
  }

  // iOS/iPadOS: MediaElementSource hay bị câm, nên giải mã MP3 và phát bằng AudioBufferSource (giống TTS đang chạy tốt)
  async _playMusicBuffer(tracks) {
    if (this._musicBufSrc || this._musicBufLoading) return;
    if (!this.ensureContext() || !this.ctx || this.ctx.state !== 'running') {
      this.dbg = `bgm: ctx=${this.ctx?.state || 'none'}, chờ chạm`;
      return;
    }
    this._musicBufLoading = true;
    try {
      for (let tries = 0; tries < tracks.length; tries++) {
        const idx = this._musicIndex % tracks.length;
        const track = tracks[idx];
        this._musicBufCache = this._musicBufCache || new Map();
        let buf = this._musicBufCache.get(idx);
        if (!buf) {
          this.dbg = `bgm: tải ${track.name.slice(0, 20)}`;
          const res = await fetch(track.url);
          const len = Number(res.headers.get('content-length') || 0);
          if (!res.ok || len > IOS_MAX_TRACK_BYTES) {
            try { res.body?.cancel(); } catch {}
            this._musicIndex++;
            continue;
          }
          this.dbg = 'bgm: giải mã';
          buf = await this.ctx.decodeAudioData(await res.arrayBuffer());
          this._musicBufCache.clear();
          this._musicBufCache.set(idx, buf);
        }
        if (!this._bgmActive || !this.isSpeaker || !this.settings.bgmEnabled || this.settings.bgmSource !== 'files') {
          this.dbg = 'bgm: đã giải mã nhưng đang tắt';
          return;
        }
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.connect(this.musicGain);
        src.onended = () => {
          if (this._musicBufSrc !== src) return;
          this._musicBufSrc = null;
          this._musicBufOffset = 0;
          this._musicIndex = (this._musicIndex + 1) % tracks.length;
          if (this._bgmActive && this.isSpeaker && this.settings.bgmEnabled && this.settings.bgmSource === 'files') {
            void this._playMusicBuffer(tracks);
          }
        };
        this._musicBufSrc = src;
        this._applyGains();
        const offset = (this._musicBufOffset || 0) % buf.duration;
        this._musicBufStartedAt = this.ctx.currentTime - offset;
        src.start(0, offset);
        this.dbg = `bgm: đang phát gain=${this.musicGain.gain.value.toFixed(2)}`;
        return;
      }
      this.dbg = 'bgm: không có bài phù hợp (<12MB)';
    } catch (e) {
      this.dbg = `bgm lỗi: ${e?.message || e}`;
      setTimeout(() => {
        if (this._bgmActive && this.settings.bgmSource === 'files') void this._playMusicBuffer(tracks);
      }, 3000);
    } finally {
      this._musicBufLoading = false;
    }
  }

  _stopMusicBuffer() {
    const src = this._musicBufSrc;
    this._musicBufSrc = null;
    if (src) {
      if (this.ctx && src.buffer) this._musicBufOffset = Math.max(0, this.ctx.currentTime - this._musicBufStartedAt);
      src.onended = null;
      try { src.stop(); } catch {}
    }
  }

  _pauseMusicFile() {
    this._stopMusicBuffer();
    if (this._musicFadeTimer) {
      clearInterval(this._musicFadeTimer);
      this._musicFadeTimer = null;
    }
    if (this._musicAudio && !this._musicAudio.paused) {
      this._musicAudio.pause();
    }
  }

  _startActiveBgm() {
    if (!this.isSpeaker || !this.settings.bgmEnabled || this.settings.bgmSource === 'off') return;
    if (this.settings.bgmSource === 'files') {
      void this._playMusicFile();
    } else if (this.settings.bgmSource === 'synth') {
      this.ensureContext();
      if (!this._bgmTimer) this._scheduleBgmLoop();
    }
  }

  startBgm(fast = false) {
    this._bgmWanted = true;
    this._bgmActive = true;
    this._bgmFast = fast;
    this._startActiveBgm();
  }

  setBgmFast(fast) {
    if (this._bgmFast === fast) return;
    this._bgmFast = fast;
    if (this._bgmTimer) {
      clearTimeout(this._bgmTimer);
      this._bgmTimer = null;
      if (this._bgmActive && this.settings.bgmEnabled && this.settings.bgmSource === 'synth' && this.isSpeaker) {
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

  stopBgm(keepWanted = false) {
    if (!keepWanted) this._bgmWanted = false;
    this._bgmActive = false;
    this._pauseBgmLoop();
    this._pauseMusicFile();
  }

  _scheduleBgmLoop() {
    if (!this._bgmActive || !this.settings.bgmEnabled || this.settings.bgmSource !== 'synth' || !this.isSpeaker) return;
    if (this.ctx && this.ctx.state === 'running') {
      this._playBgmStep(this._bgmStep);
      this._bgmStep = (this._bgmStep + 1) % 64;
    }
    const stepMs = this._bgmFast ? 160 : 225;
    this._bgmTimer = setTimeout(() => this._scheduleBgmLoop(), stepMs);
  }

  _playBgmStep(step) {
    const now = this.ctx.currentTime;
    // 8 hợp âm (64 bước ~ 14.4s) có biến tấu ngẫu nhiên nhẹ để không lặp ngắn đơn điệu
    const bar = Math.floor(step / 8); // 0..7
    const beat = step % 8;
    const roots = [130.81, 110.0, 174.61, 196.0, 164.81, 110.0, 146.83, 196.0];
    const chords = [
      [523.25, 659.25, 783.99, 1046.5],
      [440.0, 523.25, 659.25, 880.0],
      [349.23, 440.0, 523.25, 698.46],
      [392.0, 493.88, 587.33, 783.99],
      [329.63, 392.0, 493.88, 659.25],
      [440.0, 523.25, 659.25, 880.0],
      [293.66, 349.23, 440.0, 587.33],
      [392.0, 493.88, 587.33, 783.99]
    ];
    if (beat === 0 || beat === 4) {
      this._tone(roots[bar], 'triangle', 0.22, 0.45, this.bgmGain, now);
    }
    if (beat % 2 === 0 || (this._bgmFast && beat % 2 === 1)) {
      const pool = chords[bar];
      const pick = pool[(step + (Math.random() < 0.25 ? 1 : 0)) % pool.length];
      this._tone(pick, 'sine', 0.14, 0.2, this.bgmGain, now);
    }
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
    } else if (name === 'spinTick') {
      this._tone(1500, 'square', 0.025, 0.1, this.sfxGain, now);
    } else if (name === 'spinLand') {
      [659.25, 830.61, 987.77, 1318.5].forEach((f, i) => this._tone(f, 'triangle', 0.22, 0.5, this.sfxGain, now + i * 0.06));
    } else if (name === 'reveal') {
      [587.33, 880, 1174.66].forEach((f, i) => this._tone(f, 'triangle', 0.25, 0.55, this.sfxGain, now + i * 0.09));
    } else if (name === 'podium') {
      const fanfare = [523.25, 523.25, 523.25, 659.25, 783.99, 1046.5];
      const times = [0, 0.12, 0.24, 0.36, 0.5, 0.68];
      fanfare.forEach((f, i) => this._tone(f, 'triangle', 0.32, 0.65, this.sfxGain, now + times[i]));
    }
  }

  // --- Natural MC Voice Queue (prefetched, hype ^, M:/F:, playSafe) ---
  _isMaleVoice(voice) {
    return ['Hải Đăng', 'Minh Triết', 'Đức Trí', 'vi-VN-NamMinhNeural'].includes(String(voice || '').trim());
  }

  _parseParts(text) {
    const engine = this.settings.ttsEngine || 'edge';
    const defaultMale = engine === 'edge' ? 'vi-VN-NamMinhNeural' : 'Hải Đăng';
    let voice = this.settings.ttsVoice || (engine === 'edge' ? 'vi-VN-HoaiMyNeural' : 'Mỹ Duyên');
    const out = [];
    for (let raw of String(text || '').split('|')) {
      raw = raw.trim();
      const sp = /^(M|F):\s*/.exec(raw);
      if (sp) {
        voice = sp[1] === 'M'
          ? defaultMale
          : (this.settings.ttsVoice || (engine === 'edge' ? 'vi-VN-HoaiMyNeural' : 'Mỹ Duyên'));
        raw = raw.slice(sp[0].length);
      }
      const hype = raw.startsWith('^');
      const cleaned = raw.replace(/^\^+\s*/, '').trim();
      if (cleaned) out.push({ voice, hype, text: cleaned });
    }
    return out;
  }

  _ttsUrl(part, priority = 'medium') {
    const params = new URLSearchParams({
      text: part.text,
      engine: String(this.settings.ttsEngine || 'edge'),
      priority: priority === 'high' ? 'high' : 'medium',
      voice: part.voice,
      rate: String(this.settings.ttsRate ?? 1.3),
      temperature: String(this.settings.ttsTemperature ?? 1.0),
      pitch: String(this.settings.ttsPitch || '-4%')
    });
    if (part.hype) params.set('hype', '1');
    params.set('v', '4');
    return `/api/tts?${params.toString()}`;
  }

  prefetch(text, priority = 'medium') {
    if ((this.settings.ttsEngine || 'edge') === 'browser') return;
    for (const p of this._parseParts(text)) {
      const url = this._ttsUrl(p, priority);
      if (this._prefetched.has(url)) continue;
      if (this._prefetched.size > 200) this._prefetched.clear();
      this._prefetched.add(url);
      fetch(url).then(r => r.arrayBuffer()).catch(() => this._prefetched.delete(url));
    }
  }

  enqueueVoice({ text, priority = 'medium' }) {
    if (!this.isSpeaker || !this.settings.ttsEnabled || this.settings.ttsLevel === 'off' || !text) return;
    const isPriority = priority === 'high';
    const q = isPriority ? this._priorityQueue : this._normalQueue;
    q.push({ text: String(text).trim(), priority, at: Date.now() });
    if (q.length > 5) q.shift();
    if (isPriority) {
      this._normalQueue = []; // Clear low-priority chatter when gift/podium arrives
      this.prefetch(text, 'high');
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

    // Prefetch upcoming line while speaking current one
    const upcoming = this._priorityQueue[0] ?? this._normalQueue[0];
    if (upcoming) this.prefetch(upcoming.text, upcoming.priority);

    try {
      const engine = this.settings.ttsEngine || 'edge';
      for (const part of this._parseParts(line.text)) {
        if (!this.isSpeaker) break;
        if (engine === 'browser') {
          await this._playWebSpeechFallback(part.text);
          continue;
        }
        const ok = await this._playPart(part, line.priority);
        // Dự phòng Web Speech cho giọng nữ nếu cả Local và Cloud đều mất kết nối
        if (!ok && !this._isMaleVoice(part.voice)) {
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

  _playAudioBuffer(audioBuffer) {
    return new Promise((resolve) => {
      if (!this.ctx || !this.ttsGain || !this.isSpeaker) return resolve(false);
      let settled = false;
      const source = this.ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(this.ttsGain);
      this._currentSource = source;

      const ms = Number.isFinite(audioBuffer.duration) ? audioBuffer.duration * 1000 + OVERRUN_MS : 25_000;
      const done = (ok = true) => {
        if (settled) return;
        settled = true;
        clearTimeout(guard);
        if (this._currentSource === source) this._currentSource = null;
        this._setDucking(false);
        try { source.stop(); } catch {}
        try { source.disconnect(); } catch {}
        resolve(ok);
      };
      const guard = setTimeout(() => done(true), ms);
      source.onended = () => done(true);
      try {
        this._setDucking(true);
        this._applyGains();
        source.start(0);
      } catch {
        done(false);
      }
    });
  }

  async _playPart(part, priority = 'medium') {
    const controller = new AbortController();
    // Máy chủ có thể thử lại Edge TTS vài lần (tối đa ~9 giây) trước khi trả kết quả
    const timer = setTimeout(() => controller.abort(), 14000);
    try {
      const res = await fetch(this._ttsUrl(part, priority), { signal: controller.signal });
      clearTimeout(timer);
      if (res.status !== 200) return false;
      const arrayBuf = await res.arrayBuffer();
      if (!arrayBuf || arrayBuf.byteLength === 0) return false;

      // Ưu tiên phát qua Web Audio API: hoạt động ổn định trên iOS Safari/PWA không bị chặn autoplay và chỉnh được âm lượng
      if (this.ensureContext() && this.ctx && this.ctx.state === 'running' && this.ttsGain) {
        try {
          const decoded = await this.ctx.decodeAudioData(arrayBuf.slice(0));
          const played = await this._playAudioBuffer(decoded);
          if (played) return true;
        } catch {
          // Dự phòng xuống HTMLAudioElement nếu decodeAudioData lỗi
        }
      }

      const mime = res.headers.get('content-type') || 'audio/wav';
      const blob = new Blob([arrayBuf], { type: mime });
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.playsInline = true;
      audio.volume = Math.max(0, Math.min(1, this.settings.ttsVolume));
      this._currentAudio = audio;
      this._setDucking(true);
      try {
        await playSafe(audio);
      } finally {
        this._setDucking(false);
        URL.revokeObjectURL(url);
      }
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
        this._setDucking(false);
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
        utter.rate = this.settings.ttsRate ?? 1.3;
        const viVoice = window.speechSynthesis.getVoices().find(v => v.lang?.toLowerCase().startsWith('vi'));
        if (viVoice) utter.voice = viVoice;
        utter.onend = done;
        utter.onerror = done;
        this._setDucking(true);
        window.speechSynthesis.speak(utter);
      } catch {
        done();
      }
    });
  }
}
