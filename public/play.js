import { AudioEngine } from '/audioEngine.js';

const audio = new AudioEngine();
const LETTERS = ['A', 'B', 'C', 'D'];

const els = {
  liveLabel: document.getElementById('liveLabel'),
  matchPill: document.getElementById('matchPill'),
  questionView: document.getElementById('questionView'),
  leaderboardView: document.getElementById('leaderboardView'),
  podiumView: document.getElementById('podiumView'),
  categoryBadge: document.getElementById('categoryBadge'),
  answerCountBadge: document.getElementById('answerCountBadge'),
  timerBarFill: document.getElementById('timerBarFill'),
  timerNum: document.getElementById('timerNum'),
  questionText: document.getElementById('questionText'),
  likeGauge: document.getElementById('likeGauge'),
  likeCounterText: document.getElementById('likeCounterText'),
  likeBarFill: document.getElementById('likeBarFill'),
  optionsGrid: document.getElementById('optionsGrid'),
  fastestBox: document.getElementById('fastestBox'),
  fastestList: document.getElementById('fastestList'),
  leaderboardList: document.getElementById('leaderboardList'),
  podiumStage: document.getElementById('podiumStage'),
  giftBanner: document.getElementById('giftBanner'),
  giftAvatar: document.getElementById('giftAvatar'),
  giftTitle: document.getElementById('giftTitle'),
  giftEffect: document.getElementById('giftEffect'),
  answerFeed: document.getElementById('answerFeed'),
  audioUnlockBtn: document.getElementById('audioUnlockBtn'),
  pausedBadge: document.getElementById('pausedBadge'),
  confettiCanvas: document.getElementById('confettiCanvas')
};

let lastPhase = null;
let lastQuestionId = null;
let lastSecondTick = -1;
let giftBannerTimer = null;

function fallbackAvatar(name) {
  const ch = escapeHtml((String(name || 'U').trim()[0] || 'U').toUpperCase());
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" rx="32" fill="#8338ec"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#fff" font-family="sans-serif" font-size="30" font-weight="700">${ch}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function safeAvatarUrl(url, name) {
  const s = String(url || '').trim();
  if (/^(https?:\/\/|data:image\/)/i.test(s)) {
    return escapeHtml(s);
  }
  return fallbackAvatar(name);
}

// --- Simple Confetti Engine ---
let confettiParticles = [];
let confettiAnimId = null;

function launchConfetti(count = 90) {
  const canvas = els.confettiCanvas;
  canvas.width = canvas.offsetWidth || 540;
  canvas.height = canvas.offsetHeight || 960;
  const colors = ['#ffbe0b', '#ff006e', '#00f5d4', '#3a86ff', '#ffffff', '#8338ec'];
  for (let i = 0; i < count; i++) {
    confettiParticles.push({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * 140,
      vx: (Math.random() - 0.5) * 4,
      vy: 3 + Math.random() * 5,
      size: 6 + Math.random() * 7,
      color: colors[i % colors.length],
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.25
    });
  }
  if (!confettiAnimId) animateConfetti();
}

function animateConfetti() {
  const canvas = els.confettiCanvas;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  confettiParticles = confettiParticles.filter(p => p.y < canvas.height + 30);
  for (const p of confettiParticles) {
    p.x += p.vx;
    p.y += p.vy;
    p.rot += p.vrot;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
    ctx.restore();
  }

  if (confettiParticles.length > 0) {
    confettiAnimId = requestAnimationFrame(animateConfetti);
  } else {
    confettiAnimId = null;
  }
}

// --- Rendering ---
function setActiveView(viewEl) {
  [els.questionView, els.leaderboardView, els.podiumView].forEach(v => v.classList.remove('active'));
  viewEl.classList.add('active');
}

function updateTimer(remainingMs, totalMs, phase) {
  const sec = Math.max(0, Math.ceil(remainingMs / 1000));
  const pct = totalMs > 0 ? Math.max(0, Math.min(100, (remainingMs / totalMs) * 100)) : 0;
  els.timerBarFill.style.width = `${pct}%`;
  els.timerNum.textContent = String(sec);

  const isUrgent = phase === 'QUESTION' && sec > 0 && sec <= 5;
  els.timerBarFill.classList.toggle('urgent', isUrgent);
  els.timerNum.classList.toggle('urgent', isUrgent);

  if (phase === 'QUESTION') {
    audio.setBgmFast(isUrgent);
    if (isUrgent && sec !== lastSecondTick) {
      lastSecondTick = sec;
      audio.playSfx('tick');
    }
  }
}

function updateLikeGauge(likes, target, triggered, eliminatedIndices = []) {
  const pct = target > 0 ? Math.min(100, (likes / target) * 100) : 100;
  els.likeBarFill.style.width = `${pct}%`;
  els.likeCounterText.textContent = triggered ? 'ĐÃ MỞ 50/50! ✨' : `${likes} / ${target}`;
  els.likeGauge.classList.toggle('triggered', Boolean(triggered));

  const cards = els.optionsGrid.querySelectorAll('.option-card');
  cards.forEach((card, idx) => {
    card.classList.toggle('eliminated', eliminatedIndices.includes(idx));
  });
}

