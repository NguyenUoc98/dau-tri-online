import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, animate } from 'motion/react';
import {
  Check, Circle, Crown, Diamond, Flame, Gift, Heart, MessageCircle, Pause, Shield,
  Square, Triangle, Trophy, Users, Volume2, Zap
} from 'lucide-react';
import { StageFrame, STAGE_W, STAGE_H } from '../components/StageFrame.jsx';
import { ArenaBackground } from '../components/ArenaBackground.jsx';
import { SpinWheel } from '../components/SpinWheel.jsx';
import { AudioEngine } from '../lib/audioEngine.js';

const LETTERS = ['A', 'B', 'C', 'D'];
const OPTIONS = [
  { light: '#ff8a8d', tint: '#ffd6d7', bg: '#e5484d', fg: '#ffffff', ink: '#c4202f', glow: 'rgba(229,72,77,.18)', sheen: 'rgba(229,72,77,.12)', Icon: Triangle },
  { light: '#7aa6ff', tint: '#d3e1ff', bg: '#2f6fed', fg: '#ffffff', ink: '#1f4fc4', glow: 'rgba(47,111,237,.18)', sheen: 'rgba(47,111,237,.12)', Icon: Diamond },
  { light: '#ffd36a', tint: '#ffe6ad', bg: '#f2a91a', fg: '#ffffff', ink: '#b77a00', glow: 'rgba(242,169,26,.2)', sheen: 'rgba(242,169,26,.16)', Icon: Circle },
  { light: '#5fd89a', tint: '#c9eed9', bg: '#22a565', fg: '#ffffff', ink: '#15784a', glow: 'rgba(34,165,101,.18)', sheen: 'rgba(34,165,101,.12)', Icon: Square }
];
const NAVY = '#0f1b3d';
const MUTED = '#5b6680';
const BLUE = '#1f3a8a';
const RING_R = 88;
const RING_C = 2 * Math.PI * RING_R;
const EASE = [0.2, 0.8, 0.2, 1];
const PHASE_VARIANT = { LOBBY: 'question', INTERMISSION: 'question', SPIN: 'question', QUESTION: 'question', REVEAL: 'reveal', LEADERBOARD: 'leaderboard', PODIUM: 'podium' };
const RANK_STYLE = [
  { bg: '#fff2d6', fg: '#995c00' },
  { bg: '#eef1f6', fg: '#4b5873' },
  { bg: '#fbe9dc', fg: '#9a4b14' }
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

/** Số chạy từ `from` đến `value` mỗi khi value đổi */
function CountUp({ value, from = 0, delay = 0, duration = 1.2 }) {
  const shownRef = useRef(from);
  const [shown, setShown] = useState(from);
  useEffect(() => {
    const controls = animate(shownRef.current, value, {
      duration,
      delay,
      ease: EASE,
      onUpdate: (v) => {
        shownRef.current = v;
        setShown(Math.round(v));
      }
    });
    return () => controls.stop();
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>{Math.round(shown).toLocaleString('vi-VN')}</>;
}

function Avatar({ src, name, size, ring = '#ffffff' }) {
  return (
    <img
      src={safeAvatar(src, name)}
      alt=""
      className="rounded-full object-cover shrink-0 shadow-[0_4px_12px_rgba(28,45,90,.18)]"
      style={{ width: size, height: size, border: `${size >= 110 ? 5 : 3}px solid ${ring}` }}
    />
  );
}

/** Quà TikTok phổ biến (giá trị kim cương xấp xỉ) — chọn 1 quà đại diện cho từng mức */
const TIKTOK_GIFTS = [
  { name: 'Rose', emoji: '🌹', d: 1 },
  { name: 'Finger Heart', emoji: '🫰', d: 5 },
  { name: 'Perfume', emoji: '🧴', d: 20 },
  { name: 'Doughnut', emoji: '🍩', d: 30 },
  { name: 'Hand Hearts', emoji: '🫶', d: 100 },
  { name: 'Confetti', emoji: '🎊', d: 100 },
  { name: 'Money Gun', emoji: '💸', d: 500 }
];

/** Helper tạo danh sách 3 mốc quà tặng mở khóa tính năng theo cấu hình hiện tại */
function buildGiftTiers(medium = 10, large = 100) {
  const pick = (lo, hi) => TIKTOK_GIFTS.find((g) => g.d >= lo && g.d < hi);
  return [
    {
      key: 'small',
      gift: pick(0, medium),
      label: 'Quà nhỏ',
      coins: `1+ xu`,
      mult: 'x2 điểm',
      shortExtra: '',
      detail: 'Nhân đôi điểm nếu trả lời đúng'
    },
    {
      key: 'medium',
      gift: pick(medium, large),
      label: 'Quà vừa',
      coins: `${medium}+ xu`,
      mult: 'x3 điểm',
      shortExtra: '+5 giây',
      detail: 'Nhân 3 điểm & thêm 5 giây suy nghĩ'
    },
    {
      key: 'large',
      gift: pick(large, Infinity),
      label: 'Quà lớn',
      coins: `${large}+ xu`,
      mult: 'x5 điểm',
      shortExtra: '🛡️ Giữ chuỗi',
      detail: 'Nhân 5 điểm + Khiên bảo vệ chuỗi',
      hot: true
    }
  ];
}

/** Bảng chú giải chi tiết Quà tặng, 50/50, Chuỗi thắng và Khiên (dùng trên BXH & Nghỉ giữa trận) */
function GiftGuideCard({ likeTarget = 100, medium = 10, large = 100, delay = 0.2 }) {
  const tiers = buildGiftTiers(medium, large);
  return (
    <motion.div {...rise(delay)} className="card rounded-[28px] px-7 py-5 w-full flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[22px] font-extrabold flex items-center gap-2" style={{ color: NAVY }}>
          <Gift className="w-6 h-6 text-[#d48806]" />
          Chú giải Quà tặng &amp; Trợ giúp
        </span>
        <span className="text-[17px] font-semibold" style={{ color: MUTED }}>
          Hiệu lực ngay câu đang/sắp chơi
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-[18px] px-4 py-2.5 bg-[#fff5f5] border border-[#ffd6d7] flex items-center gap-3">
          <span className="w-11 h-11 rounded-xl bg-white flex items-center justify-center text-[24px] shrink-0 shadow-xs">❤️</span>
          <div className="min-w-0">
            <div className="text-[19px] font-extrabold text-[#c4202f] leading-tight">
              Đủ {likeTarget} tim → Mở 50/50
            </div>
            <div className="text-[16px] font-semibold leading-snug" style={{ color: MUTED }}>
              Tự động loại bỏ 2 đáp án sai
            </div>
          </div>
        </div>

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

      {/* Giải thích rõ biểu tượng Khiên & Chuỗi thắng trên BXH */}
      <div className="rounded-[16px] px-4 py-2.5 bg-[#eef4ff] border border-[#d6e4ff] flex items-start gap-2.5 text-[17px] leading-snug" style={{ color: NAVY }}>
        <Shield className="w-5 h-5 shrink-0 mt-0.5" style={{ color: BLUE }} />
        <span>
          <strong style={{ color: BLUE }}>Khiên bảo vệ là gì?</strong> Khi có <strong style={{ color: BLUE }}>🛡️ Khiên</strong>, nếu lỡ trả lời sai hoặc bỏ lỡ 1 câu, bạn vẫn <strong style={{ color: NAVY }}>giữ nguyên chuỗi thắng 🔥</strong>{' '}
          <span style={{ color: MUTED }}>(đúng liên tiếp cộng thưởng tới +50% điểm mỗi câu)</span>.
        </span>
      </div>
    </motion.div>
  );
}

/** Màn chờ trước khi bắt đầu: Hero Kahoot + Vòng tròn tiến độ/Đếm ngược + Bảng điểm danh avatar + Luật chơi 3 cột */
function LobbyScreen({ lobby, matchNumber = 1, likeTarget = 100, remainingMs, medium, large, safeMode = false, onCountTick }) {
  const players = lobby?.players ?? 0;
  const target = lobby?.target ?? 0;
  const counting = Boolean(lobby?.counting);
  const pct = target > 0 ? Math.min(100, (players / target) * 100) : 0;
  const recent = lobby?.recent || [];
  const visibleRecent = recent.slice(0, 12);
  const extra = Math.max(0, (lobby?.joined ?? 0) - visibleRecent.length);

  // Đếm ngược tại chỗ khi đủ người
  const endsAtRef = useRef(0);
  const totalCountMsRef = useRef(5000);
  const [, force] = useState(0);
  useEffect(() => {
    if (!counting) { endsAtRef.current = 0; return undefined; }
    const dur = remainingMs || 5000;
    totalCountMsRef.current = dur;
    endsAtRef.current = Date.now() + dur;
    let lastSec = -1;
    const id = setInterval(() => {
      const s = Math.max(0, Math.ceil((endsAtRef.current - Date.now()) / 1000));
      if (s !== lastSec) { lastSec = s; if (s > 0) onCountTick?.(); }
      force((n) => n + 1);
    }, 100);
    return () => clearInterval(id);
  }, [counting]); // eslint-disable-line react-hooks/exhaustive-deps

  const countRemMs = counting ? Math.max(0, endsAtRef.current - Date.now()) : 0;
  const countSec = counting ? Math.max(0, Math.ceil(countRemMs / 1000)) : 0;
  const countFrac = counting && totalCountMsRef.current > 0
    ? Math.max(0, Math.min(1, countRemMs / totalCountMsRef.current))
    : 1;

  const GAUGE_R = 106;
  const GAUGE_C = 2 * Math.PI * GAUGE_R;
  const COUNT_R = 148;
  const COUNT_C = 2 * Math.PI * COUNT_R;

  const giftTiers = buildGiftTiers(medium, large);

  return (
    <div className="flex flex-col gap-5">
      {/* 1. Hero Banner với 4 hình học Kahoot */}
      <motion.div
        {...rise(0.04)}
        className="card na-sheen rounded-[32px] px-9 py-7 flex items-center justify-between gap-6 relative overflow-hidden"
      >
        <div className="flex flex-col gap-2.5 min-w-0">
          <div className="flex items-center gap-2.5">
            <span className="pill pill-blue h-10 px-4 text-[21px] font-bold">
              <span className="ui-blink w-2.5 h-2.5 rounded-full bg-[#2f6fed]" />
              Sảnh chờ · Trận #{matchNumber}
            </span>
            {counting && (
              <span className="pill pill-red h-10 px-4 text-[21px] font-extrabold">
                🔥 Sắp nổ trận!
              </span>
            )}
          </div>
          <h1 className="m-0 text-[52px] font-extrabold leading-[1.12] tracking-[-0.8px]" style={{ color: NAVY }}>
            Đấu Trí Live sắp bắt đầu!
          </h1>
          <span className="text-[24px] font-medium" style={{ color: MUTED }}>
            Trả lời nhanh · Tích chuỗi thắng · Tranh Top 1 bảng vàng
          </span>
        </div>

        {/* 4 khối màu đặc trưng Kahoot */}
        <div className="grid grid-cols-2 gap-2.5 shrink-0">
          {OPTIONS.map((opt, idx) => {
            const Icon = opt.Icon;
            return (
              <motion.div
                key={LETTERS[idx]}
                animate={{ y: [0, idx % 2 === 0 ? -6 : 6, 0] }}
                transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut', delay: idx * 0.2 }}
                className="w-[62px] h-[62px] rounded-[18px] flex items-center justify-center shadow-md"
                style={{ background: opt.bg, boxShadow: `0 6px 0 ${opt.ink}` }}
              >
                <Icon className="w-7 h-7 text-white fill-white" />
              </motion.div>
            );
          })}
        </div>
      </motion.div>

      {/* 2. Trung tâm: Vòng tròn tiến độ OR Đếm ngược kịch tính */}
      <div className="flex flex-col gap-5 justify-center">
        <AnimatePresence mode="wait">
          {counting ? (
            <motion.div
              key="count"
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.15 }}
              transition={{ type: 'spring', stiffness: 260, damping: 18 }}
              className="flex-1 flex flex-col items-center justify-center gap-6"
            >
              <div className="relative flex items-center justify-center">
                {/* Sóng xung kích mỗi giây */}
                <motion.span
                  key={`ring-${countSec}`}
                  initial={{ scale: 0.9, opacity: 0.75 }}
                  animate={{ scale: 1.32, opacity: 0 }}
                  transition={{ duration: 0.85, ease: 'easeOut' }}
                  className="absolute w-[340px] h-[340px] rounded-full border-[6px] border-[#e5484d] pointer-events-none"
                />
                <div className="card rounded-full w-[340px] h-[340px] flex flex-col items-center justify-center relative">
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
                ⚡ Sẵn sàng gõ A · B · C · D ngay khi câu hỏi hiện ra!
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="wait"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.45, ease: EASE }}
              className="flex flex-col gap-5"
            >
              {/* Thẻ tiến độ vòng tròn + lời kêu gọi */}
              <div className="card rounded-[32px] px-9 py-8 flex items-center gap-9">
                <div className="relative w-[248px] h-[248px] shrink-0 flex items-center justify-center">
                  <svg className="absolute inset-0 -rotate-90" width="248" height="248" viewBox="0 0 248 248">
                    <defs>
                      <linearGradient id="lobbyGaugeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#2f6fed" />
                        <stop offset="100%" stopColor="#7c3aed" />
                      </linearGradient>
                    </defs>
                    <circle cx="124" cy="124" r={GAUGE_R} fill="none" stroke="#e8edf5" strokeWidth="18" />
                    <motion.circle
                      cx="124"
                      cy="124"
                      r={GAUGE_R}
                      fill="none"
                      stroke="url(#lobbyGaugeGrad)"
                      strokeWidth="18"
                      strokeLinecap="round"
                      strokeDasharray={GAUGE_C}
                      animate={{ strokeDashoffset: GAUGE_C * (1 - (target > 0 ? pct / 100 : 0.25)) }}
                      transition={{ duration: 0.65, ease: EASE }}
                    />
                  </svg>
                  <div className="flex flex-col items-center justify-center text-center">
                    <span className="num text-[84px] font-black leading-none" style={{ color: NAVY }}>
                      <CountUp value={players} duration={0.7} />
                    </span>
                    {target > 0 ? (
                      <span className="num text-[26px] font-bold mt-1" style={{ color: MUTED }}>
                        {target} người
                      </span>
                    ) : (
                      <span className="text-[22px] font-bold mt-1" style={{ color: MUTED }}>
                        đang chờ
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex-1 min-w-0 flex flex-col gap-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="w-11 h-11 rounded-2xl bg-[#e8efff] flex items-center justify-center shrink-0">
                      <Users className="w-6 h-6" style={{ color: BLUE }} />
                    </span>
                    <span className="text-[28px] font-extrabold" style={{ color: NAVY }}>
                      Người chơi sẵn sàng
                    </span>
                  </div>

                  {target > 0 ? (
                    <>
                      <p className="m-0 text-[26px] font-semibold leading-snug" style={{ color: NAVY }}>
                        Cần thêm{' '}
                        <strong className="num text-[32px] font-black text-[#2f6fed]">
                          {Math.max(0, target - players)}
                        </strong>{' '}
                        người nữa để tự động nổ trận!
                      </p>
                      <div className="h-4 rounded-full bg-[#e8edf5] overflow-hidden">
                        <motion.div
                          className="h-full rounded-full"
                          style={{ background: 'linear-gradient(90deg, #2f6fed, #7c3aed)' }}
                          animate={{ width: `${pct}%` }}
                          transition={{ duration: 0.55, ease: EASE }}
                        />
                      </div>
                    </>
                  ) : (
                    <span className="pill pill-amber self-start h-11 px-4 text-[22px] font-bold">
                      Chờ chủ phòng bấm Bắt đầu…
                    </span>
                  )}

                  <div className="text-[22px] font-semibold flex items-center gap-2" style={{ color: MUTED }}>
                    <MessageCircle className="w-5 h-5 shrink-0 text-[#2f6fed]" />
                    Comment bất kỳ để điểm danh lên màn hình ngay!
                  </div>
                </div>
              </div>

              {/* Bảng điểm danh Avatar sống động */}
              <div className="card rounded-[30px] px-8 py-6 flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <span className="text-[24px] font-extrabold flex items-center gap-2.5" style={{ color: NAVY }}>
                    <Flame className="w-6 h-6 text-[#f2a91a] fill-[#f2a91a]" />
                    Khán giả trong sân
                  </span>
                  <span className="pill pill-green h-9 px-3.5 text-[20px] font-bold">
                    {lobby?.joined ?? 0} đang ở lại
                  </span>
                </div>

                {visibleRecent.length > 0 ? (
                  <div className="grid grid-cols-3 gap-2.5">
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
                          className="flex items-center gap-2.5 bg-[#f4f7fc] border border-[#e2e8f4] rounded-full pl-1.5 pr-4 py-1.5 shadow-xs min-w-0"
                        >
                          <Avatar src={p.avatar} name={p.nickname} size={46} />
                          <span className="text-[21px] font-bold truncate min-w-0" style={{ color: NAVY }}>
                            {p.nickname}
                          </span>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                    {extra > 0 && (
                      <div className="flex items-center justify-center px-4 py-1.5 rounded-full bg-[#e8efff] text-[#1f3a8a] text-[21px] font-extrabold">
                        +{extra} người nữa
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center justify-between bg-[#f4f7fc] border border-dashed border-[#cfd8ea] rounded-2xl px-6 py-5">
                    <span className="text-[23px] font-semibold" style={{ color: MUTED }}>
                      👋 Comment <strong style={{ color: NAVY }}>"Chơi"</strong> hoặc thả tim để hiện avatar của bạn tại đây!
                    </span>
                    <div className="flex -space-x-2">
                      {OPTIONS.map((o, i) => (
                        <span
                          key={i}
                          className="w-10 h-10 rounded-full border-2 border-white flex items-center justify-center text-white text-[16px] font-black"
                          style={{ background: o.bg }}
                        >
                          {LETTERS[i]}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 3. Thẻ Luật Chơi 3 Cột Trực Quan */}
      <motion.div {...rise(0.2)} className="grid grid-cols-3 gap-4">
        <div className="card rounded-[24px] px-5 py-4 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-[20px] font-extrabold" style={{ color: BLUE }}>
            <MessageCircle className="w-5 h-5" /> Bình luận
          </div>
          <div className="flex gap-1.5">
            {LETTERS.map((l, i) => (
              <span
                key={l}
                className="w-9 h-9 rounded-[10px] flex items-center justify-center text-white text-[20px] font-black"
                style={{ background: OPTIONS[i].bg }}
              >
                {l}
              </span>
            ))}
          </div>
          <span className="text-[19px] font-semibold" style={{ color: MUTED }}>Gõ A–D hoặc 1–4</span>
        </div>

        <div className="card rounded-[24px] px-5 py-4 flex flex-col justify-between gap-2">
          <div className="flex items-center gap-2 text-[20px] font-extrabold text-[#e5484d]">
            <Heart className="w-5 h-5 fill-[#e5484d]" /> Thả tim
          </div>
          <div className="text-[24px] font-black leading-tight" style={{ color: NAVY }}>
            Trợ giúp <span className="text-[#e5484d]">50/50</span>
          </div>
          <span className="text-[19px] font-semibold" style={{ color: MUTED }}>
            Đủ {likeTarget} tim loại 2 câu sai
          </span>
        </div>

        <div className="card rounded-[24px] px-5 py-4 flex flex-col justify-between gap-1.5">
          <div className="flex items-center gap-2 text-[20px] font-extrabold text-[#d48806]">
            <Gift className="w-5 h-5" /> Quà mở khóa
          </div>
          <div className="flex flex-col gap-1">
            {giftTiers.map((t) => (
              <span
                key={t.key}
                className="text-[16px] font-extrabold flex items-center justify-between gap-1 leading-tight"
                style={{ color: t.hot ? '#995c00' : NAVY }}
              >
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
          <span className="text-[14px] font-semibold leading-tight" style={{ color: MUTED }}>
            🛡️ Khiên: sai 1 câu không mất chuỗi
          </span>
        </div>
      </motion.div>
    </div>
  );
}

function optionFontSize(text, big = 42) {
  const len = String(text || '').length;
  if (len > 40) return big - 10;
  if (len > 22) return big - 5;
  return big;
}

const rise = (delay = 0) => ({
  initial: { opacity: 0, y: 32 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.7, ease: EASE, delay }
});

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

            if (st.phase === 'QUESTION' && phaseChanged) {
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
  const likeTarget = gameState?.likeTarget ?? 100;
  const likePct = likeTarget > 0 ? Math.min(100, (likes / likeTarget) * 100) : 100;
  const answerCount = tick?.answerCount ?? gameState?.answerCount ?? 0;
  const isSpin = phase === 'SPIN';
  // Trong lúc quay, câu sắp tới chưa được tính vào questionNumber
  const qNum = (gameState?.questionNumber ?? 0) + (isSpin ? 1 : 0);
  const qTotal = gameState?.questionsPerMatch ?? 10;
  const question = gameState?.question;
  const stats = gameState?.revealStats;
  const correctIdx = stats?.correctIndex ?? -1;
  const ringColor = isUrgent || isTimeUp ? '#e5484d' : BLUE;

  return (
    <StageFrame>
      <ArenaBackground
        variant={PHASE_VARIANT[phase] || 'question'}
        heat={isUrgent ? 1 : isTimeUp ? 0.5 : 0}
        highlight={isReveal ? correctIdx : -1}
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
              <span className="text-[20px] font-bold text-[#18794e]">Đã mở trợ giúp 50/50</span>
            ) : (
              <>
                <span className="num text-[24px] font-extrabold">{likes}<span className="font-semibold" style={{ color: MUTED }}>/{likeTarget}</span></span>
                <span className="block w-[64px] h-2 rounded-full bg-[#e8edf5] overflow-hidden">
                  <span className="block h-full rounded-full bg-[#e5484d] transition-[width] duration-300" style={{ width: `${likePct}%` }} />
                </span>
                <span className="text-[20px] font-semibold" style={{ color: MUTED }}>trợ giúp 50/50</span>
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
                  style={{ width: `${phase === 'PODIUM' ? 100 : Math.min(100, (qNum / Math.max(1, qTotal)) * 100)}%`, background: BLUE }}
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
              <div className="card rounded-[30px] px-12 py-11 flex flex-col gap-4">
                <span className="pill pill-blue self-start h-11 px-4 text-[22px]">Trắc nghiệm trực tiếp</span>
                <h1 className="m-0 text-[44px] font-extrabold leading-tight [text-wrap:balance]">
                  {phase === 'IDLE'
                    ? 'Kho câu hỏi đang trống — hãy thêm câu hỏi trong trang /admin!'
                    : 'Đang kết nối máy chủ Đấu Trí Live...'}
                </h1>
              </div>
            </motion.div>
          )}

          {phase === 'LOBBY' && (
            <motion.div
              key="lobby"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="flex flex-col justify-center h-full"
            >
              <LobbyScreen
                lobby={gameState.lobby}
                matchNumber={gameState.matchNumber}
                likeTarget={likeTarget}
                remainingMs={gameState.remainingMs}
                medium={gameState?.giftMediumDiamonds ?? 10}
                large={gameState?.giftLargeDiamonds ?? 100}
                safeMode={Boolean(gameState?.tiktokSafeMode)}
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
              <motion.div {...rise(0.05)} className="card na-sheen rounded-[34px] px-10 py-7 w-full flex flex-col items-center text-center gap-3">
                <span className="pill pill-amber h-11 px-5 text-[22px] font-extrabold">
                  ✨ Nghỉ giải lao · Chuẩn bị trận mới
                </span>
                <h1 className="m-0 text-[54px] font-black leading-tight tracking-[-0.8px]" style={{ color: NAVY }}>
                  Trận #{gameState.matchNumber} sắp bắt đầu!
                </h1>
                <p className="m-0 text-[24px] font-semibold" style={{ color: MUTED }}>
                  Điểm số đã được làm mới — Cơ hội lên Top 1 chia đều cho tất cả mọi người!
                </p>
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
                  Sẵn sàng gõ A · B · C · D!
                </span>
              </motion.div>

              {/* Bảng Vua Thắng Trận (tích lũy nhiều trận trong phiên live) */}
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

              {/* Bảng chú giải chi tiết quà tặng, 50/50 & khiên */}
              <GiftGuideCard
                likeTarget={likeTarget}
                medium={gameState?.giftMediumDiamonds ?? 10}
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

          {isQuestion && (
            <motion.div
              key={`q-${question?.id}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, y: -16 }}
              className="flex flex-col gap-[18px] h-full"
            >
              {/* Hàng trên: đồng hồ đếm ngược bên trái để chừa hoàn toàn góc phải cho bảng Mục tiêu quà TikTok */}
              <div className="flex items-center justify-start">
                <motion.div
                  initial={{ opacity: 0, scale: 0.7 }}
                  animate={isUrgent ? { opacity: 1, scale: [1, 1.06, 1] } : { opacity: 1, scale: 1 }}
                  transition={isUrgent ? { repeat: Infinity, duration: 0.6 } : { duration: 0.6, ease: EASE, delay: 0.16 }}
                  className="card relative w-[136px] h-[136px] rounded-full shrink-0"
                >
                  <svg className="absolute inset-0" width="136" height="136" viewBox="0 0 220 220" aria-hidden="true">
                    <circle cx="110" cy="110" r={RING_R} fill="none" stroke="#e8edf5" strokeWidth="12" />
                    <circle
                      cx="110" cy="110" r={RING_R} fill="none"
                      stroke={ringColor} strokeWidth="12" strokeLinecap="round"
                      strokeDasharray={RING_C}
                      strokeDashoffset={RING_C * (1 - timerFrac)}
                      transform="rotate(-90 110 110)"
                      style={{ transition: 'stroke-dashoffset .2s linear, stroke .3s' }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="num text-[52px] font-extrabold leading-none" style={{ color: isUrgent || isTimeUp ? '#c4202f' : NAVY }}>{sec}</span>
                    <span className="text-[15px] font-semibold" style={{ color: MUTED }}>giây</span>
                  </div>
                </motion.div>
              </div>

              {/* Khoảng đệm trên vừa tầm để thấy nền 3D và né bảng Mục tiêu quà bên phải */}
              <div className="h-[120px] shrink-0" />

              {/* Question card */}
              <motion.div
                {...rise(0.18)}
                className="card rounded-[28px] px-10 pt-6 pb-7 flex flex-col gap-3 transition-[border-color] duration-300"
                style={isUrgent || isTimeUp ? { borderColor: '#f4b4ba' } : undefined}
              >
                <span className="flex items-center gap-2.5">
                  <span className="pill pill-grey h-9 px-3 text-[20px]">{question?.category || 'Kiến thức chung'}</span>
                  {isTimeUp && <span className="pill pill-red h-9 px-3 text-[20px] ml-auto">Hết giờ!</span>}
                </span>
                <h1 className={`m-0 font-extrabold leading-[1.28] tracking-[-0.3px] [text-wrap:balance] ${String(question?.question || '').length > 90 ? 'text-[35px]' : 'text-[41px]'}`}>
                  {question?.question}
                </h1>
              </motion.div>

              {/* 4 answer tiles — đặt ngay dưới câu hỏi, hoàn toàn nằm trên vùng bàn phím */}
              <div className="grid grid-cols-2 gap-[18px]">
                {(question?.options || []).map((opt, idx) => {
                  const o = OPTIONS[idx];
                  const isEliminated = (gameState.eliminatedIndices || []).includes(idx);
                  return (
                    <motion.div key={idx} {...rise(0.24 + idx * 0.08)}>
                      <motion.div
                          animate={{
                            scale: isEliminated ? 0.94 : 1,
                            opacity: isEliminated ? 0.45 : 1,
                            filter: isEliminated ? 'grayscale(1)' : 'grayscale(0)'
                          }}
                          transition={{ duration: 0.6, ease: EASE }}
                          className="na-sheen rounded-[26px] h-[168px] px-6 py-5 box-border flex flex-col justify-between border border-white"
                          style={{
                            color: NAVY,
                            background: `linear-gradient(135deg, #ffffff 0%, #ffffff 35%, ${o.tint} 100%)`,
                            '--sheen': 'rgba(255,255,255,.7)',
                            boxShadow: `0 14px 32px ${o.glow}, 0 2px 6px rgba(28,45,90,.06)`
                          }}
                        >
                          <span className="flex items-center justify-between">
                            <span className="w-[50px] h-[50px] rounded-[15px] flex items-center justify-center" style={{ background: o.bg }}>
                              <o.Icon className="w-[25px] h-[25px] text-white fill-white" />
                            </span>
                            {isEliminated && <span className="pill h-9 px-3 text-[19px] bg-[#eef1f6] text-[#5b6680]">Đã loại</span>}
                          </span>
                          <span
                            className={`relative z-[1] font-extrabold leading-[1.15] line-clamp-2 ${isEliminated ? 'line-through' : ''}`}
                            style={{ fontSize: optionFontSize(opt, 36) }}
                          >
                            {opt}
                          </span>
                          <span aria-hidden="true" className="absolute right-[16px] -bottom-[28px] text-[154px] font-extrabold leading-none opacity-[.14]" style={{ color: o.bg }}>
                            {LETTERS[idx]}
                          </span>
                        </motion.div>
                    </motion.div>
                  );
                })}
              </div>

              {/* Vùng avatar user đã chốt nằm ngay dưới 4 đáp án (chỉ hiện avatar lớn + dấu tích, tới 29 người) */}
              <div className="flex-1 min-h-0 overflow-hidden pt-2">
                {feed.length > 0 && (
                  <div className="grid grid-cols-10 gap-x-4 gap-y-3.5 justify-items-center content-start">
                    <AnimatePresence initial={false} mode="popLayout">
                      {feed.map((f) => (
                        <motion.div
                          key={f.key}
                          layout="position"
                          initial={{ opacity: 0, scale: 0.6 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.6 }}
                          transition={{
                            layout: { duration: 0.22, ease: EASE },
                            scale: { type: 'spring', stiffness: 420, damping: 22 },
                            opacity: { duration: 0.18 }
                          }}
                          className="relative w-[78px] h-[78px]"
                          title={f.nickname}
                        >
                          <img
                            src={safeAvatar(f.avatar, f.nickname)}
                            alt=""
                            className="w-full h-full rounded-full object-cover border-[3.5px] border-white shadow-[0_6px_16px_rgba(28,45,90,.22)]"
                          />
                          <span className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#18a058] border-[3px] border-white flex items-center justify-center shadow-sm">
                            <Check className="w-4 h-4 text-white" strokeWidth={3.5} />
                          </span>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                    {answerCount > feed.length && (
                      <div className="card w-[78px] h-[78px] rounded-full flex items-center justify-center text-[22px] font-extrabold text-[#1f3a8a] border-[3px] border-white">
                        +{answerCount - feed.length}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {isReveal && (
            <motion.div
              key={`r-${question?.id}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, y: -16 }}
              className="flex flex-col justify-center gap-[22px] h-full"
            >
              {/* Answer tiles with distribution — đồng bộ vị trí nửa trên như pha hỏi */}
              <div className="grid grid-cols-2 gap-[22px]">
                {(question?.options || []).map((opt, idx) => {
                  const o = OPTIONS[idx];
                  const isCorrect = idx === correctIdx;
                  const count = stats?.counts?.[idx] || 0;
                  const pct = stats?.totalAnswers > 0 ? Math.round((count / stats.totalAnswers) * 100) : 0;
                  return (
                    <motion.div key={idx} {...rise(0.2 + idx * 0.12)} className={isCorrect ? 'z-[2]' : ''}>
                      <div
                        className={`relative overflow-hidden rounded-[28px] h-[214px] px-7 py-6 box-border flex flex-col justify-between border transition-[transform,opacity,filter] duration-500 ${
                          isCorrect ? 'na-sheen na-win scale-[1.04] border-white' : 'border-white scale-[.95] opacity-55 saturate-[.6]'
                        }`}
                        style={{
                          color: NAVY,
                          background: `linear-gradient(135deg, #ffffff 0%, #ffffff 35%, ${o.tint} 100%)`,
                          '--win': o.bg,
                          '--win-glow': o.glow.replace(/[\d.]+\)$/, '.5)'),
                          '--sheen': 'rgba(255,255,255,.7)',
                          boxShadow: isCorrect
                            ? `0 0 0 4px #ffffff, 0 0 0 8px ${o.bg}, 0 22px 46px ${o.glow.replace(/[\d.]+\)$/, '.42)')}`
                            : `0 12px 28px ${o.glow}`
                        }}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="flex items-center gap-3 min-w-0">
                            <span className="w-[52px] h-[52px] rounded-[15px] flex items-center justify-center shrink-0" style={{ background: o.bg }}>
                              {isCorrect
                                ? <Check className="w-8 h-8 text-white" strokeWidth={3.2} />
                                : <o.Icon className="w-6 h-6 text-white fill-white" />}
                            </span>
                            <span className="font-extrabold truncate" style={{ fontSize: optionFontSize(opt, 34) }}>{opt}</span>
                          </span>
                          <span className={`num font-extrabold shrink-0 ${isCorrect ? 'text-[46px]' : 'text-[38px]'}`}>
                            <CountUp value={pct} delay={0.5} />%
                          </span>
                        </div>
                        <div className="flex flex-col gap-2.5">
                          <div className="h-3.5 rounded-full overflow-hidden bg-[#0f1b3d]/[.07]">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${pct}%` }}
                              transition={{ duration: 1.3, ease: EASE, delay: 0.5 }}
                              className="h-3.5 rounded-full"
                              style={{ background: o.bg }}
                            />
                          </div>
                          <span className="flex items-center justify-between text-[22px] font-semibold" style={{ color: MUTED }}>
                            <span>{count.toLocaleString('vi-VN')} lượt chọn</span>
                            {isCorrect && <span className="pill h-9 px-3 text-[19px] text-white" style={{ background: o.bg }}>Đúng</span>}
                          </span>
                        </div>
                        <span aria-hidden="true" className="absolute right-[18px] -bottom-[40px] text-[170px] font-extrabold leading-none opacity-[.12] pointer-events-none" style={{ color: o.bg }}>
                          {LETTERS[idx]}
                        </span>
                      </div>
                    </motion.div>
                  );
                })}
              </div>

              {/* Fastest correct */}
              {stats?.fastestCorrect?.length > 0 && (
                <motion.div {...rise(0.7)} className="card rounded-[30px] px-8 py-6 flex flex-col gap-3">
                  <span className="flex items-center gap-2.5 text-[24px] font-extrabold">
                    <span className="w-10 h-10 rounded-xl bg-[#fff2d6] flex items-center justify-center">
                      <Zap className="w-6 h-6 text-[#d48806] fill-[#f2a91a]" />
                    </span>
                    Trả lời đúng nhanh nhất
                  </span>
                  {stats.fastestCorrect.map((p, i) => (
                    <motion.div
                      key={p.userId}
                      initial={{ opacity: 0, x: 30 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.6, ease: EASE, delay: 0.85 + i * 0.12 }}
                      className={`flex items-center gap-4 py-2.5 ${i > 0 ? 'border-t border-[#eef1f6]' : ''}`}
                    >
                      <span className="num w-8 text-[24px] font-bold" style={{ color: MUTED }}>{i + 1}</span>
                      <Avatar src={p.avatar} name={p.nickname} size={56} />
                      <span className="flex-1 min-w-0 text-[26px] font-bold truncate">{p.nickname}</span>
                      {p.giftMultiplier > 1 && <span className="pill pill-amber h-9 px-3 text-[20px]">x{p.giftMultiplier}</span>}
                      <span className="pill pill-green h-10 px-3.5 text-[22px] num">+{p.points.toLocaleString('vi-VN')}</span>
                    </motion.div>
                  ))}
                </motion.div>
              )}
            </motion.div>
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
                    Chưa có ai ghi điểm — Comment A / B / C / D ngay!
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

              {/* Bảng chú giải chi tiết ngay dưới BXH (nằm hoàn toàn trong vùng an toàn trên khung chat) */}
              <GiftGuideCard
                likeTarget={likeTarget}
                medium={gameState?.giftMediumDiamonds ?? 10}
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
