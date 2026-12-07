import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRightLeft, Clock, Flame, Gift, Heart, Languages,
  Lock, MessageCircle, Shuffle, Sparkles, Timer, Users
} from 'lucide-react';
import {
  BLUE, EASE, MUTED, NAVY, buildGiftTiers, getModeTheme, rise
} from './modeTheme.js';
import { QUIZ_LETTERS, QUIZ_OPTIONS } from './QuizView.jsx';
import { Avatar, CountUp } from './SharedStageParts.jsx';
import { LobbyCommentVisual, ModeLogo } from './ModeLogo.jsx';

function useLobbyCountdown(counting, remainingMs, onCountTick) {
  const endsAtRef = useRef(0);
  const totalCountMsRef = useRef(5000);
  const [, force] = useState(0);

  useEffect(() => {
    if (!counting) {
      endsAtRef.current = 0;
      return undefined;
    }
    const dur = remainingMs || 5000;
    totalCountMsRef.current = dur;
    endsAtRef.current = Date.now() + dur;
    let lastSec = -1;
    const id = setInterval(() => {
      const s = Math.max(0, Math.ceil((endsAtRef.current - Date.now()) / 1000));
      if (s !== lastSec) {
        lastSec = s;
        if (s > 0) onCountTick?.();
      }
      force((n) => n + 1);
    }, 100);
    return () => clearInterval(id);
  }, [counting]); // eslint-disable-line react-hooks/exhaustive-deps

  const countRemMs = counting ? Math.max(0, endsAtRef.current - Date.now()) : 0;
  const countSec = counting ? Math.max(0, Math.ceil(countRemMs / 1000)) : 0;
  const countFrac = counting && totalCountMsRef.current > 0
    ? Math.max(0, Math.min(1, countRemMs / totalCountMsRef.current))
    : 1;

  return { countSec, countFrac };
}

function LobbyCountdownRing({ countSec, countFrac, theme }) {
  const COUNT_R = 148;
  const COUNT_C = 2 * Math.PI * COUNT_R;

  return (
    <motion.div
      key="count"
      initial={{ opacity: 0, scale: 0.7 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.15 }}
      transition={{ type: 'spring', stiffness: 260, damping: 18 }}
      className="flex-1 flex flex-col items-center justify-center gap-6 py-8"
    >
      <div className="relative flex items-center justify-center">
        <motion.span
          key={`ring-${countSec}`}
          initial={{ scale: 0.9, opacity: 0.75 }}
          animate={{ scale: 1.32, opacity: 0 }}
          transition={{ duration: 0.85, ease: 'easeOut' }}
          className="absolute w-[340px] h-[340px] rounded-full border-[6px] border-[#e5484d] pointer-events-none"
        />
        <div className="rounded-full w-[340px] h-[340px] bg-white/90 backdrop-blur-md shadow-[0_20px_50px_rgba(15,27,61,0.14)] flex flex-col items-center justify-center relative">
          <svg className="absolute inset-0 -rotate-90" width="340" height="340" viewBox="0 0 340 340">
            <circle cx="170" cy="170" r={COUNT_R} fill="none" stroke="#fde8ea" strokeWidth="14" />
            <circle
              cx="170"
              cy="170"
              r={COUNT_R}
              fill="none"
              stroke="#e5484d"
              strokeWidth="14"
              strokeLinecap="round"
              strokeDasharray={COUNT_C}
              strokeDashoffset={COUNT_C * (1 - countFrac)}
            />
          </svg>
          <span className="text-[24px] font-bold uppercase tracking-[2px]" style={{ color: MUTED }}>
            Bắt đầu sau
          </span>
          <motion.span
            key={countSec}
            initial={{ scale: 1.55, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 340, damping: 16 }}
            className="num text-[158px] font-black leading-none"
            style={{ color: '#e5484d' }}
          >
            {countSec}
          </motion.span>
        </div>
      </div>
      <div className="pill pill-red h-12 px-6 text-[25px] font-extrabold shadow-sm">
        {theme.readyBanner}
      </div>
    </motion.div>
  );
}

/** Danh sách khán giả dạng cụm avatar nổi tự do trên nền (không đóng khung card) */
function OpenAudienceRow({ lobby, theme, emptyText }) {
  const recent = lobby?.recent || [];
  const visibleRecent = recent.slice(0, 12);
  const extra = Math.max(0, (lobby?.joined ?? 0) - visibleRecent.length);

  return (
    <div className="flex flex-col gap-3 px-2">
      <div className="flex items-center justify-between">
        <span className="text-[23px] font-extrabold flex items-center gap-2.5 drop-shadow-[0_1px_0_rgba(255,255,255,0.9)]" style={{ color: NAVY }}>
          <Flame className="w-6 h-6 text-[#f2a91a] fill-[#f2a91a]" />
          Khán giả đang chờ
        </span>
        <span
          className="pill h-9 px-3.5 text-[19px] font-bold shadow-xs"
          style={{ background: 'rgba(255,255,255,0.88)', color: theme.accentDark }}
        >
          {lobby?.joined ?? 0} trong phòng
        </span>
      </div>

      {visibleRecent.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2.5">
          <AnimatePresence initial={false} mode="popLayout">
            {visibleRecent.map((p) => (
              <motion.div
                key={p.userId || p.nickname}
                layout="position"
                initial={{ scale: 0.75, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.75, opacity: 0 }}
                transition={{
                  layout: { duration: 0.25, ease: EASE },
                  opacity: { duration: 0.2 },
                  scale: { type: 'spring', stiffness: 420, damping: 26 }
                }}
                className="flex items-center gap-2.5 bg-white/90 backdrop-blur-sm rounded-full pl-1.5 pr-4 py-1.5 shadow-[0_6px_16px_rgba(15,27,61,0.08)] min-w-0 max-w-[260px]"
              >
                <Avatar src={p.avatar} name={p.nickname} size={42} />
                <span className="text-[20px] font-bold truncate min-w-0" style={{ color: NAVY }}>
                  {p.nickname}
                </span>
              </motion.div>
            ))}
          </AnimatePresence>
          {extra > 0 && (
            <div
              className="flex items-center justify-center px-4 py-2 rounded-full text-[20px] font-extrabold shadow-xs"
              style={{ background: theme.accentSoft, color: theme.accentDark }}
            >
              +{extra} người nữa
            </div>
          )}
        </div>
      ) : (
        <div className="py-3 text-[23px] font-semibold drop-shadow-[0_1px_0_rgba(255,255,255,0.95)]" style={{ color: MUTED }}>
          {emptyText}
        </div>
      )}
    </div>
  );
}

