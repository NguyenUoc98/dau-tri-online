import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Crown, Flame, Gift, Heart, MessageCircle, Pause, Shield,
  Trophy, Users, Volume2
} from 'lucide-react';
import { StageFrame, STAGE_W, STAGE_H } from '../components/StageFrame.jsx';
import { ArenaBackground } from '../components/ArenaBackground.jsx';
import { SpinWheel } from '../components/SpinWheel.jsx';
import { AudioEngine } from '../lib/audioEngine.js';
import {
  BLUE, EASE, MUTED, NAVY, buildGiftTiers, getModeTheme, rise
} from '../components/modes/modeTheme.js';
import { Avatar, CountUp } from '../components/modes/SharedStageParts.jsx';
import { QuizQuestionView, QuizRevealView } from '../components/modes/QuizView.jsx';
import { ModeLogo } from '../components/modes/ModeLogo.jsx';
import { ModeLobbyScreen } from '../components/modes/ModeLobby.jsx';
import { ScrambleStageView } from '../components/modes/ScrambleView.jsx';
import { TranslateStageView } from '../components/modes/TranslateView.jsx';
import { HiddenWordStageView } from '../components/modes/HiddenWordView.jsx';

const PHASE_VARIANT = { LOBBY: 'question', INTERMISSION: 'question', SPIN: 'question', ANNOUNCE: 'question', QUESTION: 'question', REVEAL: 'reveal', LEADERBOARD: 'leaderboard', PODIUM: 'podium' };
const RANK_STYLE = [
  { bg: '#fff2d6', fg: '#995c00' },
  { bg: '#eef1f6', fg: '#4b5873' },
  { bg: '#fbe9dc', fg: '#9a4b14' }
];

/** Bảng chú giải chi tiết Quà tặng & Trợ giúp theo chế độ đang chơi */
function GiftGuideCard({ gameMode = 'quiz', likeTarget = 100, medium = 10, shield = 50, large = 100, delay = 0.2 }) {
  const theme = getModeTheme(gameMode);
  const tiers = buildGiftTiers(gameMode, medium, shield, large);
  return (
    <motion.div {...rise(delay)} className="card rounded-[28px] px-7 py-5 w-full flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[22px] font-extrabold flex items-center gap-2" style={{ color: NAVY }}>
          <Gift className="w-6 h-6 text-[#d48806]" />
          Chú giải Quà tặng &amp; Trợ giúp
        </span>
        <span className="text-[17px] font-semibold" style={{ color: MUTED }}>
          Mỗi phần quà = 1 trợ giúp · Hiệu lực ngay câu đang/sắp chơi
        </span>
      </div>

      <div className="rounded-[18px] px-4 py-2.5 bg-[#fff5f5] border border-[#ffd6d7] flex items-center gap-3">
        <span className="w-11 h-11 rounded-xl bg-white flex items-center justify-center text-[24px] shrink-0 shadow-xs">❤️</span>
        <div className="min-w-0">
          <div className="text-[19px] font-extrabold text-[#c4202f] leading-tight">
            {theme.guideLikeTitle(likeTarget)}
          </div>
          <div className="text-[16px] font-semibold leading-snug" style={{ color: MUTED }}>
            {theme.guideLikeDesc}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">

        {tiers.map((t) => (
          <div
            key={t.key}
            className="rounded-[18px] px-4 py-2.5 border flex items-center gap-3"
            style={t.hot
              ? { background: '#fff7e0', borderColor: '#f5c96a' }
              : { background: '#f4f7fc', borderColor: '#e2e8f4' }}
          >
            <span className="w-11 h-11 rounded-xl bg-white flex items-center justify-center text-[24px] shrink-0 shadow-xs">
              {t.gift?.emoji || '🎁'}
            </span>
            <div className="min-w-0">
              <div className="text-[19px] font-extrabold leading-tight" style={{ color: t.hot ? '#995c00' : NAVY }}>
                {t.coins} → <span style={{ color: t.hot ? '#b45309' : BLUE }}>{t.mult}{t.shortExtra ? ` & ${t.shortExtra}` : ''}</span>
              </div>
              <div className="text-[16px] font-semibold leading-snug" style={{ color: MUTED }}>
                {t.detail}
              </div>
            </div>
          </div>
        ))}
      </div>

      {theme.showShieldExplainer ? (
        <div className="rounded-[16px] px-4 py-2.5 bg-[#eef4ff] border border-[#d6e4ff] flex items-start gap-2.5 text-[17px] leading-snug" style={{ color: NAVY }}>
          <Shield className="w-5 h-5 shrink-0 mt-0.5" style={{ color: BLUE }} />
          <span>
            <strong style={{ color: BLUE }}>Khiên bảo vệ là gì?</strong> Khi có <strong style={{ color: BLUE }}>🛡️ Khiên</strong>, nếu lỡ trả lời sai hoặc bỏ lỡ 1 câu, bạn vẫn <strong style={{ color: NAVY }}>giữ nguyên chuỗi thắng 🔥</strong>{' '}
            <span style={{ color: MUTED }}>(đúng liên tiếp cộng thưởng tới +50% điểm mỗi câu)</span>.
          </span>
        </div>
      ) : (
        <div className="rounded-[16px] px-4 py-2.5 bg-[#eef4ff] border border-[#d6e4ff] flex items-start gap-2.5 text-[17px] leading-snug" style={{ color: NAVY }}>
          <Flame className="w-5 h-5 shrink-0 mt-0.5 text-[#f2a91a]" />
          <span>
            <strong style={{ color: BLUE }}>Luật 1 lượt/câu:</strong> Mỗi người chỉ được chốt <strong style={{ color: NAVY }}>1 bình luận đầu tiên</strong> mỗi câu — đoán chuẩn liên tiếp để cộng thưởng chuỗi thắng tới <strong style={{ color: NAVY }}>+50% điểm</strong>!
          </span>
        </div>
      )}
    </motion.div>
  );
}