function renderState(state) {
  if (state.audioSettings) {
    audio.updateSettings(state.audioSettings);
  }

  els.pausedBadge.classList.toggle('hidden', !state.paused);
  if (state.paused) {
    audio.stopBgm();
  }
  els.matchPill.textContent = `Trận ${state.matchNumber} • Câu ${state.questionNumber}/${state.questionsPerMatch}`;

  const phaseChanged = state.phase !== lastPhase || (state.question?.id && state.question.id !== lastQuestionId);

  if (state.phase === 'IDLE') {
    audio.stopBgm();
    setActiveView(els.questionView);
    els.categoryBadge.textContent = 'Thông báo';
    els.questionText.textContent = 'Kho câu hỏi đang trống — hãy thêm câu hỏi trong trang /admin!';
    [0, 1, 2, 3].forEach(i => { document.getElementById(`optText${i}`).textContent = '—'; });
    lastPhase = state.phase;
    return;
  }

  if (state.phase === 'QUESTION' || state.phase === 'REVEAL') {
    setActiveView(els.questionView);
    if (state.question) {
      els.categoryBadge.textContent = state.question.category;
      els.questionText.textContent = state.question.question;
      state.question.options.forEach((opt, i) => {
        document.getElementById(`optText${i}`).textContent = opt;
      });
    }
    els.answerCountBadge.textContent = `${state.answerCount} đã trả lời`;
    updateTimer(state.remainingMs, state.totalMs, state.phase);
    updateLikeGauge(state.likes, state.likeTarget, state.fiftyFiftyTriggered, state.eliminatedIndices || []);

    const cards = els.optionsGrid.querySelectorAll('.option-card');
    if (state.phase === 'QUESTION') {
      els.fastestBox.classList.add('hidden');
      cards.forEach((card, idx) => {
        card.classList.remove('reveal-correct', 'reveal-wrong');
        document.getElementById(`optStat${idx}`).textContent = '';
      });
      if (phaseChanged) {
        els.answerFeed.innerHTML = '';
        lastSecondTick = -1;
        audio.playSfx('questionStart');
        audio.startBgm(false);
      }
    } else if (state.phase === 'REVEAL') {
      audio.stopBgm();
      if (phaseChanged) {
        audio.playSfx('reveal');
      }
      const stats = state.revealStats;
      if (stats) {
        cards.forEach((card, idx) => {
          card.classList.remove('eliminated');
          const isCorrect = idx === stats.correctIndex;
          card.classList.toggle('reveal-correct', isCorrect);
          card.classList.toggle('reveal-wrong', !isCorrect);
          const count = stats.counts[idx] || 0;
          const pct = stats.totalAnswers > 0 ? Math.round((count / stats.totalAnswers) * 100) : 0;
          document.getElementById(`optStat${idx}`).textContent =
            `${isCorrect ? '✅ ' : ''}${count} chọn (${pct}%)`;
        });

        if (stats.fastestCorrect && stats.fastestCorrect.length > 0) {
          els.fastestBox.classList.remove('hidden');
          els.fastestList.innerHTML = stats.fastestCorrect.map(p => `
            <div class="fastest-chip">
              <img src="${safeAvatarUrl(p.avatar, p.nickname)}" alt="" />
              <span>${escapeHtml(p.nickname)}</span>
              <span style="color:#ffbe0b">+${p.points}</span>
            </div>
          `).join('');
        } else {
          els.fastestBox.classList.add('hidden');
        }
      }
    }
  } else if (state.phase === 'LEADERBOARD') {
    audio.stopBgm();
    setActiveView(els.leaderboardView);
    const list = state.leaderboard || [];
    if (list.length === 0) {
      els.leaderboardList.innerHTML = `<div class="lb-row"><div class="lb-info"><div class="lb-name">Chưa có người ghi điểm — Comment A/B/C/D ngay!</div></div></div>`;
    } else {
      els.leaderboardList.innerHTML = list.map((p, idx) => `
        <div class="lb-row rank-${idx + 1}">
          <div class="lb-rank">${idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}</div>
          <img class="lb-avatar" src="${safeAvatarUrl(p.avatar, p.nickname)}" alt="" />
          <div class="lb-info">
            <div class="lb-name">${escapeHtml(p.nickname)}</div>
            <div class="lb-sub">
              ${p.lastDelta > 0 ? `+${p.lastDelta} điểm` : 'Giữ hạng'}
              ${p.streak >= 2 ? ` • 🔥 Chuỗi ${p.streak}` : ''}
              ${p.streakShields > 0 ? ` • 🛡️` : ''}
            </div>
          </div>
          <div class="lb-score">${p.score.toLocaleString('vi-VN')}</div>
        </div>
      `).join('');
    }
  } else if (state.phase === 'PODIUM') {
    audio.stopBgm();
    setActiveView(els.podiumView);
    if (phaseChanged) {
      audio.playSfx('podium');
      launchConfetti(120);
    }
    const top = state.podium || [];
    // Order: 2nd, 1st, 3rd
    const slots = [
      { rank: 2, player: top[1], cls: 'podium-2', medal: '🥈' },
      { rank: 1, player: top[0], cls: 'podium-1', medal: '👑' },
      { rank: 3, player: top[2], cls: 'podium-3', medal: '🥉' }
    ];
    els.podiumStage.innerHTML = slots.map(s => {
      if (!s.player) {
        return `<div class="podium-col ${s.cls}"><div class="podium-name">—</div><div class="podium-score">0</div><div class="podium-block">${s.rank}</div></div>`;
      }
      return `
        <div class="podium-col ${s.cls}">
          <div style="font-size:22px;margin-bottom:2px">${s.medal}</div>
          <img class="podium-avatar" src="${safeAvatarUrl(s.player.avatar, s.player.nickname)}" alt="" />
          <div class="podium-name">${escapeHtml(s.player.nickname)}</div>
          <div class="podium-score">${s.player.score.toLocaleString('vi-VN')} đ</div>
          <div class="podium-block">${s.rank}</div>
        </div>
      `;
    }).join('');
  }

  lastPhase = state.phase;
  lastQuestionId = state.question?.id || null;
}