/** Một thanh dải chú giải Tim & Quà duy nhất (thay vì 4 thẻ card tách rời) */
function UnifiedHelperFooter({ gameMode, likeTarget, medium, shield = 50, large, theme }) {
  const giftTiers = buildGiftTiers(gameMode, medium, shield, large);
  return (
    <motion.div
      {...rise(0.2)}
      className="rounded-[24px] bg-white/82 backdrop-blur-md px-5 py-3.5 shadow-[0_10px_28px_rgba(15,27,61,0.08)] grid grid-cols-5 divide-x divide-[#e2e8f0]"
    >
      <div className="pr-2.5 flex flex-col gap-0.5">
        <span className="text-[15px] font-extrabold text-[#e5484d] flex items-center gap-1">
          <Heart className="w-4 h-4 fill-[#e5484d]" /> {gameMode === 'quiz' ? `${likeTarget} tim` : `Mỗi +${likeTarget} tim`}
        </span>
        <span className="text-[17px] font-black leading-tight" style={{ color: NAVY }}>{theme.likeTitle}</span>
        <span className="text-[13px] font-semibold" style={{ color: MUTED }}>
          {gameMode === 'quiz' ? '1 lần/câu' : 'Cộng dồn'}
        </span>
      </div>

      {giftTiers.map((t) => (
        <div key={t.key} className="px-2.5 flex flex-col gap-0.5">
          <span className="text-[15px] font-extrabold flex items-center justify-between gap-1" style={{ color: t.hot ? '#b45309' : theme.accentDark }}>
            <span className="truncate">{t.gift?.emoji || '🎁'} {t.label}</span>
            <span className="text-[13px] font-bold shrink-0" style={{ color: MUTED }}>{t.coins}</span>
          </span>
          <span className="text-[17px] font-black leading-tight" style={{ color: t.hot ? '#b45309' : theme.accent }}>
            {t.mult}
          </span>
          <span className="text-[13px] font-semibold truncate" style={{ color: MUTED }}>
            {t.key === 'shield' ? 'Sai không mất chuỗi' : 'Cá nhân câu này'}
          </span>
        </div>
      ))}
    </motion.div>
  );
}

