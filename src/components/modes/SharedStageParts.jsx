import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, animate } from 'motion/react';
import { Check, Zap } from 'lucide-react';
import { DIFFICULTY_META, EASE, MUTED, NAVY, rise } from './modeTheme.js';

export function fallbackAvatar(name) {
  const ch = (String(name || 'U').trim()[0] || 'U').toUpperCase().replace(/[<>&"']/g, 'U');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" rx="48" fill="#7c3aed"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#fff" font-family="sans-serif" font-size="44" font-weight="800">${ch}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function safeAvatar(url, name) {
  const s = String(url || '').trim();
  return /^(https?:\/\/|data:image\/)/i.test(s) ? s : fallbackAvatar(name);
}

export function CountUp({ value, from = 0, delay = 0, duration = 1.2 }) {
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

export function Avatar({ src, name, size, ring = '#ffffff' }) {
  return (
    <img
      src={safeAvatar(src, name)}
      alt=""
      className="rounded-full object-cover shrink-0 shadow-[0_4px_12px_rgba(28,45,90,.18)]"
      style={{ width: size, height: size, border: `${size >= 110 ? 5 : 3}px solid ${ring}` }}
    />
  );
}

export function QuestionTimerRing({ sec, timerFrac, isUrgent, isTimeUp, accentColor = '#1f3a8a' }) {
  const RING_R = 88;
  const RING_C = 2 * Math.PI * RING_R;
  const ringColor = isUrgent || isTimeUp ? '#e5484d' : accentColor;
  return (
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
  );
}

export function AnswerFeedGrid({ feed = [], answerCount = 0 }) {
  return (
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
  );
}

export function QuestionPointsPill({ question }) {
  const pts = Number(question?.points) || 1000;
  const meta = DIFFICULTY_META[question?.difficulty] || DIFFICULTY_META.medium;
  return (
    <span className={`pill ${meta.pillClass} h-9 px-3 text-[19px] font-extrabold num shrink-0`}>
      {meta.label} · {pts.toLocaleString('vi-VN')}đ
    </span>
  );
}

export function FastestCorrectCard({ fastestCorrect = [], delay = 0.7 }) {
  if (!fastestCorrect?.length) return null;
  return (
    <motion.div {...rise(delay)} className="card rounded-[30px] px-8 py-6 flex flex-col gap-3">
      <span className="flex items-center gap-2.5 text-[24px] font-extrabold">
        <span className="w-10 h-10 rounded-xl bg-[#fff2d6] flex items-center justify-center">
          <Zap className="w-6 h-6 text-[#d48806] fill-[#f2a91a]" />
        </span>
        Trả lời đúng nhanh nhất
      </span>
      {fastestCorrect.map((p, i) => (
        <motion.div
          key={p.userId}
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6, ease: EASE, delay: delay + 0.15 + i * 0.12 }}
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
  );
}
