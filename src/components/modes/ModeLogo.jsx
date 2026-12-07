import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRightLeft, Sparkles } from 'lucide-react';
import { QUIZ_LETTERS, QUIZ_OPTIONS } from './QuizView.jsx';

const MIXED_SEQUENCE = ['quiz', 'word_scramble', 'vi_to_en', 'hidden_word'];

const SCRAMBLE_TILES = [
  { char: 'G', bg: '#7c3aed', ink: '#5b21b6', rot: -6 },
  { char: 'H', bg: '#d946ef', ink: '#a21caf', rot: 5 },
  { char: 'É', bg: '#6366f1', ink: '#4338ca', rot: 4 },
  { char: 'P', bg: '#f59e0b', ink: '#b45309', rot: -5 }
];

const HIDDEN_TILES = [
  { char: '?', revealed: false, bg: '#1e293b', ink: '#0f172a', fg: '#fbbf24' },
  { char: 'Ô', revealed: true, bg: '#ea580c', ink: '#9a3412', fg: '#ffffff' },
  { char: 'C', revealed: true, bg: '#f59e0b', ink: '#b45309', fg: '#ffffff' },
  { char: '?', revealed: false, bg: '#1e293b', ink: '#0f172a', fg: '#fbbf24' }
];

/** Logo hoạt hình riêng cho từng chế độ game (dùng ở Sảnh chờ, IDLE, Nghỉ giữa trận) */
export function ModeLogo({ gameMode = 'quiz', size = 'md' }) {
  const [seqIdx, setSeqIdx] = useState(0);
  useEffect(() => {
    if (gameMode !== 'mixed') return undefined;
    const id = setInterval(() => setSeqIdx((i) => (i + 1) % MIXED_SEQUENCE.length), 3200);
    return () => clearInterval(id);
  }, [gameMode]);

  const isSm = size === 'sm';
  const tileDim = isSm ? 'w-[34px] h-[34px] rounded-[10px] text-[17px]' : 'w-[62px] h-[62px] rounded-[18px] text-[28px]';
  const gapCls = isSm ? 'gap-1.5' : 'gap-2.5';
  const shadowOffset = isSm ? 3 : 6;

  if (gameMode === 'mixed') {
    const activeSubMode = MIXED_SEQUENCE[seqIdx];
    return (
      <AnimatePresence mode="wait">
        <motion.div
          key={`mixed-logo-${activeSubMode}`}
          initial={{ opacity: 0, scale: 0.88, y: 6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.88, y: -6 }}
          transition={{ duration: 0.35 }}
          className="shrink-0"
        >
          <ModeLogo gameMode={activeSubMode} size={size} />
        </motion.div>
      </AnimatePresence>
    );
  }

  if (gameMode === 'word_scramble') {
    return (
      <div className={`grid grid-cols-2 ${gapCls} shrink-0`} aria-label="Logo Sắp xếp từ">
        {SCRAMBLE_TILES.map((t, idx) => (
          <motion.div
            key={t.char + idx}
            animate={isSm ? undefined : { y: [0, idx % 2 === 0 ? -5 : 5, 0], rotate: [t.rot, -t.rot, t.rot] }}
            transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut', delay: idx * 0.18 }}
            className={`${tileDim} flex items-center justify-center font-black text-white select-none`}
            style={{ background: t.bg, boxShadow: `0 ${shadowOffset}px 0 ${t.ink}` }}
          >
            {t.char}
          </motion.div>
        ))}
      </div>
    );
  }

  if (gameMode === 'vi_to_en') {
    if (isSm) {
      return (
        <div className="flex items-center gap-1.5 shrink-0" aria-label="Logo Dịch Việt Anh">
          <span className="h-[36px] px-2.5 rounded-[10px] bg-[#f97316] text-white font-black text-[15px] flex items-center justify-center shadow-[0_3px_0_#c2410c]">
            VI
          </span>
          <ArrowRightLeft className="w-4 h-4 text-[#0d9488]" strokeWidth={3} />
          <span className="h-[36px] px-2.5 rounded-[10px] bg-[#0d9488] text-white font-black text-[15px] flex items-center justify-center shadow-[0_3px_0_#115e59]">
            EN
          </span>
        </div>
      );
    }
    return (
      <div className="relative flex items-center gap-2 shrink-0 pr-1" aria-label="Logo Dịch Việt Anh">
        <motion.div
          animate={{ y: [0, -6, 0], rotate: [-4, -1, -4] }}
          transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
          className="w-[66px] h-[76px] rounded-[20px] bg-[#f97316] text-white flex flex-col items-center justify-center shadow-md"
          style={{ boxShadow: '0 6px 0 #c2410c' }}
        >
          <span className="text-[12px] font-bold uppercase opacity-85">Tiếng</span>
          <span className="text-[28px] font-black leading-none">VI</span>
        </motion.div>
        <motion.div
          animate={{ scale: [1, 1.14, 1] }}
          transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
          className="w-10 h-10 rounded-full bg-white border-2 border-[#5eead4] text-[#0d9488] flex items-center justify-center shadow-md -mx-3 z-10"
        >
          <ArrowRightLeft className="w-5 h-5" strokeWidth={2.8} />
        </motion.div>
        <motion.div
          animate={{ y: [0, 6, 0], rotate: [4, 1, 4] }}
          transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut', delay: 0.35 }}
          className="w-[66px] h-[76px] rounded-[20px] bg-[#0d9488] text-white flex flex-col items-center justify-center shadow-md"
          style={{ boxShadow: '0 6px 0 #115e59' }}
        >
          <span className="text-[12px] font-bold uppercase opacity-85">English</span>
          <span className="text-[28px] font-black leading-none">EN</span>
        </motion.div>
      </div>
    );
  }

  if (gameMode === 'hidden_word') {
    return (
      <div className={`grid grid-cols-2 ${gapCls} shrink-0`} aria-label="Logo Lật ô chữ">
        {HIDDEN_TILES.map((t, idx) => (
          <motion.div
            key={idx}
            animate={isSm ? undefined : {
              y: [0, idx % 2 === 0 ? -4 : 4, 0],
              scale: t.revealed ? [1, 1.06, 1] : 1
            }}
            transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut', delay: idx * 0.22 }}
            className={`${tileDim} relative flex items-center justify-center font-black select-none border-2 ${
              t.revealed ? 'border-[#fde68a]' : 'border-[#334155]'
            }`}
            style={{ background: t.bg, color: t.fg, boxShadow: `0 ${shadowOffset}px 0 ${t.ink}` }}
          >
            {t.char}
            {!isSm && t.revealed && idx === 1 && (
              <Sparkles className="w-3.5 h-3.5 text-[#fef08a] absolute top-1 right-1" />
            )}
          </motion.div>
        ))}
      </div>
    );
  }

  return (
    <div className={`grid grid-cols-2 ${gapCls} shrink-0`} aria-label="Logo Trắc nghiệm">
      {QUIZ_OPTIONS.map((opt, idx) => {
        const Icon = opt.Icon;
        return (
          <motion.div
            key={QUIZ_LETTERS[idx]}
            animate={isSm ? undefined : { y: [0, idx % 2 === 0 ? -6 : 6, 0] }}
            transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut', delay: idx * 0.2 }}
            className={`${tileDim} flex items-center justify-center shadow-md`}
            style={{ background: opt.bg, boxShadow: `0 ${shadowOffset}px 0 ${opt.ink}` }}
          >
            <Icon className={`${isSm ? 'w-4 h-4' : 'w-7 h-7'} text-white fill-white`} />
          </motion.div>
        );
      })}
    </div>
  );
}