function ReadinessGauge({ players, target, theme, gameMode, compact = false }) {
  const pct = target > 0 ? Math.min(100, (players / target) * 100) : 0;
  const R = compact ? 86 : 106;
  const BOX = compact ? 204 : 248;
  const C = 2 * Math.PI * R;

  return (
    <div
      className="relative shrink-0 flex items-center justify-center rounded-full bg-white/88 backdrop-blur-md shadow-[0_14px_34px_rgba(15,27,61,0.1)]"
      style={{ width: BOX, height: BOX }}
    >
      <svg className="absolute inset-0 -rotate-90" width={BOX} height={BOX} viewBox={`0 0 ${BOX} ${BOX}`}>
        <defs>
          <linearGradient id={`lobbyGaugeGrad-${gameMode}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={theme.accent} />
            <stop offset="100%" stopColor={theme.accentSecondary} />
          </linearGradient>
        </defs>
        <circle cx={BOX / 2} cy={BOX / 2} r={R} fill="none" stroke="#e8edf5" strokeWidth={compact ? 15 : 18} />
        <motion.circle
          cx={BOX / 2}
          cy={BOX / 2}
          r={R}
          fill="none"
          stroke={`url(#lobbyGaugeGrad-${gameMode})`}
          strokeWidth={compact ? 15 : 18}
          strokeLinecap="round"
          strokeDasharray={C}
          animate={{ strokeDashoffset: C * (1 - (target > 0 ? pct / 100 : 0.25)) }}
          transition={{ duration: 0.65, ease: EASE }}
        />
      </svg>
      <div className="flex flex-col items-center justify-center text-center">
        <span className={`num font-black leading-none ${compact ? 'text-[68px]' : 'text-[84px]'}`} style={{ color: NAVY }}>
          <CountUp value={players} duration={0.7} />
        </span>
        {target > 0 ? (
          <span className="num text-[19px] font-bold mt-1" style={{ color: MUTED }}>
            Mục tiêu {target}
          </span>
        ) : (
          <span className="text-[20px] font-bold mt-1" style={{ color: MUTED }}>
            đang chờ
          </span>
        )}
      </div>
    </div>
  );
}

/** 1. Sảnh chờ Trắc nghiệm A/B/C/D (phong cách Kahoot nguyên bản) */
function QuizLobby({ lobby, matchNumber, likeTarget, remainingMs, medium, shield = 50, large, onCountTick }) {
  const theme = getModeTheme('quiz');
  const players = lobby?.players ?? 0;
  const target = lobby?.target ?? 0;
  const counting = Boolean(lobby?.counting);
  const pct = target > 0 ? Math.min(100, (players / target) * 100) : 0;
  const { countSec, countFrac } = useLobbyCountdown(counting, remainingMs, onCountTick);
  const giftTiers = buildGiftTiers('quiz', medium, shield, large);

  return (
    <div className="flex flex-col gap-5">
      <motion.div
        {...rise(0.04)}
        className="card na-sheen rounded-[32px] px-9 py-7 flex items-center justify-between gap-6 relative overflow-hidden border-2"
        style={{ background: theme.heroBg, borderColor: theme.accentBorder }}
      >
        <div className="flex flex-col gap-2.5 min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="pill pill-blue h-10 px-4 text-[21px] font-bold">
              <span className="ui-blink w-2.5 h-2.5 rounded-full bg-[#2f6fed]" />
              Sảnh chờ · Trận #{matchNumber}
            </span>
            <span className="pill h-10 px-4 text-[21px] font-extrabold text-white" style={{ background: theme.accent }}>
              {theme.label}
            </span>
            {counting && <span className="pill pill-red h-10 px-4 text-[21px] font-extrabold">🔥 Sắp nổ trận!</span>}
          </div>
          <h1 className="m-0 text-[50px] font-extrabold leading-[1.12] tracking-[-0.8px]" style={{ color: NAVY }}>
            {theme.lobbyTitle}
          </h1>
          <span className="text-[24px] font-medium" style={{ color: MUTED }}>{theme.lobbySubtitle}</span>
        </div>
        <ModeLogo gameMode="quiz" />
      </motion.div>

      <div className="flex flex-col gap-5 justify-center">
        <AnimatePresence mode="wait">
          {counting ? (
            <LobbyCountdownRing countSec={countSec} countFrac={countFrac} theme={theme} />
          ) : (
            <motion.div
              key="wait"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.45, ease: EASE }}
              className="flex flex-col gap-5"
            >
              <div className="card rounded-[32px] px-9 py-8 flex items-center gap-9">
                <ReadinessGauge players={players} target={target} theme={theme} gameMode="quiz" />
                <div className="flex-1 min-w-0 flex flex-col gap-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="w-11 h-11 rounded-2xl bg-[#e8efff] flex items-center justify-center shrink-0">
                      <Users className="w-6 h-6" style={{ color: BLUE }} />
                    </span>
                    <span className="text-[28px] font-extrabold" style={{ color: NAVY }}>Người chơi sẵn sàng</span>
                  </div>
                  {target > 0 ? (
                    <>
                      <p className="m-0 text-[26px] font-semibold leading-snug" style={{ color: NAVY }}>
                        Cần thêm <strong className="num text-[32px] font-black text-[#2f6fed]">{Math.max(0, target - players)}</strong> người nữa để tự động nổ trận!
                      </p>
                      <div className="h-4 rounded-full bg-[#e8edf5] overflow-hidden">
                        <motion.div
                          className="h-full rounded-full"
                          style={{ background: 'linear-gradient(90deg, #2f6fed, #6366f1)' }}
                          animate={{ width: `${pct}%` }}
                          transition={{ duration: 0.55, ease: EASE }}
                        />
                      </div>
                    </>
                  ) : (
                    <span className="pill pill-amber self-start h-11 px-4 text-[22px] font-bold">Chờ chủ phòng bấm Bắt đầu…</span>
                  )}
                  <div className="text-[22px] font-semibold flex items-center gap-2" style={{ color: MUTED }}>
                    <MessageCircle className="w-5 h-5 shrink-0 text-[#2f6fed]" />
                    {theme.lobbyJoinHint}
                  </div>
                </div>
              </div>

              <OpenAudienceRow
                lobby={lobby}
                theme={theme}
                emptyText={<span>👋 Comment <strong style={{ color: NAVY }}>"Chơi"</strong> hoặc thả tim để hiện avatar của bạn tại đây!</span>}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <motion.div {...rise(0.2)} className="grid grid-cols-3 gap-4">
        <div className="card rounded-[24px] px-5 py-4 flex flex-col justify-between gap-2">
          <div className="flex items-center gap-2 text-[20px] font-extrabold" style={{ color: BLUE }}>
            <MessageCircle className="w-5 h-5" /> Bình luận
          </div>
          <LobbyCommentVisual gameMode="quiz" />
          <span className="text-[19px] font-semibold" style={{ color: MUTED }}>{theme.commentRuleLabel}</span>
        </div>
        <div className="card rounded-[24px] px-5 py-4 flex flex-col justify-between gap-2">
          <div className="flex items-center gap-2 text-[20px] font-extrabold text-[#e5484d]">
            <Heart className="w-5 h-5 fill-[#e5484d]" /> Thả tim
          </div>
          <div className="text-[24px] font-black leading-tight" style={{ color: NAVY }}>{theme.likeTitle}</div>
          <span className="text-[19px] font-semibold" style={{ color: MUTED }}>{theme.likeDetail(likeTarget)}</span>
        </div>
        <div className="card rounded-[24px] px-5 py-4 flex flex-col justify-between gap-1.5">
          <div className="flex items-center gap-2 text-[20px] font-extrabold text-[#d48806]">
            <Gift className="w-5 h-5" /> Quà mở khóa
          </div>
          <div className="flex flex-col gap-1">
            {giftTiers.map((t) => (
              <span key={t.key} className="text-[16px] font-extrabold flex items-center justify-between gap-1 leading-tight" style={{ color: t.hot ? '#995c00' : NAVY }}>
                <span className="flex items-center gap-1 whitespace-nowrap">
                  <span>{t.gift?.emoji || '🎁'}</span>
                  <span className="text-[14px] font-semibold" style={{ color: MUTED }}>{t.coins}</span>
                </span>
                <span className="whitespace-nowrap" style={{ color: t.hot ? '#b45309' : BLUE }}>
                  {t.shortExtra ? `${t.mult.replace(' điểm', '')} & ${t.shortExtra.replace(' giây', 's')}` : t.mult}
                </span>
              </span>
            ))}
          </div>
          <span className="text-[14px] font-semibold leading-tight" style={{ color: MUTED }}>🛡️ Khiên: sai 1 câu không mất chuỗi</span>
        </div>
      </motion.div>
    </div>
  );
}

/** 2. Sảnh chờ mở cho Sắp xếp từ (bố cục thoáng trên nền 3D, chỉ 1 bề mặt chính) */
function ScrambleLobby({ lobby, matchNumber, likeTarget, remainingMs, medium, shield = 50, large, onCountTick }) {
  const theme = getModeTheme('word_scramble');
  const players = lobby?.players ?? 0;
  const target = lobby?.target ?? 0;
  const counting = Boolean(lobby?.counting);
  const { countSec, countFrac } = useLobbyCountdown(counting, remainingMs, onCountTick);
  const [solvedPreview, setSolvedPreview] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setSolvedPreview((v) => !v), 2400);
    return () => clearInterval(id);
  }, []);

  const demoTiles = solvedPreview ? ['Á', 'O', ' ', 'D', 'À', 'I'] : ['À', 'I', 'D', 'Á', 'O'];

  return (
    <div className="flex flex-col justify-between gap-5 h-full">
      {/* Hero đặt trong 1 card gọn để chữ nổi bật trên nền 3D thư viện (không lồng hộp con) */}
      <motion.div
        {...rise(0.04)}
        className="card na-sheen rounded-[32px] px-9 py-6 flex items-center justify-between gap-6 border-2"
        style={{ background: theme.heroBg, borderColor: theme.accentBorder }}
      >
        <div className="flex flex-col gap-2 min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="pill h-10 px-4 text-[20px] font-bold" style={{ background: theme.accentSoft, color: theme.accentDark }}>
              <span className="ui-blink w-2.5 h-2.5 rounded-full" style={{ background: theme.accent }} />
              Sảnh chờ · Trận #{matchNumber}
            </span>
            <span className="pill h-10 px-4 text-[20px] font-extrabold text-white" style={{ background: theme.accent }}>
              <Shuffle className="w-4 h-4" /> Vua Ghép Chữ
            </span>
            {counting && <span className="pill pill-red h-10 px-4 text-[20px] font-extrabold">🔥 Sắp nổ trận!</span>}
          </div>
          <h1 className="m-0 text-[50px] font-black leading-[1.1] tracking-[-0.8px]" style={{ color: NAVY }}>
            {theme.lobbyTitle}
          </h1>
          <span className="text-[23px] font-semibold" style={{ color: MUTED }}>
            {theme.lobbySubtitle}
          </span>
        </div>
        <ModeLogo gameMode="word_scramble" />
      </motion.div>

      {/* Các quân chữ 3D demo thả nổi tự do ngoài card để khoe nền 3D */}
      <motion.div {...rise(0.08)} className="flex items-center justify-center gap-4 py-1">
        <span className="text-[19px] font-extrabold uppercase tracking-wider px-4 py-2 rounded-full bg-white/90 shadow-xs" style={{ color: theme.accentDark }}>
          {solvedPreview ? '✨ Gõ đáp án:' : '🔀 Đảo chữ:'}
        </span>
        <div className="flex items-center gap-2.5">
          {demoTiles.map((ch, idx) => ch === ' ' ? (
            <span key={idx} className="w-4" />
          ) : (
            <motion.span
              key={`${solvedPreview}-${idx}`}
              initial={{ scale: 0.78, y: -10 }}
              animate={{ scale: 1, y: 0 }}
              transition={{ delay: idx * 0.04, type: 'spring', stiffness: 360, damping: 20 }}
              className="w-13 h-14 rounded-2xl flex items-center justify-center text-[28px] font-black text-white"
              style={{
                background: solvedPreview ? '#18a058' : '#7c3aed',
                boxShadow: solvedPreview ? '0 5px 0 #15803d' : '0 5px 0 #5b21b6'
              }}
            >
              {ch}
            </motion.span>
          ))}
        </div>
      </motion.div>

      <AnimatePresence mode="wait">
        {counting ? (
          <LobbyCountdownRing countSec={countSec} countFrac={countFrac} theme={theme} />
        ) : (
          <motion.div
            key="wait-ws"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94 }}
            className="flex flex-col gap-6"
          >
            {/* 1 Khối trung tâm duy nhất (Sĩ số + Luật chơi gọn trong cùng một mặt phẳng thoáng) */}
            <div className="card rounded-[34px] px-9 py-7 flex items-center gap-9 border-2" style={{ borderColor: theme.accentBorder }}>
              <ReadinessGauge players={players} target={target} theme={theme} gameMode="word_scramble" compact />
              <div className="flex-1 min-w-0 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[26px] font-black flex items-center gap-2" style={{ color: NAVY }}>
                    <Sparkles className="w-6 h-6" style={{ color: theme.accent }} /> Cách chơi nhanh
                  </span>
                  {target > 0 ? (
                    <span className="text-[21px] font-extrabold" style={{ color: theme.accent }}>
                      Thiếu {Math.max(0, target - players)} người nữa
                    </span>
                  ) : (
                    <span className="pill pill-amber h-9 px-3.5 text-[18px] font-bold">Chờ chủ phòng bấm Bắt đầu…</span>
                  )}
                </div>

                <div className="flex flex-col gap-2 text-[21px] font-bold" style={{ color: NAVY }}>
                  <div className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-lg text-white text-[16px] font-black flex items-center justify-center shrink-0" style={{ background: theme.accent }}>1</span>
                    <span>Nhìn các chữ cái xáo trộn &amp; gợi ý chủ đề</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-lg text-white text-[16px] font-black flex items-center justify-center shrink-0" style={{ background: theme.accent }}>2</span>
                    <span>Comment từ hoàn chỉnh (có dấu hay không dấu đều tính)</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-lg text-white text-[16px] font-black flex items-center justify-center shrink-0" style={{ background: theme.accent }}>3</span>
                    <span>Mỗi người chỉ <strong style={{ color: theme.accentDark }}>1 lượt/câu</strong> — trả lời sai sẽ đứt chuỗi</span>
                  </div>
                </div>

                <div className="pt-1 text-[19px] font-semibold flex items-center gap-2" style={{ color: MUTED }}>
                  <MessageCircle className="w-5 h-5 shrink-0" style={{ color: theme.accent }} />
                  {theme.lobbyJoinHint}
                </div>
              </div>
            </div>

            <OpenAudienceRow
              lobby={lobby}
              theme={theme}
              emptyText={<span>🧩 Comment <strong style={{ color: NAVY }}>"Chơi"</strong> để giữ chỗ trước khi bảng chữ xáo trộn mở ra!</span>}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <UnifiedHelperFooter gameMode="word_scramble" likeTarget={likeTarget} medium={medium} shield={shield} large={large} theme={theme} />
    </div>
  );
}

