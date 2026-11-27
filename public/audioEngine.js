// AudioEngine: Kahoot-style Web Audio BGM + SFX + Priority Vietnamese TTS (Edge MP3 + Web Speech fallback)
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.unlocked = false;

    this.settings = {
      bgmEnabled: true,
      bgmVolume: 0.35,
      sfxEnabled: true,
      sfxVolume: 0.75,
      ttsEnabled: true,
      ttsVolume: 0.95,
      ttsVoice: 'vi-VN-HoaiMyNeural'
    };

    this._bgmTimer = null;
    this._bgmStep = 0;
    this._bgmFast = false;
    this._bgmActive = false;

    this._ttsQueue = [];
    this._ttsSpeaking = false;
    this._currentAudioEl = null;
    this._ducked = false;
  }

  updateSettings(audioSettings) {
    if (!audioSettings) return;
    this.settings = { ...this.settings, ...audioSettings };
    this._applyGains();
    if (!this.settings.bgmEnabled) {
      this.stopBgm();
    } else if (this._bgmActive && !this._bgmTimer && this.unlocked) {
      this._scheduleBgmLoop();
    }
  }

  ensureContext() {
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
        if (this._bgmActive && this.settings.bgmEnabled && !this._bgmTimer) {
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
        if (this._bgmActive && this.settings.bgmEnabled && !this._bgmTimer) {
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
    const duckFactor = this._ducked ? 0.22 : 1.0;
    const bgmTarget = this.settings.bgmEnabled ? this.settings.bgmVolume * 0.32 * duckFactor : 0;
    const sfxTarget = this.settings.sfxEnabled ? this.settings.sfxVolume * 0.55 : 0;
    this.bgmGain.gain.setTargetAtTime(bgmTarget, now, 0.08);
    this.sfxGain.gain.setTargetAtTime(sfxTarget, now, 0.03);
  }

  _setDucking(isDucked) {
    this._ducked = isDucked;
    this._applyGains();
  }

  // --- BGM Synthesizer (upbeat Kahoot-inspired loop, royalty-free) ---
  startBgm(fast = false) {
    this._bgmActive = true;
    this._bgmFast = fast;
    if (!this.settings.bgmEnabled) return;
    this.ensureContext();
    if (!this._bgmTimer) {
      this._scheduleBgmLoop();
    }
  }

  setBgmFast(fast) {
    if (this._bgmFast === fast) return;
    this._bgmFast = fast;
    if (this._bgmTimer) {
      clearTimeout(this._bgmTimer);
      this._bgmTimer = null;
      if (this._bgmActive && this.settings.bgmEnabled) {
        this._scheduleBgmLoop();
      }
    }
  }

  stopBgm() {
    this._bgmActive = false;
    if (this._bgmTimer) {
      clearTimeout(this._bgmTimer);
      this._bgmTimer = null;
    }
  }

  _scheduleBgmLoop() {
    if (!this._bgmActive || !this.settings.bgmEnabled) return;
    if (this.ctx && this.ctx.state === 'running') {
      this._playBgmStep(this._bgmStep);
      this._bgmStep = (this._bgmStep + 1) % 16;
    }
    const stepMs = this._bgmFast ? 155 : 215;
    this._bgmTimer = setTimeout(() => this._scheduleBgmLoop(), stepMs);
  }

  _playBgmStep(step) {
    const now = this.ctx.currentTime;
    // Cheerful bouncy bass + marimba-like lead pattern in C major / A minor
    const bassNotes = [130.81, 0, 196.0, 0, 146.83, 0, 220.0, 0, 164.81, 0, 196.0, 0, 146.83, 0, 196.0, 0];
    const leadNotes = [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880.0, 698.46, 659.25, 783.99, 1046.5, 783.99, 587.33, 783.99, 659.25, 523.25];

    const bass = bassNotes[step];
    if (bass > 0) {
      this._tone(bass, 'triangle', 0.14, 0.55, this.bgmGain, now);
    }
    const lead = leadNotes[step];
    if (step % 2 === 0 || this._bgmFast) {
      this._tone(lead, 'sine', 0.1, 0.25, this.bgmGain, now);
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
    if (!this.settings.sfxEnabled) return;
    if (!this.ensureContext()) return;
    const now = this.ctx.currentTime;

    if (name === 'questionStart') {
      [440, 554.37, 659.25].forEach((f, i) => this._tone(f, 'triangle', 0.16, 0.5, this.sfxGain, now + i * 0.07));
    } else if (name === 'answerPop') {
      this._tone(880, 'sine', 0.07, 0.22, this.sfxGain, now);
    } else if (name === 'tick') {
      this._tone(1046.5, 'square', 0.05, 0.18, this.sfxGain, now);
    } else if (name === 'fiftyFifty') {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this._tone(f, 'sawtooth', 0.14, 0.3, this.sfxGain, now + i * 0.06));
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

  // --- Priority TTS Queue ---
  enqueueVoice({ text, priority = 'medium' }) {
    if (!this.settings.ttsEnabled || !text) return;
    const rank = priority === 'high' ? 3 : priority === 'medium' ? 2 : 1;

    // Drop low-priority greetings if a higher-priority announcement arrives
    if (rank >= 2) {
      this._ttsQueue = this._ttsQueue.filter(item => item.rank >= 2);
    }
    this._ttsQueue.push({ text, rank });
    this._ttsQueue.sort((a, b) => b.rank - a.rank);
    while (this._ttsQueue.length > 4) {
      this._ttsQueue.pop(); // Evict lowest-priority item at tail
    }

    if (!this._ttsSpeaking) {
      this._processNextVoice();
    }
  }

  async _processNextVoice() {
    if (this._ttsSpeaking || this._ttsQueue.length === 0) return;
    const next = this._ttsQueue.shift();
    this._ttsSpeaking = true;
    this._setDucking(true);

    try {
      const playedServerAudio = await this._playServerTts(next.text);
      if (!playedServerAudio) {
        await this._playWebSpeechFallback(next.text);
      }
    } catch {
      // Never block queue on audio error
    } finally {
      this._ttsSpeaking = false;
      this._setDucking(false);
      if (this._ttsQueue.length > 0) {
        setTimeout(() => this._processNextVoice(), 120);
      }
    }
  }

  async _playServerTts(text) {
    const controller = new AbortController();
    const fetchTimer = setTimeout(() => controller.abort(), 5000);
    try {
      const params = new URLSearchParams({
        text,
        voice: this.settings.ttsVoice || 'vi-VN-HoaiMyNeural'
      });
      const res = await fetch(`/api/tts?${params.toString()}`, { signal: controller.signal });
      clearTimeout(fetchTimer);
      if (res.status !== 200) return false;
      const blob = await res.blob();
      if (!blob || blob.size === 0) return false;

      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.volume = Math.max(0, Math.min(1, this.settings.ttsVolume));
      this._currentAudioEl = audio;

      return await new Promise((resolve) => {
        let settled = false;
        const guard = setTimeout(() => cleanup(true), 14000);
        const cleanup = (ok) => {
          if (settled) return;
          settled = true;
          clearTimeout(guard);
          try { audio.pause(); } catch {}
          URL.revokeObjectURL(url);
          if (this._currentAudioEl === audio) this._currentAudioEl = null;
          resolve(ok);
        };
        audio.onended = () => cleanup(true);
        audio.onerror = () => cleanup(false);
        audio.play().catch(() => cleanup(false));
      });
    } catch {
      clearTimeout(fetchTimer);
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
      }, 12000);
      try {
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'vi-VN';
        utter.volume = Math.max(0, Math.min(1, this.settings.ttsVolume));
        utter.rate = 1.05;
        const voices = window.speechSynthesis.getVoices();
        const viVoice = voices.find(v => v.lang && v.lang.toLowerCase().startsWith('vi'));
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