function showGiftBanner(gift) {
  els.giftAvatar.src = gift.avatar || fallbackAvatar(gift.nickname);
  els.giftTitle.textContent = `🎁 ${gift.nickname} tặng ${gift.giftName}!`;
  els.giftEffect.textContent = gift.effectText;
  els.giftBanner.classList.remove('hidden', 'tier-large');
  if (gift.tier === 'large') {
    els.giftBanner.classList.add('tier-large');
    audio.playSfx('giftLarge');
    launchConfetti(70);
  } else if (gift.tier === 'medium') {
    audio.playSfx('giftMedium');
  } else {
    audio.playSfx('giftSmall');
  }

  if (giftBannerTimer) clearTimeout(giftBannerTimer);
  giftBannerTimer = setTimeout(() => {
    els.giftBanner.classList.add('hidden');
  }, gift.tier === 'large' ? 4500 : 3200);
}

function pushAnswerFeed(feed) {
  els.answerCountBadge.textContent = `${feed.answerCount} đã trả lời`;
  audio.playSfx('answerPop');
  const chip = document.createElement('div');
  chip.className = 'feed-chip';
  chip.innerHTML = `<img src="${safeAvatarUrl(feed.avatar, feed.nickname)}" alt="" /><span>${escapeHtml(feed.nickname)} đã chốt!</span>`;
  els.answerFeed.prepend(chip);
  while (els.answerFeed.children.length > 6) {
    els.answerFeed.lastElementChild.remove();
  }
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

// --- Audio Unlock Handling ---
function hideUnlockIfReady() {
  if (audio.ctx && audio.ctx.state === 'running') {
    els.audioUnlockBtn.classList.add('hidden');
  }
}

els.audioUnlockBtn.addEventListener('click', () => {
  audio.unlock().then(() => {
    els.audioUnlockBtn.classList.add('hidden');
  });
});

// Try auto-unlock (works automatically in OBS Browser Source)
audio.ensureContext();
setTimeout(hideUnlockIfReady, 400);

// --- WebSocket Connection with Auto-Reconnect ---
function connectWs() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = new WebSocket(`${proto}//${location.host}`);

  ws.onmessage = (ev) => {
    try {
      const msg = JSON.parse(ev.data);
      if (msg.type === 'state') {
        renderState(msg.data);
      } else if (msg.type === 'tick') {
        updateTimer(msg.data.remainingMs, msg.data.totalMs, msg.data.phase);
        els.answerCountBadge.textContent = `${msg.data.answerCount} đã trả lời`;
      } else if (msg.type === 'answer_feed') {
        pushAnswerFeed(msg.data);
      } else if (msg.type === 'like_progress') {
        updateLikeGauge(msg.data.likes, msg.data.target, msg.data.fiftyFiftyTriggered, msg.data.eliminatedIndices);
        if (msg.data.newlyTriggered) {
          audio.playSfx('fiftyFifty');
        }
      } else if (msg.type === 'gift_event') {
        showGiftBanner(msg.data);
      } else if (msg.type === 'voice_announce') {
        audio.enqueueVoice(msg.data);
      } else if (msg.type === 'tiktok_status') {
        const s = msg.data;
        els.liveLabel.textContent = s.connected
          ? `@${s.username} • ${s.viewerCount} mắt`
          : 'ĐẤU TRÍ LIVE';
      }
    } catch {
      // Ignore malformed frame
    }
  };

  ws.onclose = () => {
    setTimeout(connectWs, 2000);
  };
}

connectWs();