/** 3. Sảnh chờ mở cho Dịch Việt → Anh */
function TranslateLobby({ lobby, matchNumber, likeTarget, remainingMs, medium, shield = 50, large, onCountTick }) {
  const theme = getModeTheme('vi_to_en');
  const players = lobby?.players ?? 0;
  const target = lobby?.target ?? 0;
  const counting = Boolean(lobby?.counting);
  const { countSec, countFrac } = useLobbyCountdown(counting, remainingMs, onCountTick);
  const [revealedDemo, setRevealedDemo] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setRevealedDemo((v) => !v), 2200);
    return () => clearInterval(id);
  }, []);

  const demoChars = ['H', 'A', 'P', 'P', 'Y'];

  return (
    <div className="flex flex-col justify-between gap-5 h-full">
      {/* Hero card đọc rõ tiêu đề trên nền vịnh cảng 3D */}
      <motion.div
        {...rise(0.04)}
        className="card na-sheen rounded-[32px] px-9 py-6 flex items-center justify-between gap-6 border-2"
        style={{ background: theme.heroBg, borderColor: theme.accentBorder }}
      >
        <div className="flex flex-col gap-2 min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="pill h-10 px-4 text-[20px] font-bold" style={{ background: theme.accentSoft, color: theme.accentDark }}>
              <span className="ui-blink w-2.5 h-2.5 rounded-full" style={{ background: theme.accent }} />
              Sảnh chờ · Trận #{matchNumber}
            </span>
            <span className="pill h-10 px-4 text-[20px] font-extrabold text-white" style={{ background: theme.accent }}>
              <Languages className="w-4 h-4" /> Đấu Trường Việt – Anh
            </span>
            {counting && <span className="pill pill-red h-10 px-4 text-[20px] font-extrabold">🔥 Sắp nổ trận!</span>}
          </div>
          <h1 className="m-0 text-[50px] font-black leading-[1.1] tracking-[-0.8px]" style={{ color: NAVY }}>
            {theme.lobbyTitle}
          </h1>
          <span className="text-[23px] font-semibold" style={{ color: MUTED }}>
            {theme.lobbySubtitle}
          </span>
        </div>
        <ModeLogo gameMode="vi_to_en" />
      </motion.div>

      {/* Thẻ từ tiếng Việt -> dãy ô chữ tiếng Anh bay nổi ngoài card */}
      <motion.div {...rise(0.08)} className="flex items-center justify-center gap-3.5 flex-wrap py-1">
        <span className="px-4 py-2 rounded-2xl bg-[#f97316] text-white font-black text-[24px] shadow-[0_4px_0_#c2410c]">
          “Hạnh phúc”
        </span>
        <span className="w-9 h-9 rounded-full bg-white/90 shadow-xs flex items-center justify-center">
          <ArrowRightLeft className="w-5 h-5 text-[#0d9488]" strokeWidth={3} />
        </span>
        <div className="flex items-center gap-2">
          {demoChars.map((ch, idx) => {
            const isOpen = revealedDemo || idx === 0 || idx === 3;
            return (
              <motion.span
                key={`${idx}-${isOpen}`}
                initial={{ rotateX: -70 }}
                animate={{ rotateX: 0 }}
                transition={{ type: 'spring', stiffness: 300, damping: 18 }}
                className="w-11 h-12 rounded-xl flex items-center justify-center font-black text-[22px] border-2"
                style={isOpen
                  ? { background: '#0d9488', color: '#ffffff', borderColor: '#5eead4', boxShadow: '0 4px 0 #115e59' }
                  : { background: '#ffffff', color: '#0f766e', borderColor: '#99f6e4', boxShadow: '0 4px 0 #5eead4' }}
              >
                {isOpen ? ch : '?'}
              </motion.span>
            );
          })}
        </div>
      </motion.div>

      <AnimatePresence mode="wait">
        {counting ? (
          <LobbyCountdownRing countSec={countSec} countFrac={countFrac} theme={theme} />
        ) : (
          <motion.div
            key="wait-ve"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94 }}
            className="flex flex-col gap-6"
          >
            {/* 1 Khối trung tâm duy nhất */}
            <div className="card rounded-[34px] px-9 py-7 flex items-center gap-9 border-2" style={{ borderColor: theme.accentBorder }}>
              <ReadinessGauge players={players} target={target} theme={theme} gameMode="vi_to_en" compact />
              <div className="flex-1 min-w-0 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[26px] font-black flex items-center gap-2" style={{ color: NAVY }}>
                    <Languages className="w-6 h-6" style={{ color: theme.accent }} /> Luật Dịch Tốc Độ
                  </span>
                  {target > 0 ? (
                    <span className="text-[21px] font-extrabold" style={{ color: theme.accent }}>
                      Thiếu {Math.max(0, target - players)} người nữa
                    </span>
                  ) : (
                    <span className="pill pill-amber h-9 px-3.5 text-[18px] font-bold">Chờ chủ phòng bấm Bắt đầu…</span>
                  )}
                </div>

                <div className="flex flex-col gap-2 text-[21px] font-bold" style={{ color: NAVY }}>
                  <div>🔢 <strong style={{ color: '#0f766e' }}>Hiện sẵn số lượng ký tự:</strong> Đếm số ô chữ tiếng Anh để đoán đúng đáp án cố định.</div>
                  <div>⚡ <strong style={{ color: '#c2410c' }}>1 lượt duy nhất/câu:</strong> Không phân biệt chữ hoa/thường hay dấu câu.</div>
                  <div>💎 Thả tim hoặc tặng quà nhỏ để mở sẵn chữ cái gợi ý trên dãy ô chữ.</div>
                </div>

                <div className="pt-1 text-[19px] font-semibold flex items-center gap-2" style={{ color: MUTED }}>
                  <MessageCircle className="w-5 h-5 shrink-0" style={{ color: theme.accent }} />
                  {theme.lobbyJoinHint}
                </div>
              </div>
            </div>

            <OpenAudienceRow
              lobby={lobby}
              theme={theme}
              emptyText={<span>🌍 Comment <strong style={{ color: NAVY }}>"Hi"</strong> hoặc <strong style={{ color: NAVY }}>"Chơi"</strong> để lên bảng điểm danh song ngữ!</span>}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <UnifiedHelperFooter gameMode="vi_to_en" likeTarget={likeTarget} medium={medium} shield={shield} large={large} theme={theme} />
    </div>
  );
}