/** Minh họa nhỏ cho thẻ Bình luận trong Sảnh chờ theo từng chế độ */
export function LobbyCommentVisual({ gameMode = 'quiz' }) {
  if (gameMode === 'mixed') {
    return (
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="h-8 px-2.5 rounded-[9px] bg-[#2f6fed] text-white text-[14px] font-black flex items-center justify-center">A–D</span>
        <span className="h-8 px-2.5 rounded-[9px] bg-[#7c3aed] text-white text-[14px] font-black flex items-center justify-center">Ghép</span>
        <span className="h-8 px-2.5 rounded-[9px] bg-[#0d9488] text-white text-[14px] font-black flex items-center justify-center">EN</span>
        <span className="h-8 px-2.5 rounded-[9px] bg-[#ea580c] text-white text-[14px] font-black flex items-center justify-center">Ô chữ</span>
      </div>
    );
  }

  if (gameMode === 'word_scramble') {
    return (
      <div className="flex items-center gap-1.5">
        {['G', 'H', 'É', 'P'].map((ch, i) => (
          <span
            key={ch + i}
            className="w-9 h-9 rounded-[10px] bg-[#7c3aed] text-white text-[19px] font-black flex items-center justify-center shadow-[0_3px_0_#5b21b6]"
          >
            {ch}
          </span>
        ))}
      </div>
    );
  }

  if (gameMode === 'vi_to_en') {
    return (
      <div className="flex items-center gap-2">
        <span className="h-9 px-3 rounded-[10px] bg-[#f97316] text-white text-[18px] font-black flex items-center justify-center shadow-[0_3px_0_#c2410c]">
          VI
        </span>
        <ArrowRightLeft className="w-5 h-5 text-[#0d9488]" strokeWidth={3} />
        <span className="h-9 px-3 rounded-[10px] bg-[#0d9488] text-white text-[18px] font-black flex items-center justify-center shadow-[0_3px_0_#115e59]">
          EN
        </span>
      </div>
    );
  }

  if (gameMode === 'hidden_word') {
    return (
      <div className="flex items-center gap-1.5">
        {[
          { ch: '?', open: false },
          { ch: 'Ô', open: true },
          { ch: '?', open: false },
          { ch: '?', open: false }
        ].map((item, i) => (
          <span
            key={i}
            className="w-9 h-9 rounded-[10px] text-[19px] font-black flex items-center justify-center"
            style={item.open
              ? { background: '#ea580c', color: '#ffffff', boxShadow: '0 3px 0 #9a3412' }
              : { background: '#1e293b', color: '#fbbf24', boxShadow: '0 3px 0 #0f172a' }}
          >
            {item.ch}
          </span>
        ))}
      </div>
    );
  }

  return (
    <div className="flex gap-1.5">
      {QUIZ_LETTERS.map((l, i) => (
        <span
          key={l}
          className="w-9 h-9 rounded-[10px] flex items-center justify-center text-white text-[20px] font-black"
          style={{ background: QUIZ_OPTIONS[i].bg }}
        >
          {l}
        </span>
      ))}
    </div>
  );
}
