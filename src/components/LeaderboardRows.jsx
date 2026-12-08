import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowDown, ArrowUp, Crown, Flame, Shield } from 'lucide-react';
import { BLUE, EASE, MUTED, NAVY } from './modes/modeTheme.js';
import { Avatar, CountUp } from './modes/SharedStageParts.jsx';

const RANK_STYLE = [
  { bg: '#fff2d6', fg: '#995c00' },
  { bg: '#eef1f6', fg: '#4b5873' },
  { bg: '#fbe9dc', fg: '#9a4b14' }
];
const FIRST_H = 76;
const ROW_H = 62;
const HOLD_MS = 2200; // thời gian khán giả kịp nhìn thứ hạng cũ trước khi đổi chỗ

/**
 * Các hàng BXH: hiện thứ hạng + điểm cũ, rồi trượt về vị trí mới và chạy điểm.
 * Hàng được đặt tuyệt đối và chuyển bằng `y` (không dùng layout animation vì cả sân khấu bị scale).
 */
export function LeaderboardRows({ players }) {
  const [moved, setMoved] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setMoved(true), HOLD_MS);
    return () => clearTimeout(id);
  }, []);

  const oldRank = (p) => p.prevRank ?? p.rank;
  const order = moved ? players : [...players].sort((a, b) => oldRank(a) - oldRank(b));
  const slotOf = new Map(order.map((p, i) => [p.userId, i]));
  const hasBots = players.some((p) => p.isBot);

  return (
    <div className="relative" style={{ height: FIRST_H + Math.max(0, players.length - 1) * ROW_H }}>
      {/* Giữ nguyên thứ tự DOM, chỉ đổi toạ độ để mỗi hàng trượt từ chỗ cũ sang chỗ mới */}
      {players.map((p) => {
        const slot = slotOf.get(p.userId);
        const first = slot === 0;
        const rank = moved ? p.rank : oldRank(p);
        const climbed = oldRank(p) - p.rank;
        const rs = RANK_STYLE[rank - 1];
        const rising = moved && climbed > 0;
        return (
          <motion.div
            key={p.userId}
            initial={{ opacity: 0, x: 60, y: slot === 0 ? 0 : FIRST_H + (slot - 1) * ROW_H }}
            animate={{
              opacity: 1,
              x: 0,
              y: first ? 0 : FIRST_H + (slot - 1) * ROW_H,
              height: first ? FIRST_H : ROW_H,
              scale: rising ? [1, 1.035, 1] : 1
            }}
            transition={{
              opacity: { duration: 0.4, delay: moved ? 0 : 0.1 + slot * 0.05 },
              x: { duration: 0.5, ease: EASE, delay: moved ? 0 : 0.1 + slot * 0.05 },
              y: { type: 'spring', stiffness: 120, damping: 18 },
              height: { duration: 0.4, ease: EASE },
              scale: { duration: 0.9, ease: EASE }
            }}
            className={`absolute left-0 right-0 top-0 flex items-center gap-3 px-3.5 rounded-[16px] ${first ? '' : 'border-t border-[#eef1f6]'}`}
            style={{
              zIndex: rising ? 20 + climbed : 10,
              background: rising ? '#effaf3' : first ? '#f5f8ff' : hasBots && !p.isBot ? '#fffaf0' : '#ffffff'
            }}
          >
            <span
              className="num w-[42px] h-[42px] rounded-full flex items-center justify-center text-[21px] font-extrabold shrink-0"
              style={{ background: rs?.bg || 'transparent', color: rs?.fg || MUTED }}
            >
              {rank === 1 ? <Crown className="w-6 h-6 fill-[#f2a91a] text-[#d48806]" /> : rank}
            </span>
            <Avatar src={p.avatar} name={p.nickname} size={first ? 56 : 46} />
            <span className="flex items-center flex-1 min-w-0 gap-2">
              <span className={`font-extrabold truncate ${first ? 'text-[28px]' : 'text-[24px]'}`}>{p.nickname}</span>
              {moved && climbed !== 0 && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.4 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 18, delay: 0.5 }}
                  className={`pill h-7 px-2 gap-0.5 text-[17px] font-extrabold num shrink-0 ${climbed > 0 ? 'bg-[#18a058] text-white' : 'pill-red'}`}
                >
                  {climbed > 0 ? <ArrowUp className="w-4 h-4" strokeWidth={3.2} /> : <ArrowDown className="w-4 h-4" strokeWidth={3.2} />}
                  {Math.abs(climbed)}
                </motion.span>
              )}
              {moved && p.lastDelta > 0 && <span className="pill pill-green h-7 px-2.5 text-[17px] num shrink-0">+{p.lastDelta.toLocaleString('vi-VN')}</span>}
              {p.streak >= 2 && (
                <span className="pill pill-amber h-7 px-2.5 text-[17px] shrink-0"><Flame className="w-4 h-4 fill-[#f2a91a]" />{p.streak}</span>
              )}
              {p.streakShields > 0 && (
                <span className="pill pill-blue h-7 px-2 text-[17px] shrink-0"><Shield className="w-4 h-4" /></span>
              )}
            </span>
            <span className={`num font-extrabold shrink-0 ${first ? 'text-[34px]' : 'text-[28px]'}`} style={{ color: first ? BLUE : NAVY }}>
              <CountUp value={moved ? p.score : p.score - (p.lastDelta || 0)} from={p.score - (p.lastDelta || 0)} duration={1.2} />
            </span>
          </motion.div>
        );
      })}
    </div>
  );
}