/** 4. Sảnh chờ mở cho Lật ô chữ / Đoán từ ẩn */
function HiddenWordLobby({ lobby, matchNumber, likeTarget, remainingMs, medium, shield = 50, large, hiddenRevealIntervalSec = 10, onCountTick }) {
  const theme = getModeTheme('hidden_word');
  const players = lobby?.players ?? 0;
  const target = lobby?.target ?? 0;
  const counting = Boolean(lobby?.counting);
  const { countSec, countFrac } = useLobbyCountdown(counting, remainingMs, onCountTick);
  const [openStep, setOpenStep] = useState(1);

  useEffect(() => {
    const id = setInterval(() => setOpenStep((s) => (s % 4) + 1), 1600);
    return () => clearInterval(id);
  }, []);

  const previewWord = [
    { ch: 'B', order: 2 },
    { ch: 'Í', order: 4 },
    { ch: ' ', space: true },
    { ch: 'M', order: 1 },
    { ch: 'Ậ', order: 3 },
    { ch: 'T', order: 5 }
  ];

  return (
    <div className="flex flex-col justify-between gap-5 h-full">
      {/* Hero card đọc rõ tiêu đề trên nền đền cổ sa mạc 3D */}
      <motion.div
        {...rise(0.04)}
        className="card na-sheen rounded-[32px] px-9 py-6 flex items-center justify-between gap-6 border-2"
        style={{ background: theme.heroBg, borderColor: theme.accentBorder }}
      >
        <div className="flex flex-col gap-2 min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="pill h-10 px-4 text-[20px] font-bold" style={{ background: theme.accentSoft, color: theme.accentDark }}>
              <span className="ui-blink w-2.5 h-2.5 rounded-full" style={{ background: theme.accent }} />
              Sảnh chờ · Trận #{matchNumber}
            </span>
            <span className="pill h-10 px-4 text-[20px] font-extrabold text-white" style={{ background: theme.accent }}>
              <Lock className="w-4 h-4" /> Ô Chữ Bí Mật
            </span>
            {counting && <span className="pill pill-red h-10 px-4 text-[20px] font-extrabold">🔥 Sắp nổ trận!</span>}
          </div>
          <h1 className="m-0 text-[50px] font-black leading-[1.1] tracking-[-0.8px]" style={{ color: NAVY }}>
            {theme.lobbyTitle}
          </h1>
          <span className="text-[23px] font-semibold" style={{ color: MUTED }}>
            {theme.lobbySubtitle}
          </span>
        </div>
        <ModeLogo gameMode="hidden_word" />
      </motion.div>

      {/* Hàng quân bài 3D lật mẫu nổi trực tiếp ngoài card */}
      <motion.div {...rise(0.08)} className="flex items-center justify-center gap-4 py-1">
        <span className="text-[19px] font-extrabold flex items-center gap-2 px-4 py-2 rounded-full bg-white/90 shadow-xs" style={{ color: theme.accentDark }}>
          <Clock className="w-5 h-5" /> Lật mỗi {hiddenRevealIntervalSec}s:
        </span>
        <div className="flex items-center gap-2.5">
          {previewWord.map((item, idx) => item.space ? (
            <span key={idx} className="w-4" />
          ) : (() => {
            const isOpen = item.order <= openStep;
            return (
              <motion.span
                key={`${idx}-${isOpen}`}
                initial={{ rotateX: -70 }}
                animate={{ rotateX: 0 }}
                transition={{ type: 'spring', stiffness: 300, damping: 18 }}
                className="w-12 h-14 rounded-2xl flex items-center justify-center text-[26px] font-black border-2"
                style={isOpen
                  ? { background: '#ea580c', color: '#ffffff', borderColor: '#fdba74', boxShadow: '0 5px 0 #9a3412' }
                  : { background: '#1e293b', color: '#fbbf24', borderColor: '#334155', boxShadow: '0 5px 0 #0f172a' }}
              >
                {isOpen ? item.ch : '?'}
              </motion.span>
            );
          })())}
        </div>
      </motion.div>

      <AnimatePresence mode="wait">
        {counting ? (
          <LobbyCountdownRing countSec={countSec} countFrac={countFrac} theme={theme} />
        ) : (
          <motion.div
            key="wait-hw"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94 }}
            className="flex flex-col gap-6"
          >
            {/* 1 Khối trung tâm duy nhất */}
            <div className="card rounded-[34px] px-9 py-7 flex items-center gap-9 border-2" style={{ borderColor: theme.accentBorder }}>
              <ReadinessGauge players={players} target={target} theme={theme} gameMode="hidden_word" compact />
              <div className="flex-1 min-w-0 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[26px] font-black flex items-center gap-2" style={{ color: NAVY }}>
                    <Timer className="w-6 h-6" style={{ color: theme.accent }} /> Chiến thuật Lật Ô Chữ
                  </span>
                  {target > 0 ? (
                    <span className="text-[21px] font-extrabold" style={{ color: theme.accent }}>
                      Thiếu {Math.max(0, target - players)} người nữa
                    </span>
                  ) : (
                    <span className="pill pill-amber h-9 px-3.5 text-[18px] font-bold">Chờ chủ phòng bấm Bắt đầu…</span>
                  )}
                </div>

                <div className="flex flex-col gap-2 text-[21px] font-bold" style={{ color: NAVY }}>
                  <div>⏱️ <strong style={{ color: '#c2410c' }}>Đoán càng sớm điểm càng cao:</strong> Ô chữ tự lật từng chữ mỗi {hiddenRevealIntervalSec} giây.</div>
                  <div>🎯 <strong style={{ color: '#0f172a' }}>Chỉ 1 lượt comment/câu:</strong> Xem kỹ gợi ý chủ đề trước khi chốt đáp án.</div>
                  <div>💎 Cứ thả đủ <strong style={{ color: '#e5484d' }}>+{likeTarget} tim</strong> hoặc tặng quà nhỏ sẽ lật mở ngay 1 ô chữ!</div>
                </div>

                <div className="pt-1 text-[19px] font-semibold flex items-center gap-2" style={{ color: MUTED }}>
                  <MessageCircle className="w-5 h-5 shrink-0" style={{ color: theme.accent }} />
                  {theme.lobbyJoinHint}
                </div>
              </div>
            </div>

            <OpenAudienceRow
              lobby={lobby}
              theme={theme}
              emptyText={<span>🔐 Comment <strong style={{ color: NAVY }}>"Chơi"</strong> hoặc thả tim để sẵn sàng giải mã ô chữ!</span>}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <UnifiedHelperFooter gameMode="hidden_word" likeTarget={likeTarget} medium={medium} shield={shield} large={large} theme={theme} />
    </div>
  );
}

