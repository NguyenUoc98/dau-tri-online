import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Crown, Flame, Gift, Heart, Pause, Shield, Sparkles, Trophy, Users, Volume2, Zap
} from 'lucide-react';
import { StageFrame, STAGE_W, STAGE_H } from '../components/StageFrame.jsx';
import { AudioEngine } from '../lib/audioEngine.js';

const LETTERS = ['A', 'B', 'C', 'D'];
const SHAPES = ['▲', '◆', '●', '■'];
const OPTION_STYLES = [
  'bg-gradient-to-br from-[#f42547] to-[#c81332] border-b-[8px] border-[#8f0c22]',
  'bg-gradient-to-br from-[#1b75e5] to-[#0f52ab] border-b-[8px] border-[#0a3875]',
  'bg-gradient-to-br from-[#eab308] to-[#c48b00] border-b-[8px] border-[#8f6500]',
  'bg-gradient-to-br from-[#27a10d] to-[#1a7506] border-b-[8px] border-[#114f04]'
];

function fallbackAvatar(name) {
  const ch = (String(name || 'U').trim()[0] || 'U').toUpperCase().replace(/[<>&"']/g, 'U');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" rx="48" fill="#7c3aed"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#fff" font-family="sans-serif" font-size="44" font-weight="800">${ch}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function safeAvatar(url, name) {
  const s = String(url || '').trim();
  return /^(https?:\/\/|data:image\/)/i.test(s) ? s : fallbackAvatar(name);
}

export default function PlayStage() {
  const [gameState, setGameState] = useState(null);
  const [tick, setTick] = useState(null);
  const [tiktok, setTiktok] = useState({ connected: false, username: '', viewerCount: 0 });
  const [feed, setFeed] = useState([]);
  const [giftBanner, setGiftBanner] = useState(null);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [isSpeaker, setIsSpeaker] = useState(true);

  const audioRef = useRef(null);
  if (!audioRef.current) audioRef.current = new AudioEngine();
  const stageIdRef = useRef(`stage-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  const confettiRef = useRef(null);
  const confettiState = useRef({ particles: [], raf: null });
  const lastPhaseRef = useRef(null);
  const lastQuestionIdRef = useRef(null);
  const lastSecondRef = useRef(-1);
  const giftTimerRef = useRef(null);

  function launchConfetti(count = 110) {
    const canvas = confettiRef.current;
    if (!canvas) return;
    const colors = ['#ffbe0b', '#ff006e', '#00f5d4', '#3a86ff', '#ffffff', '#a855f7'];
    for (let i = 0; i < count; i++) {
      confettiState.current.particles.push({
        x: Math.random() * STAGE_W,
        y: -40 - Math.random() * 260,
        vx: (Math.random() - 0.5) * 7,
        vy: 6 + Math.random() * 9,
        size: 12 + Math.random() * 14,
        color: colors[i % colors.length],
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.25
      });
    }
    if (!confettiState.current.raf) {
      const step = () => {
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, STAGE_W, STAGE_H);
        confettiState.current.particles = confettiState.current.particles.filter(p => p.y < STAGE_H + 50);
        for (const p of confettiState.current.particles) {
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
        if (confettiState.current.particles.length > 0) {
          confettiState.current.raf = requestAnimationFrame(step);
        } else {
          confettiState.current.raf = null;
        }
      };
      confettiState.current.raf = requestAnimationFrame(step);
    }
  }

  useEffect(() => {
    const audio = audioRef.current;
    audio.ensureContext();
    const checkUnlock = setTimeout(() => {
      if (audio.ctx && audio.ctx.state === 'running') setAudioUnlocked(true);
    }, 450);

    let ws;
    let reconnectTimer;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}`);

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'register_stage', id: stageIdRef.current }));
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'reload_stage') {
            window.location.reload();
          } else if (msg.type === 'speaker') {
            const mine = msg.data?.activeId === stageIdRef.current;
            setIsSpeaker(mine);
            audio.setSpeaker(mine);
          } else if (msg.type === 'tiktok_status') {
            setTiktok(msg.data);
          } else if (msg.type === 'state') {
            const st = msg.data;
            if (st.audioSettings) audio.updateSettings(st.audioSettings);
            if (st.paused) audio.stopBgm();

            const phaseChanged = st.phase !== lastPhaseRef.current ||
              (st.question?.id && st.question.id !== lastQuestionIdRef.current);

            if (st.phase === 'QUESTION' && phaseChanged) {
              setFeed([]);
              lastSecondRef.current = -1;
              audio.playSfx('questionStart');
              if (!st.paused) audio.startBgm(false);
            } else if (st.phase === 'REVEAL') {
              audio.stopBgm();
              if (phaseChanged) audio.playSfx('reveal');
            } else if (st.phase === 'LEADERBOARD' || st.phase === 'IDLE') {
              audio.stopBgm();
            } else if (st.phase === 'PODIUM') {
              audio.stopBgm();
              if (phaseChanged) {
                audio.playSfx('podium');
                launchConfetti(140);
              }
            }

            lastPhaseRef.current = st.phase;
            lastQuestionIdRef.current = st.question?.id || null;
            setGameState(st);
            setTick({
              remainingMs: st.remainingMs,
              totalMs: st.totalMs,
              answerCount: st.answerCount,
              likes: st.likes,
              likeTarget: st.likeTarget
            });
          } else if (msg.type === 'tick') {
            setTick(msg.data);
            const sec = Math.max(0, Math.ceil(msg.data.remainingMs / 1000));
            const urgent = msg.data.phase === 'QUESTION' && sec > 0 && sec <= 5;
            audio.setBgmFast(urgent);
            if (urgent && sec !== lastSecondRef.current) {
              lastSecondRef.current = sec;
              audio.playSfx('tick');
            }
          } else if (msg.type === 'answer_feed') {
            audio.playSfx('answerPop');
            setTick(prev => prev ? { ...prev, answerCount: msg.data.answerCount } : prev);
            setFeed(prev => [{ ...msg.data, key: `${msg.data.userId}-${Date.now()}` }, ...prev].slice(0, 6));
          } else if (msg.type === 'like_progress') {
            if (msg.data.newlyTriggered) audio.playSfx('fiftyFifty');
            setGameState(prev => prev ? {
              ...prev,
              likes: msg.data.likes,
              likeTarget: msg.data.target,
              fiftyFiftyTriggered: msg.data.fiftyFiftyTriggered,
              eliminatedIndices: msg.data.eliminatedIndices
            } : prev);
          } else if (msg.type === 'gift_event') {
            const g = msg.data;
            setGiftBanner({ ...g, key: Date.now() });
            if (g.tier === 'large') {
              audio.playSfx('giftLarge');
              launchConfetti(90);
            } else if (g.tier === 'medium') {
              audio.playSfx('giftMedium');
            } else {
              audio.playSfx('giftSmall');
            }
            if (giftTimerRef.current) clearTimeout(giftTimerRef.current);
            giftTimerRef.current = setTimeout(() => setGiftBanner(null), g.tier === 'large' ? 4600 : 3200);
          } else if (msg.type === 'voice_announce') {
            audio.enqueueVoice(msg.data);
          }
        } catch {
          // Ignore malformed WS frames
        }
      };

      ws.onclose = () => {
        if (!disposed) reconnectTimer = setTimeout(connect, 2000);
      };
    };

    connect();
    return () => {
      disposed = true;
      clearTimeout(checkUnlock);
      clearTimeout(reconnectTimer);
      clearTimeout(giftTimerRef.current);
      audio.stopAllAudio();
      try { ws?.close(); } catch {}
    };
  }, []);

  const remainingMs = tick?.remainingMs ?? gameState?.remainingMs ?? 0;
  const totalMs = tick?.totalMs ?? gameState?.totalMs ?? 20000;
  const sec = Math.max(0, Math.ceil(remainingMs / 1000));
  const timerPct = totalMs > 0 ? Math.max(0, Math.min(100, (remainingMs / totalMs) * 100)) : 0;
  const isUrgent = gameState?.phase === 'QUESTION' && sec > 0 && sec <= 5;
  const likes = gameState?.likes ?? 0;
  const likeTarget = gameState?.likeTarget ?? 100;
  const likePct = likeTarget > 0 ? Math.min(100, (likes / likeTarget) * 100) : 100;

  return (
    <StageFrame>
      <canvas ref={confettiRef} width={STAGE_W} height={STAGE_H} className="absolute inset-0 pointer-events-none z-30" />

      {/* Top 8% Safe Zone (154px) */}
      <header className="h-[154px] px-11 pt-12 flex items-end justify-between z-10 relative">
        <div className="flex items-center gap-3 bg-black/40 border border-white/20 backdrop-blur-md px-5 py-2.5 rounded-full text-[24px] font-extrabold">
          <span className="w-3.5 h-3.5 rounded-full bg-[#ff2c55] shadow-[0_0_14px_#ff2c55] animate-pulse" />
          <span>{tiktok.connected ? `@${tiktok.username} • ${tiktok.viewerCount} mắt` : 'ĐẤU TRÍ KAHOOT LIVE'}</span>
        </div>
        <div className="bg-black/40 border border-white/20 backdrop-blur-md px-5 py-2.5 rounded-full text-[24px] font-extrabold text-amber-300">
          {gameState ? `Trận ${gameState.matchNumber} • Câu ${gameState.questionNumber}/${gameState.questionsPerMatch}` : 'Đang kết nối...'}
        </div>
      </header>

      {/* Main 67% Safe Zone (~1286px) */}
      <section className="h-[1286px] px-11 pt-7 pb-4 flex flex-col relative z-10">
        <AnimatePresence mode="wait">
          {(!gameState || gameState.phase === 'IDLE') && (
            <motion.div
              key="idle"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="flex-1 flex flex-col items-center justify-center text-center gap-6"
            >
              <div className="bg-white/95 text-[#1c1033] rounded-[34px] p-12 shadow-2xl max-w-[900px]">
                <h1 className="text-[44px] font-black leading-tight">
                  {gameState?.phase === 'IDLE'
                    ? 'Kho câu hỏi đang trống — hãy thêm câu hỏi trong trang /admin!'
                    : 'Đang kết nối máy chủ Đấu Trí Live...'}
                </h1>
              </div>
            </motion.div>
          )}

          {(gameState?.phase === 'QUESTION' || gameState?.phase === 'REVEAL') && (
            <motion.div
              key={`q-${gameState.question?.id}`}
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -18 }}
              transition={{ type: 'spring', stiffness: 260, damping: 24 }}
              className="flex flex-col gap-5 h-full"
            >
              {/* Meta row */}
              <div className="flex items-center justify-between">
                <span className="bg-gradient-to-r from-amber-500 to-orange-600 px-6 py-2 rounded-full text-[25px] font-black shadow-lg">
                  {gameState.question?.category || 'Kiến thức chung'}
                </span>
                <span className="flex items-center gap-2.5 bg-white/15 border border-white/20 px-5 py-2 rounded-full text-[24px] font-bold">
                  <Users className="w-6 h-6 text-cyan-300" />
                  {tick?.answerCount ?? gameState.answerCount} đã trả lời
                </span>
              </div>

              {/* Countdown Timer */}
              <div className="flex items-center gap-4">
                <div className="flex-1 h-6 bg-white/20 rounded-full overflow-hidden p-1">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      isUrgent
                        ? 'bg-gradient-to-r from-rose-500 to-amber-400'
                        : 'bg-gradient-to-r from-teal-300 to-sky-400'
                    }`}
                    style={{ width: `${timerPct}%` }}
                  />
                </div>
                <motion.div
                  animate={isUrgent ? { scale: [1, 1.15, 1] } : { scale: 1 }}
                  transition={{ repeat: isUrgent ? Infinity : 0, duration: 0.45 }}
                  className={`w-[78px] h-[78px] rounded-full border-4 border-white flex items-center justify-center text-[36px] font-black shadow-xl ${
                    isUrgent ? 'bg-rose-600' : 'bg-violet-600'
                  }`}
                >
                  {sec}
                </motion.div>
              </div>

              {/* Question Card */}
              <div className="bg-white/95 text-[#1a0f33] rounded-[32px] px-10 py-9 text-center shadow-[0_18px_45px_rgba(0,0,0,0.4)] border-b-[8px] border-violet-200">
                <h1 className="text-[42px] font-black leading-[1.3]">
                  {gameState.question?.question}
                </h1>
              </div>

              {/* 50/50 Like Gauge */}
              <div
                className={`rounded-2xl px-6 py-3.5 border transition-all ${
                  gameState.fiftyFiftyTriggered
                    ? 'bg-amber-400/25 border-amber-300 shadow-[0_0_28px_rgba(251,191,36,0.4)]'
                    : 'bg-black/35 border-white/15'
                }`}
              >
                <div className="flex items-center justify-between text-[24px] font-bold mb-2">
                  <span className="flex items-center gap-2">
                    <Heart className="w-6 h-6 text-rose-400 fill-rose-400" />
                    Thả tim mở trợ giúp <strong className="text-amber-300">50/50</strong>
                  </span>
                  <span className="font-black text-amber-300">
                    {gameState.fiftyFiftyTriggered ? 'ĐÃ MỞ 50/50 ✨' : `${likes} / ${likeTarget}`}
                  </span>
                </div>
                <div className="h-3.5 bg-white/15 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-rose-500 via-pink-500 to-amber-300 rounded-full transition-all duration-300"
                    style={{ width: `${likePct}%` }}
                  />
                </div>
              </div>

              {/* 4 Kahoot Answer Cards */}
              <div className="grid grid-cols-2 gap-5">
                {(gameState.question?.options || []).map((opt, idx) => {
                  const isReveal = gameState.phase === 'REVEAL';
                  const stats = gameState.revealStats;
                  const isCorrect = isReveal && stats?.correctIndex === idx;
                  const isWrong = isReveal && stats && stats.correctIndex !== idx;
                  const isEliminated = !isReveal && (gameState.eliminatedIndices || []).includes(idx);
                  const count = stats?.counts?.[idx] || 0;
                  const pct = stats?.totalAnswers > 0 ? Math.round((count / stats.totalAnswers) * 100) : 0;

                  return (
                    <motion.div
                      key={idx}
                      animate={{
                        scale: isCorrect ? 1.04 : isEliminated || isWrong ? 0.95 : 1,
                        opacity: isEliminated ? 0.22 : isWrong ? 0.35 : 1
                      }}
                      transition={{ type: 'spring', stiffness: 300, damping: 22 }}
                      className={`rounded-[26px] p-6 min-h-[205px] flex flex-col justify-between shadow-2xl ${OPTION_STYLES[idx]} ${
                        isCorrect ? 'ring-[6px] ring-white shadow-[0_0_45px_rgba(255,255,255,0.7)] z-10' : ''
                      } ${isEliminated ? 'grayscale' : ''}`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[30px] opacity-90">{SHAPES[idx]}</span>
                        <span className="bg-black/30 px-4 py-1 rounded-xl text-[30px] font-black">
                          {LETTERS[idx]}
                        </span>
                      </div>
                      <div className={`text-[34px] font-black leading-snug my-2 ${isEliminated ? 'line-through' : ''}`}>
                        {opt}
                      </div>
                      <div className="text-[23px] font-extrabold min-h-[30px]">
                        {isReveal ? `${isCorrect ? '✅ ' : ''}${count} chọn (${pct}%)` : ''}
                      </div>
                    </motion.div>
                  );
                })}
              </div>

              {/* Fastest Correct Box during REVEAL */}
              <AnimatePresence>
                {gameState.phase === 'REVEAL' && gameState.revealStats?.fastestCorrect?.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="bg-black/45 border border-white/20 rounded-3xl px-6 py-4"
                  >
                    <div className="flex items-center justify-center gap-2 text-[22px] font-black text-amber-300 mb-3">
                      <Zap className="w-6 h-6 fill-amber-300" />
                      TRẢ LỜI ĐÚNG NHANH NHẤT
                    </div>
                    <div className="flex justify-center flex-wrap gap-3">
                      {gameState.revealStats.fastestCorrect.map((p) => (
                        <div key={p.userId} className="flex items-center gap-3 bg-white/15 pl-2 pr-4 py-1.5 rounded-full text-[23px] font-bold">
                          <img src={safeAvatar(p.avatar, p.nickname)} alt="" className="w-10 h-10 rounded-full object-cover border-2 border-white" />
                          <span>{p.nickname}</span>
                          <span className="text-amber-300 font-black">+{p.points}</span>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}

          {gameState?.phase === 'LEADERBOARD' && (
            <motion.div
              key="leaderboard"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col gap-6 pt-4"
            >
              <div className="text-center">
                <div className="text-[24px] font-black tracking-[3px] text-amber-300">BẢNG XẾP HẠNG HIỆN TẠI</div>
                <h2 className="text-[52px] font-black flex items-center justify-center gap-4 mt-1">
                  <Trophy className="w-12 h-12 text-amber-400" />
                  TOP 5 DẪN ĐẦU
                </h2>
              </div>

              <div className="flex flex-col gap-4 mt-2">
                {(gameState.leaderboard || []).length === 0 ? (
                  <div className="bg-white/15 border border-white/20 rounded-3xl p-10 text-center text-[32px] font-bold">
                    Chưa có ai ghi điểm — Comment A / B / C / D ngay!
                  </div>
                ) : (
                  gameState.leaderboard.map((p, idx) => (
                    <motion.div
                      key={p.userId}
                      initial={{ opacity: 0, x: -30 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: idx * 0.08 }}
                      className={`flex items-center gap-5 rounded-3xl px-7 py-5 border ${
                        idx === 0
                          ? 'bg-gradient-to-r from-amber-500/40 to-orange-500/35 border-amber-300 shadow-[0_0_30px_rgba(251,191,36,0.3)]'
                          : 'bg-white/14 border-white/20'
                      }`}
                    >
                      <div className="w-14 text-center text-[36px] font-black">
                        {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                      </div>
                      <img src={safeAvatar(p.avatar, p.nickname)} alt="" className="w-[74px] h-[74px] rounded-full object-cover border-[3px] border-white" />
                      <div className="flex-1 min-w-0">
                        <div className="text-[34px] font-black truncate">{p.nickname}</div>
                        <div className="flex items-center gap-3 text-[23px] text-white/85 font-semibold">
                          <span>{p.lastDelta > 0 ? `+${p.lastDelta} điểm` : 'Giữ hạng'}</span>
                          {p.streak >= 2 && (
                            <span className="inline-flex items-center gap-1 text-amber-300">
                              <Flame className="w-5 h-5 fill-amber-400" /> Chuỗi {p.streak}
                            </span>
                          )}
                          {p.streakShields > 0 && (
                            <span className="inline-flex items-center gap-1 text-cyan-300">
                              <Shield className="w-5 h-5 fill-cyan-400/40" /> Khiên
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="text-[40px] font-black text-amber-300">
                        {p.score.toLocaleString('vi-VN')}
                      </div>
                    </motion.div>
                  ))
                )}
              </div>
            </motion.div>
          )}

          {gameState?.phase === 'PODIUM' && (
            <motion.div
              key="podium"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center justify-center flex-1 gap-8"
            >
              <div className="text-center">
                <div className="text-[26px] font-black tracking-[3px] text-amber-300">KẾT THÚC TRẬN ĐẤU</div>
                <h2 className="text-[54px] font-black flex items-center justify-center gap-4 mt-1">
                  <Crown className="w-14 h-14 text-amber-400 fill-amber-400" />
                  VINH DANH TOP 3
                </h2>
              </div>

              <div className="flex items-end justify-center gap-6 w-full px-4 mt-6">
                {[
                  { rank: 2, p: gameState.podium?.[1], h: 'h-[260px]', bg: 'from-slate-200 to-slate-400 text-slate-900', medal: '🥈' },
                  { rank: 1, p: gameState.podium?.[0], h: 'h-[350px]', bg: 'from-amber-300 to-orange-500 text-[#2b0f6b]', medal: '👑' },
                  { rank: 3, p: gameState.podium?.[2], h: 'h-[200px]', bg: 'from-amber-600 to-amber-900 text-white', medal: '🥉' }
                ].map((slot, i) => (
                  <motion.div
                    key={slot.rank}
                    initial={{ opacity: 0, y: 80 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.15, type: 'spring', stiffness: 200 }}
                    className="flex-1 flex flex-col items-center"
                  >
                    <div className="text-[46px] mb-2">{slot.medal}</div>
                    {slot.p ? (
                      <>
                        <img
                          src={safeAvatar(slot.p.avatar, slot.p.nickname)}
                          alt=""
                          className="w-[126px] h-[126px] rounded-full object-cover border-4 border-amber-300 shadow-2xl mb-3"
                        />
                        <div className="text-[30px] font-black truncate max-w-[290px]">{slot.p.nickname}</div>
                        <div className="text-[28px] font-black text-amber-300 mb-4">
                          {slot.p.score.toLocaleString('vi-VN')} đ
                        </div>
                      </>
                    ) : (
                      <div className="text-[28px] opacity-60 mb-4">—</div>
                    )}
                    <div className={`w-full ${slot.h} bg-gradient-to-b ${slot.bg} rounded-t-[28px] flex items-center justify-center text-[68px] font-black shadow-2xl`}>
                      {slot.rank}
                    </div>
                  </motion.div>
                ))}
              </div>

              <div className="text-[26px] font-bold text-white/85 flex items-center gap-2">
                <Sparkles className="w-7 h-7 text-amber-300" />
                Trận mới sẽ tự động bắt đầu ngay sau đây...
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Gift Alert Banner */}
      <AnimatePresence>
        {giftBanner && (
          <motion.div
            key={giftBanner.key}
            initial={{ opacity: 0, y: -60, scale: 0.85 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -40, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 320, damping: 22 }}
            className={`absolute top-[175px] left-11 right-11 z-40 flex items-center gap-5 px-7 py-5 rounded-[28px] border-[3px] border-amber-300 shadow-[0_20px_60px_rgba(255,0,110,0.65)] ${
              giftBanner.tier === 'large'
                ? 'bg-gradient-to-r from-amber-500 via-orange-600 to-pink-600'
                : 'bg-gradient-to-r from-pink-600 to-violet-700'
            }`}
          >
            <img src={safeAvatar(giftBanner.avatar, giftBanner.nickname)} alt="" className="w-20 h-20 rounded-full object-cover border-[3px] border-white" />
            <div className="flex-1 min-w-0">
              <div className="text-[32px] font-black flex items-center gap-2 truncate">
                <Gift className="w-8 h-8 text-amber-300 shrink-0" />
                {giftBanner.nickname} tặng {giftBanner.giftName}!
              </div>
              <div className="text-[28px] font-extrabold text-amber-200">{giftBanner.effectText}</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom 25% Safe Zone (480px — clear for TikTok native chat & right action icons) */}
      <footer className="h-[480px] px-11 pt-2 pb-10 pr-[135px] flex flex-col justify-between relative z-10 pointer-events-none">
        <div className="flex flex-wrap gap-2.5 content-start max-h-[190px] overflow-hidden">
          {feed.map((f) => (
            <motion.div
              key={f.key}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex items-center gap-2.5 bg-black/45 border border-white/20 pl-2 pr-4 py-1.5 rounded-full text-[22px] font-bold"
            >
              <img src={safeAvatar(f.avatar, f.nickname)} alt="" className="w-8 h-8 rounded-full object-cover" />
              <span>{f.nickname} đã chốt!</span>
            </motion.div>
          ))}
        </div>

        <div className="space-y-1.5 text-[23px] text-white/75 font-semibold">
          <div>💬 Comment <strong className="text-white">A / B / C / D</strong> (hoặc 1–4) để chơi ngay</div>
          <div>🎁 Quà tặng: <strong className="text-amber-300">x2 • x3 +5 giây • x5 + Khiên giữ chuỗi</strong></div>
        </div>
      </footer>

      {/* Unlock Audio button (desktop browsers; hides once unlocked or in OBS) */}
      {!audioUnlocked && isSpeaker && (
        <button
          onClick={() => audioRef.current.unlock().then(() => setAudioUnlocked(true))}
          className="absolute bottom-8 right-8 z-50 flex items-center gap-3 bg-amber-400 hover:bg-amber-300 text-[#1c1033] font-black text-[24px] px-7 py-4 rounded-full shadow-2xl cursor-pointer"
        >
          <Volume2 className="w-7 h-7" />
          Bấm bật Nhạc & Giọng MC
        </button>
      )}

      {/* Paused Overlay */}
      {gameState?.paused && (
        <div className="absolute inset-0 bg-[#0b0618]/70 backdrop-blur-sm z-40 flex items-center justify-center">
          <div className="flex items-center gap-4 bg-black/70 border-2 border-white/30 px-12 py-7 rounded-3xl text-[52px] font-black">
            <Pause className="w-14 h-14 text-amber-400" />
            ĐANG TẠM DỪNG
          </div>
        </div>
      )}
    </StageFrame>
  );
}