function AudioDebug({ audio }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t); }, []);
  return (
    <div className="absolute left-2 bottom-2 z-50 bg-black/80 text-white text-[22px] p-2 rounded">
      ctx={audio.ctx?.state || 'none'} | speaker={String(audio.isSpeaker)} | bgmActive={String(audio._bgmActive)} | {audio.dbg || '-'}
    </div>
  );
}

export default function PlayStage() {
  const [gameState, setGameState] = useState(null);
  const [tick, setTick] = useState(null);
  const [tiktok, setTiktok] = useState({ connected: false, username: '', viewerCount: 0 });
  const [feed, setFeed] = useState([]);
  const [giftBanner, setGiftBanner] = useState(null);
  const [isSpeaker, setIsSpeaker] = useState(true);
  const [needsAudioTap, setNeedsAudioTap] = useState(false);

  const audioRef = useRef(null);
  const wakeLockRef = useRef(null);
  const lastLobbyCountingRef = useRef(false);
  if (!audioRef.current) audioRef.current = new AudioEngine();
  const stageIdRef = useRef(`stage-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  const confettiRef = useRef(null);
  const confettiState = useRef({ particles: [], raf: null });
  const lastPhaseRef = useRef(null);
  const lastQuestionIdRef = useRef(null);
  const lastSecondRef = useRef(-1);
  const giftTimerRef = useRef(null);
  const podiumCardRefs = useRef([null, null, null]);
  const podiumAnchorsRef = useRef([
    { x: STAGE_W * 0.27, y: STAGE_H * 0.57 },
    { x: STAGE_W * 0.5, y: STAGE_H * 0.49 },
    { x: STAGE_W * 0.73, y: STAGE_H * 0.61 }
  ]);
  const handlePodiumAnchors = useRef((anchors) => {
    podiumAnchorsRef.current = anchors;
    anchors.forEach((pt, idx) => {
      const el = podiumCardRefs.current[idx];
      if (!el) return;
      el.style.left = `${pt.x}px`;
      el.style.top = `${pt.y}px`;
    });
  }).current;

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
    let disposed = false;

    const requestWakeLock = async () => {
      if (disposed || !('wakeLock' in navigator)) return;
      try {
        if (wakeLockRef.current && !wakeLockRef.current.released) return;
        wakeLockRef.current = await navigator.wakeLock.request('screen');
      } catch {
        // Bỏ qua nếu trình duyệt không hỗ trợ hoặc đang chạy qua HTTP LAN
      }
    };

    const syncAudioState = () => {
      if (disposed) return;
      if (audio.isUnlocked()) {
        setNeedsAudioTap(false);
        clearInterval(unlockRetry);
      }
    };

    // Tự bật nhạc & giọng MC: thử mở âm thanh ngay, thử lại định kỳ cho tới khi trình duyệt cho phép,
    // và mở ngay ở lần tương tác đầu tiên (bất kỳ click/phím/chạm nào trên trang, đặc biệt trên iOS Safari/PWA).
    void audio.unlock(false).then(syncAudioState);
    const tapHintTimer = setTimeout(() => {
      if (!disposed && !audio.isUnlocked()) setNeedsAudioTap(true);
    }, 600);
    const unlockRetry = setInterval(() => {
      if (audio.isUnlocked()) {
        syncAudioState();
      } else {
        void audio.unlock(false).then(syncAudioState);
      }
    }, 1500);

    const GESTURES = ['touchstart', 'pointerdown', 'click', 'keydown'];
    const onGesture = () => {
      void audio.unlock(true).then(syncAudioState);
      void requestWakeLock();
    };
    GESTURES.forEach((ev) => window.addEventListener(ev, onGesture, { passive: true }));

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void requestWakeLock();
        void audio.unlock(false).then(() => {
          if (!disposed) setNeedsAudioTap(!audio.isUnlocked());
        });
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    let ws;
    let reconnectTimer;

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
            const phaseChanged = st.phase !== lastPhaseRef.current ||
              (st.question?.id && st.question.id !== lastQuestionIdRef.current);

            if (st.paused) {
              audio.stopBgm();
            } else if (st.phase === 'QUESTION' || st.phase === 'LOBBY') {
              audio.setBgmLevel(1.0);
              audio.startBgm(false);
            } else {
              // Giữ nhạc nền chạy liên tục nhưng hạ âm lượng êm hơn ở các pha quay chủ đề, mở đáp án, BXH, Podium, nghỉ giữa trận
              audio.setBgmFast(false);
              audio.setBgmLevel(0.35);
              audio.startBgm(false);
            }

            if (st.phase === 'ANNOUNCE' && phaseChanged) {
              setFeed([]);
              lastSecondRef.current = -1;
              audio.playSfx('questionStart');
            } else if (st.phase === 'QUESTION' && phaseChanged) {
              setFeed([]);
              lastSecondRef.current = -1;
              audio.playSfx('questionStart');
            } else if (st.phase === 'REVEAL') {
              if (phaseChanged) audio.playSfx('reveal');
            } else if (st.phase === 'LOBBY') {
              if (st.lobby?.counting && !lastLobbyCountingRef.current) audio.playSfx('questionStart');
            } else if (st.phase === 'INTERMISSION' && phaseChanged) {
              lastSecondRef.current = -1;
              audio.playSfx('questionStart');
            } else if (st.phase === 'PODIUM') {
              if (phaseChanged) {
                audio.playSfx('podium');
                launchConfetti(140);
              }
            }

            lastPhaseRef.current = st.phase;
            lastLobbyCountingRef.current = Boolean(st.lobby?.counting);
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
            const interTick = msg.data.phase === 'INTERMISSION' && sec > 0 && sec <= 3;
            audio.setBgmFast(urgent);
            if ((urgent || interTick) && sec !== lastSecondRef.current) {
              lastSecondRef.current = sec;
              audio.playSfx('tick');
            }
          } else if (msg.type === 'answer_feed') {
            audio.playSfx('answerPop');
            setTick(prev => prev ? { ...prev, answerCount: msg.data.answerCount } : prev);
            setFeed(prev => [
              { ...msg.data, key: msg.data.userId || `${msg.data.nickname}-${Date.now()}` },
              ...prev.filter(x => x.userId !== msg.data.userId)
            ].slice(0, 29));
          } else if (msg.type === 'like_progress') {
            if (msg.data.newlyTriggered) audio.playSfx('fiftyFifty');
            setGameState(prev => prev ? {
              ...prev,
              likes: msg.data.likes,
              likeTarget: msg.data.target,
              likeReveals: msg.data.likeReveals ?? prev.likeReveals ?? 0,
              fiftyFiftyTriggered: msg.data.fiftyFiftyTriggered,
              eliminatedIndices: msg.data.eliminatedIndices
            } : prev);
          } else if (msg.type === 'mode_progress') {
            setGameState(prev => {
              if (!prev || prev.phase !== 'QUESTION') return prev;
              if (msg.data?.questionId && prev.question?.id && msg.data.questionId !== prev.question.id) {
                return prev;
              }
              return { ...prev, modeState: msg.data.modeState };
            });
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
      clearTimeout(tapHintTimer);
      clearInterval(unlockRetry);
      GESTURES.forEach((ev) => window.removeEventListener(ev, onGesture));
      document.removeEventListener('visibilitychange', onVisibility);
      try { wakeLockRef.current?.release(); } catch {}
      clearTimeout(reconnectTimer);
      clearTimeout(giftTimerRef.current);
      audio.stopAllAudio();
      try { ws?.close(); } catch {}
    };
  }, []);

  const remainingMs = tick?.remainingMs ?? gameState?.remainingMs ?? 0;
  const totalMs = tick?.totalMs ?? gameState?.totalMs ?? 20000;
  const sec = Math.max(0, Math.ceil(remainingMs / 1000));
  const timerFrac = totalMs > 0 ? Math.max(0, Math.min(1, remainingMs / totalMs)) : 0;
  const phase = gameState?.phase;
  const isQuestion = phase === 'QUESTION';
  const isReveal = phase === 'REVEAL';
  const isUrgent = isQuestion && sec > 0 && sec <= 5;
  const isTimeUp = isQuestion && sec === 0;
  const likes = gameState?.likes ?? 0;
  const gameMode = gameState?.gameMode || 'quiz';
  const question = gameState?.question;
  const activeViewMode = question?.type || (gameMode === 'mixed' ? 'quiz' : gameMode);
  const activeRoundMode = (isQuestion || isReveal) && question?.type ? question.type : gameMode;
  const likeTarget = gameState?.likeTarget ?? (activeRoundMode === 'quiz' ? 100 : 10);
  const likeReveals = gameState?.likeReveals ?? 0;
  const displayLikes = activeRoundMode === 'quiz' ? likes : (likeTarget > 0 ? likes % likeTarget : 0);
  const likePct = likeTarget > 0
    ? Math.min(100, ((activeRoundMode === 'quiz' ? likes : displayLikes) / likeTarget) * 100)
    : 100;
  const answerCount = tick?.answerCount ?? gameState?.answerCount ?? 0;
  const isSpin = phase === 'SPIN';
  // Trong lúc quay, câu sắp tới chưa được tính vào questionNumber
  const qNum = (gameState?.questionNumber ?? 0) + (isSpin ? 1 : 0);
  const qTotal = gameState?.questionsPerMatch ?? 10;
  const stats = gameState?.revealStats;
  const correctIdx = stats?.correctIndex ?? -1;
  const modeTheme = getModeTheme(gameMode);
  const roundTheme = getModeTheme(activeRoundMode);
  const isAnnounce = phase === 'ANNOUNCE' && gameState?.announce;
  const arenaMode = isAnnounce && gameState.announce.gameType
    ? gameState.announce.gameType
    : ((isQuestion || isReveal) && question?.type ? question.type : (gameMode === 'mixed' ? 'quiz' : gameMode));

  return (
    <StageFrame>
      <ArenaBackground
        variant={PHASE_VARIANT[phase] || 'question'}
        gameMode={arenaMode}
        heat={isUrgent ? 1 : isTimeUp ? 0.5 : 0}
        highlight={isReveal && activeViewMode === 'quiz' ? correctIdx : -1}
        podiumPlayers={phase === 'PODIUM' ? gameState?.podium : null}
        onPodiumAnchors={handlePodiumAnchors}
      />
      <canvas ref={confettiRef} width={STAGE_W} height={STAGE_H} className="absolute inset-0 pointer-events-none z-30" />

      {/* Top Safe Zone: chừa khoảng trống trên cùng cho host pill, Daily Ranking & Mục tiêu LIVE của TikTok */}
      <motion.header
        initial={{ opacity: 0, y: -30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: EASE }}
        className="h-[200px] px-11 pb-1.5 flex items-end justify-end gap-4 z-10 relative"
        style={{ color: NAVY }}
      >
        {isQuestion && (
          <div className="flex items-center gap-3 mr-auto min-w-0">
          <motion.div {...rise(0.05)} className="card h-[60px] rounded-full pl-2 pr-5 flex items-center gap-2.5">
            <span className="w-11 h-11 rounded-full bg-[#e8efff] flex items-center justify-center shrink-0">
              <Users className="w-6 h-6" style={{ color: BLUE }} />
            </span>
            <span className="num text-[28px] font-extrabold">{answerCount.toLocaleString('vi-VN')}</span>
            <span className="text-[20px] font-semibold" style={{ color: MUTED }}>đã trả lời</span>
          </motion.div>
          <motion.div {...rise(0.12)} className="card h-[60px] rounded-full pl-2 pr-5 flex items-center gap-2.5">
            <span className="w-11 h-11 rounded-full bg-[#ffe8ea] flex items-center justify-center shrink-0">
              <Heart className="w-6 h-6 text-[#e5484d] fill-[#e5484d]" />
            </span>
            {gameState.fiftyFiftyTriggered ? (
              <span className="text-[20px] font-bold text-[#18794e]">{roundTheme.likeHeaderDone}</span>
            ) : (
              <>
                <span className="num text-[24px] font-extrabold">
                  {displayLikes}<span className="font-semibold" style={{ color: MUTED }}>/{likeTarget}</span>
                </span>
                <span className="block w-[64px] h-2 rounded-full bg-[#e8edf5] overflow-hidden">
                  <span className="block h-full rounded-full bg-[#e5484d] transition-[width] duration-300" style={{ width: `${likePct}%` }} />
                </span>
                <span className="text-[20px] font-semibold" style={{ color: MUTED }}>{roundTheme.likeHeaderPending}</span>
                {activeRoundMode !== 'quiz' && likeReveals > 0 && (
                  <span className="pill pill-green h-7 px-2.5 text-[16px] font-extrabold num">+{likeReveals}</span>
                )}
              </>
            )}
          </motion.div>
          </div>
        )}
        <div className="card h-[76px] px-6 rounded-[22px] flex flex-col justify-center gap-1.5 shrink-0">
          {!gameState ? (
            <span className="text-[22px] font-semibold" style={{ color: MUTED }}>Đang kết nối...</span>
          ) : (
            <>
              <span className="flex items-baseline gap-2.5 text-[22px] font-semibold" style={{ color: MUTED }}>
                Trận <span className="num font-extrabold text-[24px]" style={{ color: NAVY }}>{gameState.matchNumber}</span>
                {phase !== 'PODIUM' && phase !== 'IDLE' && phase !== 'LOBBY' && phase !== 'INTERMISSION' && (
                  <>· Câu <span className="num font-extrabold text-[24px]" style={{ color: NAVY }}>{qNum}/{qTotal}</span></>
                )}
              </span>
              <span className="block w-[190px] h-[6px] rounded-full bg-[#e8edf5] overflow-hidden">
                <span
                  className="block h-full rounded-full transition-[width] duration-500"
                  style={{ width: `${phase === 'PODIUM' ? 100 : Math.min(100, (qNum / Math.max(1, qTotal)) * 100)}%`, background: modeTheme.accent }}
                />
              </span>
            </>
          )}
        </div>
      </motion.header>

      {/* Main Safe Zone: pha câu hỏi giữ 1240px (trên vùng 480px chat/bàn phím); các màn khác mở rộng 1380px để căn giữa cân đối hơn */}
      <section className={`${isQuestion ? 'h-[1240px]' : 'h-[1380px]'} px-11 pt-4 pb-4 flex flex-col relative z-10`} style={{ color: NAVY }}>
        <AnimatePresence mode="wait">
          {(!gameState || phase === 'IDLE') && (
            <motion.div
              key="idle"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex-1 flex flex-col justify-center"
            >
              <div
                className="card rounded-[30px] px-12 py-11 flex items-center justify-between gap-8 border-2"
                style={{ background: modeTheme.heroBg, borderColor: modeTheme.accentBorder }}
              >
                <div className="flex flex-col gap-4 min-w-0">
                  <span
                    className="pill self-start h-11 px-4 text-[22px] font-extrabold text-white"
                    style={{ background: modeTheme.accent }}
                  >
                    {modeTheme.label}
                  </span>
                  <h1 className="m-0 text-[44px] font-extrabold leading-tight [text-wrap:balance]">
                    {phase === 'IDLE'
                      ? `Chế độ "${modeTheme.label}" chưa có câu hỏi — hãy thêm hoặc nạp bộ mẫu trong trang /admin!`
                      : 'Đang kết nối máy chủ Đấu Trí Live...'}
                  </h1>
                </div>
                <ModeLogo gameMode={gameMode} />
              </div>
            </motion.div>
          )}

          {phase === 'LOBBY' && (
            <motion.div
              key="lobby"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className={`flex flex-col ${gameMode === 'mixed' ? 'justify-start pt-6' : 'justify-center'} h-full`}
            >
              <ModeLobbyScreen
                gameMode={gameMode}
                enabledGameModes={gameState?.enabledGameModes}
                lobby={gameState.lobby}
                matchNumber={gameState.matchNumber}
                likeTarget={likeTarget}
                remainingMs={gameState.remainingMs}
                medium={gameState?.giftMediumDiamonds ?? 10}
                shield={gameState?.giftShieldDiamonds ?? 50}
                large={gameState?.giftLargeDiamonds ?? 100}
                hiddenRevealIntervalSec={gameState?.hiddenRevealIntervalSec ?? 10}
                onCountTick={() => audioRef.current?.playSfx('tick')}
              />
            </motion.div>
          )}

          {phase === 'INTERMISSION' && (
            <motion.div
              key={`intermission-${gameState.matchNumber}`}
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.45, ease: EASE }}
              className="flex flex-col items-center justify-center gap-4 h-full"
            >
              {/* Thẻ thông báo trận mới */}
              <motion.div
                {...rise(0.05)}
                className="card na-sheen rounded-[34px] px-10 py-7 w-full flex items-center justify-between gap-6 border-2"
                style={{ background: modeTheme.heroBg, borderColor: modeTheme.accentBorder }}
              >
                <div className="flex flex-col items-start text-left gap-3 min-w-0">
                  <span
                    className="pill h-11 px-5 text-[22px] font-extrabold"
                    style={{ background: modeTheme.accentSoft, color: modeTheme.accentDark }}
                  >
                    ✨ Nghỉ giải lao · {modeTheme.label}
                  </span>
                  <h1 className="m-0 text-[50px] font-black leading-tight tracking-[-0.8px]" style={{ color: NAVY }}>
                    Trận #{gameState.matchNumber} sắp bắt đầu!
                  </h1>
                  <p className="m-0 text-[23px] font-semibold" style={{ color: MUTED }}>
                    Điểm số đã được làm mới — Cơ hội lên Top 1 chia đều cho tất cả mọi người!
                  </p>
                </div>
                <ModeLogo gameMode={gameMode} />
              </motion.div>

              {/* Vòng tròn đếm ngược */}
              <div className="relative flex items-center justify-center my-1">
                {sec > 0 && sec <= 3 && (
                  <motion.span
                    key={`inter-pulse-${sec}`}
                    initial={{ scale: 0.9, opacity: 0.7 }}
                    animate={{ scale: 1.3, opacity: 0 }}
                    transition={{ duration: 0.85, ease: 'easeOut' }}
                    className="absolute w-[320px] h-[320px] rounded-full border-[6px] border-[#e5484d] pointer-events-none"
                  />
                )}
                <div className="card rounded-full w-[320px] h-[320px] flex flex-col items-center justify-center relative">
                  <svg className="absolute inset-0 -rotate-90" width="320" height="320" viewBox="0 0 320 320">
                    <circle cx="160" cy="160" r="140" fill="none" stroke="#e8edf5" strokeWidth="16" />
                    <circle
                      cx="160"
                      cy="160"
                      r="140"
                      fill="none"
                      stroke={sec <= 3 ? '#e5484d' : BLUE}
                      strokeWidth="16"
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 140}
                      strokeDashoffset={2 * Math.PI * 140 * (1 - timerFrac)}
                      style={{ transition: 'stroke-dashoffset .2s linear, stroke .3s' }}
                    />
                  </svg>
                  <span className="text-[18px] font-bold uppercase tracking-[1px] mb-1" style={{ color: MUTED }}>
                    Vào trận sau
                  </span>
                  <motion.span
                    key={sec}
                    initial={{ scale: sec <= 3 ? 1.45 : 1.1, opacity: 0.5 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 18 }}
                    className={`num font-black leading-none ${sec >= 60 ? 'text-[88px]' : 'text-[128px]'}`}
                    style={{ color: sec <= 3 ? '#e5484d' : NAVY }}
                  >
                    {sec >= 60
                      ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
                      : sec}
                  </motion.span>
                </div>
              </div>

              {/* Thông tin nhanh trận mới */}
              <motion.div {...rise(0.14)} className="card rounded-[24px] px-7 py-3.5 flex items-center gap-6 text-[22px] font-bold" style={{ color: NAVY }}>
                <span className="flex items-center gap-2">
                  <Trophy className="w-6 h-6 text-[#d48806]" />
                  {qTotal} câu hỏi mới
                </span>
                <span className="w-1.5 h-1.5 rounded-full bg-[#cbd5e1]" />
                <span className="flex items-center gap-2">
                  <MessageCircle className="w-6 h-6" style={{ color: BLUE }} />
                  {modeTheme.intermissionPrompt}
                </span>
              </motion.div>

              {/* Bảng Vua Thắng Trận */}
              {gameState?.hallOfFame?.length > 0 && (
                <motion.div {...rise(0.18)} className="card rounded-[26px] px-7 py-5 w-full flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2.5 text-[24px] font-extrabold" style={{ color: NAVY }}>
                      <Crown className="w-7 h-7 fill-[#f2a91a] text-[#d48806]" />
                      Vua Thắng Trận
                    </span>
                    <span className="text-[18px] font-bold" style={{ color: MUTED }}>
                      Top vô địch nhiều trận nhất
                    </span>
                  </div>
                  <div className="flex flex-col gap-2">
                    {gameState.hallOfFame.slice(0, 4).map((w, idx) => (
                      <div
                        key={w.userId}
                        className={`flex items-center gap-3 px-4 py-2.5 rounded-[18px] ${idx === 0 ? 'bg-[#fff7e6] ring-2 ring-[#f2a91a]/60' : 'bg-[#f6f8fc]'}`}
                      >
                        <span
                          className="num w-9 h-9 rounded-xl flex items-center justify-center text-[20px] font-black shrink-0"
                          style={{
                            background: idx === 0 ? '#f2a91a' : idx === 1 ? '#b8c2d3' : idx === 2 ? '#d9874a' : '#e2e8f0',
                            color: idx <= 2 ? '#ffffff' : NAVY
                          }}
                        >
                          {idx + 1}
                        </span>
                        <Avatar src={w.avatar} name={w.nickname} size={46} />
                        <span className="flex-1 min-w-0 text-[24px] font-extrabold truncate" style={{ color: NAVY }}>
                          {w.nickname}
                        </span>
                        <span className="pill pill-amber h-9 px-3.5 text-[20px] font-extrabold num shrink-0 flex items-center gap-1.5">
                          <Trophy className="w-4 h-4 text-[#d48806]" />
                          {w.wins} trận thắng
                        </span>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}

              {/* Bảng chú giải chi tiết quà tặng */}
              <GiftGuideCard
                gameMode={gameMode}
                likeTarget={likeTarget}
                medium={gameState?.giftMediumDiamonds ?? 10}
                shield={gameState?.giftShieldDiamonds ?? 50}
                large={gameState?.giftLargeDiamonds ?? 100}
                delay={0.22}
              />
            </motion.div>
          )}

          {isSpin && gameState?.spin && (
            <motion.div
              key={`spin-${gameState.matchNumber}-${qNum}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="flex flex-col justify-center h-full"
            >
              <SpinWheel
                spin={gameState.spin}
                remainingMs={gameState.remainingMs}
                qNum={qNum}
                qTotal={qTotal}
                onTick={() => audioRef.current?.playSfx('spinTick')}
                onLand={() => {
                  audioRef.current?.playSfx('spinLand');
                  launchConfetti(60);
                }}
              />
            </motion.div>
          )}

          {isAnnounce && (() => {
            const ann = gameState.announce;
            const annTheme = getModeTheme(ann.gameType);
            const annCue = ann.gameType === 'word_scramble'
              ? 'Nhìn các chữ cái xáo trộn và gõ từ khóa hoàn chỉnh!'
              : ann.gameType === 'vi_to_en'
                ? 'Nhìn nghĩa tiếng Việt + số ô chữ và gõ từ tiếng Anh!'
                : ann.gameType === 'hidden_word'
                  ? 'Các ô chữ tự mở dần — đoán càng sớm điểm càng cao!'
                  : 'Comment A, B, C, D hoặc 1, 2, 3, 4 ngay khi câu hỏi hiện ra!';
            const annDurSec = Math.max(1, Math.round((gameState.totalMs || 3000) / 1000));
            return (
              <motion.div
                key={`announce-${gameState.matchNumber}-${ann.questionNumber}-${ann.gameType}`}
                initial={{ opacity: 0, scale: 0.9, y: 24 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 1.04, y: -16 }}
                transition={{ type: 'spring', stiffness: 280, damping: 22 }}
                className="flex flex-col justify-center items-center h-full"
              >
                <div
                  className="card na-sheen rounded-[36px] px-11 py-10 w-full flex flex-col gap-6 border-2"
                  style={{ background: annTheme.heroBg, borderColor: annTheme.accentBorder }}
                >
                  <div className="flex items-center justify-between gap-6">
                    <div className="flex flex-col gap-3 min-w-0">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="pill h-10 px-4 text-[21px] font-black text-white" style={{ background: annTheme.accent }}>
                          Câu {ann.questionNumber}/{qTotal}
                        </span>
                        <span className="pill h-10 px-4 text-[21px] font-bold" style={{ background: annTheme.accentSoft, color: annTheme.accentDark }}>
                          Chủ đề: {ann.category}
                        </span>
                      </div>
                      <span className="text-[20px] font-extrabold uppercase tracking-[1.5px]" style={{ color: annTheme.accentDark }}>
                        Thể loại tiếp theo
                      </span>
                      <h1 className="m-0 text-[58px] font-black leading-[1.08] tracking-[-1px]" style={{ color: NAVY }}>
                        {annTheme.label}
                      </h1>
                    </div>
                    <ModeLogo gameMode={ann.gameType} />
                  </div>

                  <div className="pt-4 border-t border-[#e2e8f0]/80 flex items-center gap-3 text-[25px] font-extrabold" style={{ color: NAVY }}>
                    <MessageCircle className="w-7 h-7 shrink-0" style={{ color: annTheme.accent }} />
                    <span>{annCue}</span>
                  </div>

                  <div className="h-3 rounded-full bg-[#e8edf5] overflow-hidden">
                    <motion.div
                      initial={{ width: '100%' }}
                      animate={{ width: '0%' }}
                      transition={{ duration: annDurSec, ease: 'linear' }}
                      className="h-full rounded-full"
                      style={{ background: annTheme.accent }}
                    />
                  </div>
                </div>
              </motion.div>
            );
          })()}

          {isQuestion && activeViewMode === 'quiz' && (
            <QuizQuestionView
              key={`view-q-quiz-${question?.id}`}
              question={question}
              eliminatedIndices={gameState?.eliminatedIndices || []}
              sec={sec}
              timerFrac={timerFrac}
              isUrgent={isUrgent}
              isTimeUp={isTimeUp}
              feed={feed}
              answerCount={answerCount}
            />
          )}

          {isReveal && activeViewMode === 'quiz' && (
            <QuizRevealView key={`view-r-quiz-${question?.id}`} question={question} stats={stats} />
          )}

          {(isQuestion || isReveal) && activeViewMode === 'word_scramble' && (
            <ScrambleStageView
              key={`stage-ws-${question?.id}`}
              isReveal={isReveal}
              question={question}
              modeState={gameState?.modeState}
              stats={stats}
              sec={sec}
              timerFrac={timerFrac}
              isUrgent={isUrgent}
              isTimeUp={isTimeUp}
              feed={feed}
              answerCount={answerCount}
            />
          )}

          {(isQuestion || isReveal) && activeViewMode === 'vi_to_en' && (
            <TranslateStageView
              key={`stage-ve-${question?.id}`}
              isReveal={isReveal}
              question={question}
              modeState={gameState?.modeState}
              stats={stats}
              sec={sec}
              timerFrac={timerFrac}
              isUrgent={isUrgent}
              isTimeUp={isTimeUp}
              feed={feed}
              answerCount={answerCount}
            />
          )}

          {(isQuestion || isReveal) && activeViewMode === 'hidden_word' && (
            <HiddenWordStageView
              key={`stage-hw-${question?.id}`}
              isReveal={isReveal}
              question={question}
              modeState={gameState?.modeState}
              stats={stats}
              hiddenRevealIntervalSec={gameState?.hiddenRevealIntervalSec ?? 10}
              sec={sec}
              timerFrac={timerFrac}
              isUrgent={isUrgent}
              isTimeUp={isTimeUp}
              feed={feed}
              answerCount={answerCount}
            />
          )}

          {phase === 'LEADERBOARD' && (
            <motion.div
              key="leaderboard"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col justify-center gap-6 h-full"
            >
              <motion.div {...rise(0.05)} className="card rounded-[32px] px-7 py-5 flex flex-col gap-0.5">
                <div className="flex items-center gap-4 pb-2.5">
                  <span className="w-[58px] h-[58px] rounded-2xl bg-[#fff2d6] flex items-center justify-center shrink-0">
                    <Trophy className="w-7 h-7 text-[#d48806]" />
                  </span>
                  <span className="flex flex-col flex-1 min-w-0">
                    <span className="text-[34px] font-extrabold leading-tight">Bảng xếp hạng</span>
                    <span className="text-[21px] font-semibold" style={{ color: MUTED }}>Sau câu {qNum}/{qTotal} · Trận {gameState.matchNumber}</span>
                  </span>
                  <span className="pill pill-blue h-10 px-4 text-[21px]">Top {(gameState.leaderboard || []).length || 10}</span>
                </div>

                {(gameState.leaderboard || []).length === 0 ? (
                  <div className="rounded-[22px] bg-[#f5f8ff] p-9 text-center text-[30px] font-bold">
                    {modeTheme.emptyLeaderboardPrompt}
                  </div>
                ) : (
                  gameState.leaderboard.map((p, idx) => {
                    const rank = p.rank || idx + 1;
                    const hasBots = gameState.leaderboard.some((x) => x.isBot);
                    const rs = RANK_STYLE[rank - 1];
                    const first = rank === 1;
                    const gap = idx > 0 && rank - (gameState.leaderboard[idx - 1].rank || idx) > 1;
                    return (
                      <motion.div
                        key={p.userId}
                        initial={{ opacity: 0, x: 60 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.5, ease: EASE, delay: 0.15 + idx * 0.05 }}
                        className={`flex items-center gap-3 px-3.5 ${first ? 'py-2 bg-[#f5f8ff]' : 'py-1.5'} rounded-[16px] ${first ? '' : gap ? 'border-t-2 border-dashed border-[#dfe5ef]' : 'border-t border-[#eef1f6]'} ${hasBots && !p.isBot && !first ? 'bg-[#fffaf0]' : ''}`}
                      >
                        <span
                          className="num w-[42px] h-[42px] rounded-full flex items-center justify-center text-[21px] font-extrabold shrink-0"
                          style={{ background: rs?.bg || 'transparent', color: rs?.fg || MUTED }}
                        >
                          {first ? <Crown className="w-6 h-6 fill-[#f2a91a] text-[#d48806]" /> : rank}
                        </span>
                        <Avatar src={p.avatar} name={p.nickname} size={first ? 56 : 46} />
                        <span className="flex items-center flex-1 min-w-0 gap-2">
                          <span className={`font-extrabold truncate ${first ? 'text-[28px]' : 'text-[24px]'}`}>{p.nickname}</span>
                          {p.lastDelta > 0 && <span className="pill pill-green h-7 px-2.5 text-[17px] num shrink-0">+{p.lastDelta.toLocaleString('vi-VN')}</span>}
                          {p.streak >= 2 && (
                            <span className="pill pill-amber h-7 px-2.5 text-[17px] shrink-0"><Flame className="w-4 h-4 fill-[#f2a91a]" />{p.streak}</span>
                          )}
                          {p.streakShields > 0 && (
                            <span className="pill pill-blue h-7 px-2 text-[17px] shrink-0"><Shield className="w-4 h-4" /></span>
                          )}
                        </span>
                        <span className={`num font-extrabold shrink-0 ${first ? 'text-[34px]' : 'text-[28px]'}`} style={{ color: first ? BLUE : NAVY }}>
                          <CountUp value={p.score} from={Math.max(0, p.score - (p.lastDelta || 0))} delay={0.5} duration={1.2} />
                        </span>
                      </motion.div>
                    );
                  })
                )}
              </motion.div>

              {/* Bảng chú giải chi tiết ngay dưới BXH */}
              <GiftGuideCard
                gameMode={gameMode}
                likeTarget={likeTarget}
                medium={gameState?.giftMediumDiamonds ?? 10}
                shield={gameState?.giftShieldDiamonds ?? 50}
                large={gameState?.giftLargeDiamonds ?? 100}
                delay={0.28}
              />
            </motion.div>
          )}

          {phase === 'PODIUM' && (
            <motion.div
              key="podium"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col justify-start pt-2 h-full"
            >
              <motion.div {...rise(0.05)} className="card self-center rounded-[26px] px-8 py-5 flex items-center gap-4">
                <span className="w-[60px] h-[60px] rounded-2xl bg-[#fff2d6] flex items-center justify-center">
                  <Crown className="w-8 h-8 fill-[#f2a91a] text-[#d48806]" />
                </span>
                <span className="flex flex-col">
                  <span className="text-[36px] font-extrabold leading-tight">Vinh danh Top 3</span>
                  <span className="text-[22px] font-semibold" style={{ color: MUTED }}>Kết thúc trận {gameState.matchNumber} · {qTotal} câu</span>
                </span>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Thẻ Top 3 neo theo đỉnh bục 3D */}
      <AnimatePresence>
        {phase === 'PODIUM' && (
          <motion.div
            key="podium-cards"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 pointer-events-none z-20"
            style={{ color: NAVY }}
          >
            {[
              { idx: 0, rank: 2, p: gameState.podium?.[1], landDelay: 0.9 },
              { idx: 1, rank: 1, p: gameState.podium?.[0], landDelay: 1.25 },
              { idx: 2, rank: 3, p: gameState.podium?.[2], landDelay: 0.65 }
            ].map((slot) => {
              const fallback = podiumAnchorsRef.current[slot.idx];
              return (
                <div
                  key={slot.rank}
                  ref={(el) => { podiumCardRefs.current[slot.idx] = el; }}
                  className="absolute -translate-x-1/2 -translate-y-full w-[280px] pb-2"
                  style={{ left: `${fallback.x}px`, top: `${fallback.y}px` }}
                >
                  <motion.div
                    initial={{ opacity: 0, y: 18, scale: 0.9 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 200, damping: 18, delay: slot.landDelay }}
                    className="flex flex-col items-center gap-1.5 text-center"
                  >
                    <span
                      className={`font-black truncate max-w-full px-2 drop-shadow-[0_2px_8px_rgba(255,255,255,0.95)] ${slot.rank === 1 ? 'text-[32px]' : 'text-[26px]'}`}
                      style={{ color: NAVY, textShadow: '0 2px 10px rgba(255,255,255,0.95), 0 0 4px rgba(255,255,255,0.9)' }}
                    >
                      {slot.p?.nickname || '—'}
                    </span>
                    {slot.p && (
                      <span className="pill pill-blue h-9 px-3.5 text-[21px] num shadow-[0_6px_18px_rgba(31,58,138,0.22)]">
                        <CountUp value={slot.p.score} delay={slot.landDelay + 0.25} duration={1.4} />
                      </span>
                    )}
                    {slot.p?.wins > 0 && (
                      <span className="pill pill-amber h-8 px-3 text-[17px] font-extrabold num flex items-center gap-1.5 shadow-[0_4px_12px_rgba(242,169,26,0.25)]">
                        <Trophy className="w-4 h-4 text-[#d48806]" />
                        {slot.p.wins} trận thắng
                      </span>
                    )}
                  </motion.div>
                </div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Gift Alert Banner */}
      <AnimatePresence>
        {giftBanner && (
          <motion.div
            key={giftBanner.key}
            initial={{ opacity: 0, y: -40, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -30, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 320, damping: 22 }}
            className={`card absolute top-[216px] left-11 right-11 z-40 flex items-center gap-5 px-6 py-5 rounded-[28px] ${giftBanner.tier === 'large' ? 'ring-4 ring-[#f2a91a]' : ''}`}
            style={{ color: NAVY }}
          >
            <span className="w-[72px] h-[72px] rounded-[20px] bg-[#fff2d6] flex items-center justify-center shrink-0">
              <Gift className="w-10 h-10 text-[#d48806]" />
            </span>
            <Avatar src={giftBanner.avatar} name={giftBanner.nickname} size={72} />
            <div className="flex-1 min-w-0 flex flex-col gap-1.5">
              <span className="text-[30px] font-extrabold truncate">
                {gameState?.tiktokSafeMode
                  ? `Cảm ơn ${giftBanner.nickname}!`
                  : `${giftBanner.nickname} tặng ${giftBanner.giftName}!`}
              </span>
              <span className="pill pill-amber self-start h-10 px-3.5 text-[22px] max-w-full truncate">
                {giftBanner.effectText || 'Cảm ơn bạn đã ủng hộ phòng chơi ❤️'}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom Safe Zone (480px cho pha câu hỏi; 340px cho các màn hiển thị khác để căn giữa cân đối hơn) */}
      <footer className={`${isQuestion ? 'h-[480px] pb-10' : 'h-[340px] pb-6'} pl-11 pt-2.5 pr-[135px] flex flex-col justify-between relative z-10 pointer-events-none`} style={{ color: NAVY }}>
        <div className="flex flex-wrap gap-2.5 content-start max-h-[196px] overflow-hidden" />

        {isReveal && (
        <div className="card rounded-[22px] px-5 py-3.5 flex flex-col gap-3 text-[22px] font-medium self-start" style={{ color: MUTED }}>
          <span className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#e8efff] flex items-center justify-center shrink-0"><MessageCircle className="w-6 h-6" style={{ color: BLUE }} /></span>
            Câu tiếp theo sau <strong className="num" style={{ color: NAVY }}>{sec}</strong> giây — chuẩn bị nhé!
          </span>
        </div>
        )}
      </footer>

      {/* Nút chạm mở âm thanh trên iOS Safari/PWA — tự ẩn ngay sau khi đã bật */}
      {needsAudioTap && isSpeaker && (
        <button
          type="button"
          onClick={() => {
            void audioRef.current?.unlock(true).then(() => {
              if (audioRef.current?.isUnlocked()) setNeedsAudioTap(false);
            });
          }}
          className="absolute top-[218px] left-1/2 -translate-x-1/2 z-50 flex items-center gap-3.5 px-8 py-4 rounded-full bg-[#1f3a8a] text-white text-[26px] font-extrabold shadow-[0_14px_36px_rgba(31,58,138,0.45)] border-2 border-white/80 cursor-pointer active:scale-95 transition-transform"
        >
          <Volume2 className="w-8 h-8 shrink-0" />
          Chạm màn hình để bật âm thanh
        </button>
      )}

      {/* Paused Overlay */}
      {gameState?.paused && (
        <div className="absolute inset-0 bg-[#eef2f9]/70 backdrop-blur-sm z-40 flex items-center justify-center">
          <div className="card flex items-center gap-4 px-12 py-7 rounded-[28px] text-[48px] font-extrabold" style={{ color: NAVY }}>
            <span className="w-[72px] h-[72px] rounded-2xl bg-[#fff2d6] flex items-center justify-center">
              <Pause className="w-10 h-10 text-[#d48806]" />
            </span>
            Đang tạm dừng
          </div>
        </div>
      )}
      {new URLSearchParams(window.location.search).has('debug') && <AudioDebug audio={audioRef.current} />}
    </StageFrame>
  );
}