const MIXED_SHOWCASE = [
  {
    mode: 'quiz',
    badge: 'Trắc nghiệm A·B·C·D',
    ruleTitle: 'Luật Trắc Nghiệm A/B/C/D',
    rules: [
      '⚡ Comment A, B, C, D hoặc 1, 2, 3, 4 ngay khi câu hỏi hiện ra.',
      '🔥 Trả lời càng nhanh điểm tốc độ càng cao, tích chuỗi thắng tới +50%.',
      '❤️ Đủ mốc tim mở trợ giúp 50/50 loại bỏ 2 phương án sai.'
    ]
  },
  {
    mode: 'word_scramble',
    badge: 'Sắp xếp từ',
    ruleTitle: 'Luật Sắp Xếp Từ',
    rules: [
      '🧩 Ghép lại các chữ cái đang xáo trộn thành từ khóa tiếng Việt chuẩn.',
      '🎯 Mỗi người chỉ có 1 lượt bình luận đầu tiên cho mỗi câu hỏi.',
      '❤️ Cứ +10 tim bình luận sẽ khóa sẵn 1 chữ cái đúng vị trí.'
    ]
  },
  {
    mode: 'vi_to_en',
    badge: 'Dịch Việt → Anh',
    ruleTitle: 'Luật Dịch Việt → Anh',
    rules: [
      '🔤 Nhìn nghĩa tiếng Việt cùng số lượng ô chữ để gõ đúng từ tiếng Anh.',
      '⚡ Chỉ có 1 lượt bình luận/câu — không phân biệt chữ hoa hay thường.',
      '❤️ Cứ +10 tim bình luận sẽ lật mở sẵn 1 chữ cái tiếng Anh.'
    ]
  },
  {
    mode: 'hidden_word',
    badge: 'Lật ô chữ bí mật',
    ruleTitle: 'Luật Lật Ô Chữ',
    rules: [
      '⏱️ Các ô chữ tự động lật mở dần từng ký tự sau mỗi 10 giây.',
      '🏆 Đoán đúng càng sớm khi ô chữ còn ít chữ mở thì điểm càng cao.',
      '❤️ Cứ +10 tim bình luận để lật mở thêm ngay 1 ô chữ bí mật.'
    ]
  }
];

function MixedModeDemoAnimation({ activeMode, hiddenRevealIntervalSec = 10 }) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    setStep(0);
    const id = setInterval(() => setStep((s) => s + 1), 1150);
    return () => clearInterval(id);
  }, [activeMode]);

  if (activeMode === 'quiz') {
    const activeOpt = step % 4;
    return (
      <div className="flex items-center gap-4 flex-wrap">
        <span className="text-[18px] font-extrabold px-3.5 py-1.5 rounded-full bg-[#e8efff] text-[#1e3a8a]">
          ⚡ Chọn nhanh:
        </span>
        <div className="flex items-center gap-2.5">
          {QUIZ_OPTIONS.map((opt, idx) => {
            const Icon = opt.Icon;
            const hot = idx === activeOpt;
            return (
              <motion.span
                key={QUIZ_LETTERS[idx]}
                animate={{ y: hot ? -4 : 0, scale: hot ? 1.07 : 1 }}
                transition={{ type: 'spring', stiffness: 320, damping: 18 }}
                className="h-12 px-3.5 rounded-2xl text-white font-black text-[22px] flex items-center gap-2"
                style={{ background: opt.bg, boxShadow: `0 4px 0 ${opt.ink}` }}
              >
                <Icon className="w-4 h-4 fill-white text-white" />
                {QUIZ_LETTERS[idx]}
              </motion.span>
            );
          })}
        </div>
      </div>
    );
  }

  if (activeMode === 'word_scramble') {
    const solvedPreview = step % 2 === 1;
    const demoTiles = solvedPreview ? ['Á', 'O', ' ', 'D', 'À', 'I'] : ['À', 'I', 'D', 'Á', 'O'];
    return (
      <div className="flex items-center gap-4 flex-wrap">
        <span className="text-[18px] font-extrabold px-3.5 py-1.5 rounded-full bg-[#f3e8ff] text-[#5b21b6]">
          {solvedPreview ? '✨ Gõ đáp án:' : '🔀 Đảo chữ:'}
        </span>
        <div className="flex items-center gap-2">
          {demoTiles.map((ch, idx) => ch === ' ' ? (
            <span key={idx} className="w-3" />
          ) : (
            <motion.span
              key={`${solvedPreview}-${idx}`}
              initial={{ scale: 0.78, y: -8 }}
              animate={{ scale: 1, y: 0 }}
              transition={{ delay: idx * 0.04, type: 'spring', stiffness: 360, damping: 20 }}
              className="w-11 h-12 rounded-2xl flex items-center justify-center text-[24px] font-black text-white"
              style={{
                background: solvedPreview ? '#18a058' : '#7c3aed',
                boxShadow: solvedPreview ? '0 4px 0 #15803d' : '0 4px 0 #5b21b6'
              }}
            >
              {ch}
            </motion.span>
          ))}
        </div>
      </div>
    );
  }

  if (activeMode === 'vi_to_en') {
    const revealedDemo = step % 2 === 1;
    const demoChars = ['H', 'A', 'P', 'P', 'Y'];
    return (
      <div className="flex items-center gap-3 flex-wrap">
        <span className="px-4 py-1.5 rounded-2xl bg-[#f97316] text-white font-black text-[21px] shadow-[0_4px_0_#c2410c]">
          “Hạnh phúc”
        </span>
        <span className="w-8 h-8 rounded-full bg-[#ccfbf1] flex items-center justify-center">
          <ArrowRightLeft className="w-4 h-4 text-[#0d9488]" strokeWidth={3} />
        </span>
        <div className="flex items-center gap-2">
          {demoChars.map((ch, idx) => {
            const isOpen = revealedDemo || idx === 0 || idx === 3;
            return (
              <motion.span
                key={`${idx}-${isOpen}`}
                initial={{ rotateX: -70 }}
                animate={{ rotateX: 0 }}
                transition={{ type: 'spring', stiffness: 300, damping: 18 }}
                className="w-11 h-12 rounded-xl flex items-center justify-center font-black text-[22px] border-2"
                style={isOpen
                  ? { background: '#0d9488', color: '#ffffff', borderColor: '#5eead4', boxShadow: '0 4px 0 #115e59' }
                  : { background: '#ffffff', color: '#0f766e', borderColor: '#99f6e4', boxShadow: '0 4px 0 #5eead4' }}
              >
                {isOpen ? ch : '?'}
              </motion.span>
            );
          })}
        </div>
      </div>
    );
  }

  const openStep = (step % 4) + 1;
  const previewWord = [
    { ch: 'B', order: 2 },
    { ch: 'Í', order: 4 },
    { ch: ' ', space: true },
    { ch: 'M', order: 1 },
    { ch: 'Ậ', order: 3 },
    { ch: 'T', order: 5 }
  ];
  return (
    <div className="flex items-center gap-4 flex-wrap">
      <span className="text-[18px] font-extrabold flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#ffedd5] text-[#9a3412]">
        <Clock className="w-4 h-4" /> Lật mỗi {hiddenRevealIntervalSec}s:
      </span>
      <div className="flex items-center gap-2">
        {previewWord.map((item, idx) => item.space ? (
          <span key={idx} className="w-3" />
        ) : (() => {
          const isOpen = item.order <= openStep;
          return (
            <motion.span
              key={`${idx}-${isOpen}`}
              initial={{ rotateX: -70 }}
              animate={{ rotateX: 0 }}
              transition={{ type: 'spring', stiffness: 300, damping: 18 }}
              className="w-11 h-12 rounded-2xl flex items-center justify-center text-[24px] font-black border-2"
              style={isOpen
                ? { background: '#ea580c', color: '#ffffff', borderColor: '#fdba74', boxShadow: '0 4px 0 #9a3412' }
                : { background: '#1e293b', color: '#fbbf24', borderColor: '#334155', boxShadow: '0 4px 0 #0f172a' }}
            >
              {isOpen ? item.ch : '?'}
            </motion.span>
          );
        })())}
      </div>
    </div>
  );
}

/** 0. Sảnh chờ Đấu Trí Online — gộp hoạt ảnh minh họa vào trong Card Header & ưu tiên bố cục dồn lên trên */
function MixedLobby({ lobby, matchNumber, likeTarget, remainingMs, medium, shield = 50, large, hiddenRevealIntervalSec = 10, enabledGameModes, onCountTick }) {
  const theme = getModeTheme('mixed');
  const players = lobby?.players ?? 0;
  const target = lobby?.target ?? 0;
  const counting = Boolean(lobby?.counting);
  const { countSec, countFrac } = useLobbyCountdown(counting, remainingMs, onCountTick);
  const [activeIdx, setActiveIdx] = useState(0);

  const activeShowcaseList = Array.isArray(enabledGameModes) && enabledGameModes.length > 0
    ? MIXED_SHOWCASE.filter((item) => enabledGameModes.includes(item.mode))
    : MIXED_SHOWCASE;
  const showcaseList = activeShowcaseList.length > 0 ? activeShowcaseList : MIXED_SHOWCASE;
  const subtitleText = showcaseList.map((s) => getModeTheme(s.mode).label).join(' · ');

  useEffect(() => {
    setActiveIdx(0);
    if (showcaseList.length <= 1) return undefined;
    const id = setInterval(() => setActiveIdx((i) => (i + 1) % showcaseList.length), 3600);
    return () => clearInterval(id);
  }, [showcaseList.length]);

  const currentShowcase = showcaseList[activeIdx % showcaseList.length];
  const currentTheme = getModeTheme(currentShowcase.mode);

  return (
    <div className="flex flex-col justify-start gap-8 pt-4">
      {/* Card Header hợp nhất: Tiêu đề + Logo luân phiên + Hoạt ảnh minh họa từng game */}
      <motion.div
        {...rise(0.04)}
        className="card na-sheen rounded-[32px] px-9 py-6 flex flex-col gap-5 border-2"
        style={{ background: theme.heroBg, borderColor: currentTheme.accentBorder }}
      >
        <div className="flex items-center justify-between gap-6">
          <div className="flex flex-col gap-2 min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="pill h-10 px-4 text-[20px] font-bold" style={{ background: theme.accentSoft, color: theme.accentDark }}>
                <span className="ui-blink w-2.5 h-2.5 rounded-full" style={{ background: theme.accent }} />
                Sảnh chờ · Trận #{matchNumber}
              </span>
              <AnimatePresence mode="wait">
                <motion.span
                  key={`pill-${currentShowcase.mode}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.25 }}
                  className="pill h-10 px-4 text-[20px] font-extrabold text-white"
                  style={{ background: currentTheme.accent }}
                >
                  <Sparkles className="w-4 h-4" /> {currentShowcase.badge}
                </motion.span>
              </AnimatePresence>
              {counting && <span className="pill pill-red h-10 px-4 text-[20px] font-extrabold">🔥 Sắp nổ trận!</span>}
            </div>
            <h1 className="m-0 text-[52px] font-black leading-[1.1] tracking-[-0.8px]" style={{ color: NAVY }}>
              Đấu Trí Online
            </h1>
            <span className="text-[23px] font-semibold" style={{ color: MUTED }}>
              {subtitleText}
            </span>
          </div>

          <div className="w-[140px] flex items-center justify-center shrink-0">
            <AnimatePresence mode="wait">
              <motion.div
                key={`logo-${currentShowcase.mode}`}
                initial={{ opacity: 0, scale: 0.85, rotate: -6 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                exit={{ opacity: 0, scale: 0.85, rotate: 6 }}
                transition={{ duration: 0.35, ease: EASE }}
              >
                <ModeLogo gameMode={currentShowcase.mode} />
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Hoạt ảnh minh họa từng game nằm chung trong Card Header */}
        <div className="pt-4 border-t border-[#e2e8f0]/80 flex items-center justify-between gap-4">
          <div className="min-h-[54px] flex items-center">
            <AnimatePresence mode="wait">
              <motion.div
                key={`demo-${currentShowcase.mode}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.28, ease: EASE }}
              >
                <MixedModeDemoAnimation
                  activeMode={currentShowcase.mode}
                  hiddenRevealIntervalSec={hiddenRevealIntervalSec}
                />
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {showcaseList.map((item, idx) => (
              <span
                key={item.mode}
                className="h-2.5 rounded-full transition-all duration-300"
                style={{
                  width: idx === (activeIdx % showcaseList.length) ? 28 : 9,
                  background: idx === (activeIdx % showcaseList.length) ? currentTheme.accent : 'rgba(15,27,61,0.16)'
                }}
              />
            ))}
          </div>
        </div>
      </motion.div>

      <AnimatePresence mode="wait">
        {counting ? (
          <LobbyCountdownRing countSec={countSec} countFrac={countFrac} theme={theme} />
        ) : (
          <motion.div
            key="wait-mixed"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94 }}
            className="flex flex-col gap-7"
          >
            <div className="card rounded-[34px] px-9 py-6 flex flex-col gap-5 border-2" style={{ borderColor: currentTheme.accentBorder }}>
              {/* Hàng trên: Vòng tròn + thanh tiến trình lớn nhấn mạnh số người cần để nổ trận */}
              <div className="flex items-center gap-7 pb-5 border-b border-[#e2e8f0]/80">
                <div
                  className="relative shrink-0 flex items-center justify-center rounded-full bg-white shadow-[0_10px_26px_rgba(15,27,61,0.1)]"
                  style={{ width: 146, height: 146 }}
                >
                  <svg className="absolute inset-0 -rotate-90" width="146" height="146" viewBox="0 0 146 146">
                    <circle cx="73" cy="73" r="61" fill="none" stroke="#e8edf5" strokeWidth="13" />
                    <motion.circle
                      cx="73"
                      cy="73"
                      r="61"
                      fill="none"
                      stroke={currentTheme.accent}
                      strokeWidth="13"
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 61}
                      animate={{ strokeDashoffset: 2 * Math.PI * 61 * (1 - (target > 0 ? Math.min(1, players / target) : 0.25)) }}
                      transition={{ duration: 0.65, ease: EASE }}
                    />
                  </svg>
                  <div className="flex flex-col items-center justify-center text-center">
                    <span className="num text-[52px] font-black leading-none" style={{ color: NAVY }}>
                      <CountUp value={players} duration={0.7} />
                    </span>
                    <span className="text-[15px] font-bold mt-1" style={{ color: MUTED }}>
                      {target > 0 ? `Mục tiêu ${target}` : 'đang chờ'}
                    </span>
                  </div>
                </div>

                <div className="flex-1 min-w-0 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[22px] font-extrabold flex items-center gap-2" style={{ color: MUTED }}>
                      <Users className="w-5 h-5" style={{ color: currentTheme.accent }} />
                      Người chơi sẵn sàng
                    </span>
                    {target > 0 && (
                      <span className="pill h-8 px-3.5 text-[17px] font-extrabold num" style={{ background: currentTheme.accentSoft, color: currentTheme.accentDark }}>
                        {players} đã vào · Mục tiêu {target}
                      </span>
                    )}
                  </div>

                  {target > 0 ? (
                    <>
                      <p className="m-0 text-[28px] font-extrabold leading-snug" style={{ color: NAVY }}>
                        Cần thêm{' '}
                        <strong className="num text-[34px] font-black" style={{ color: currentTheme.accent }}>
                          {Math.max(0, target - players)}
                        </strong>{' '}
                        người nữa để tự động nổ trận!
                      </p>
                      <div className="h-4 rounded-full bg-[#e8edf5] overflow-hidden">
                        <motion.div
                          className="h-full rounded-full"
                          style={{ background: `linear-gradient(90deg, ${currentTheme.accent}, ${currentTheme.accentSecondary})` }}
                          animate={{ width: `${Math.min(100, (players / target) * 100)}%` }}
                          transition={{ duration: 0.55, ease: EASE }}
                        />
                      </div>
                    </>
                  ) : (
                    <span className="pill pill-amber self-start h-10 px-4 text-[20px] font-bold">Chờ chủ phòng bấm Bắt đầu…</span>
                  )}

                  <div className="text-[18px] font-semibold flex items-center gap-2" style={{ color: MUTED }}>
                    <MessageCircle className="w-4 h-4 shrink-0" style={{ color: currentTheme.accent }} />
                    {theme.lobbyJoinHint}
                  </div>
                </div>
              </div>

              {/* Hàng dưới: Toàn bộ chiều ngang card dành cho luật từng game — không xuống dòng */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={`rules-${currentShowcase.mode}`}
                  initial={{ opacity: 0, x: 14 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -14 }}
                  transition={{ duration: 0.3, ease: EASE }}
                  className="flex flex-col gap-2.5"
                >
                  <span className="text-[22px] font-black flex items-center gap-2" style={{ color: currentTheme.accentDark }}>
                    <Sparkles className="w-5 h-5" style={{ color: currentTheme.accent }} />
                    {currentShowcase.ruleTitle}
                  </span>
                  <div className="flex flex-col gap-2 text-[21px] font-bold" style={{ color: NAVY }}>
                    {currentShowcase.rules.map((line, i) => (
                      <div key={i} className="whitespace-nowrap truncate">{line}</div>
                    ))}
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            <OpenAudienceRow
              lobby={lobby}
              theme={theme}
              emptyText={<span>🎉 Comment <strong style={{ color: NAVY }}>"Chơi"</strong> hoặc thả tim để lên sân khấu Đấu Trí Online!</span>}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <UnifiedHelperFooter gameMode="mixed" likeTarget={likeTarget} medium={medium} shield={shield} large={large} theme={theme} />
    </div>
  );
}

/** Bộ điều phối Sảnh chờ theo từng gameMode */
export function ModeLobbyScreen(props) {
  const { gameMode = 'quiz' } = props;
  if (gameMode === 'mixed') return <MixedLobby {...props} />;
  if (gameMode === 'word_scramble') return <ScrambleLobby {...props} />;
  if (gameMode === 'vi_to_en') return <TranslateLobby {...props} />;
  if (gameMode === 'hidden_word') return <HiddenWordLobby {...props} />;
  return <QuizLobby {...props} />;
}
