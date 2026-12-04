import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, animate, useMotionValue, useTransform, useMotionTemplate } from 'motion/react';
import { Sparkles } from 'lucide-react';

const SLICE_COLORS = ['#e5484d', '#2f6fed', '#f2a91a', '#22a565', '#8b5cf6', '#0ea5b7', '#f97316', '#e0569b'];
const NAVY = '#0f1b3d';
const MUTED = '#5b6680';

const FACE_H = 132; // chiều cao một ô trên trục quay
const FACE_W = 700;
const WIN_H = 430; // cửa sổ hiện ~3 ô

function shortLabel(text, max = 20) {
  const s = String(text || '');
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v + amt)));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

function Bulbs({ count, fast, offset = 0 }) {
  return (
    <div className="flex justify-between px-6">
      {Array.from({ length: count }).map((_, i) => (
        <span
          key={i}
          className="w-[14px] h-[14px] rounded-full"
          style={{
            background: SLICE_COLORS[(i + offset) % 4],
            boxShadow: `0 0 0 4px #ffffff, 0 4px 10px ${SLICE_COLORS[(i + offset) % 4]}66`,
            animation: `slotBulb ${fast ? 0.32 : 0.9}s steps(1) infinite`,
            animationDelay: `${((i + offset) % 2) * (fast ? 0.16 : 0.45)}s`
          }}
        />
      ))}
    </div>
  );
}

/**
 * Máy quay chủ đề kiểu slot dọc (trống 3D quay theo trục X).
 * Server quyết định kết quả (spin.selectedIndex); client chỉ quay sao cho
 * ô được chọn dừng đúng giữa khung.
 */
export function SpinWheel({ spin, remainingMs, qNum, qTotal, onTick, onLand }) {
  const cats = spin?.categories?.length ? spin.categories : [spin?.category || '—'];
  const n = cats.length;
  const sel = Math.max(0, Math.min(n - 1, spin?.selectedIndex ?? 0));

  // Lặp danh sách để trống đủ tròn (≥16 mặt)
  const faces = useMemo(() => {
    const k = Math.max(1, Math.ceil(16 / n));
    return Array.from({ length: n * k }, (_, i) => i % n);
  }, [n]);
  const F = faces.length;
  const step = 360 / F;
  const radius = FACE_H / (2 * Math.tan(Math.PI / F));

  const rot = useMotionValue(0);
  const blur = useMotionValue(0);
  const drumTransform = useTransform(rot, (v) => `translateZ(${-radius}px) rotateX(${v}deg)`);
  const faceFilter = useMotionTemplate`blur(${blur}px)`;

  const [landed, setLanded] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [started, setStarted] = useState(false);
  const startMs = useRef(remainingMs);
  const cb = useRef({ onTick, onLand });
  cb.current = { onTick, onLand };

  useEffect(() => {
    // Dừng trước khi hết pha ~1.6s để kịp hiện kết quả
    const total = Math.max(900, Math.min(5600, (startMs.current || 4000) - 1600));
    const lead = 1.05; // hiện máy ~1s, kéo cần gạt rồi mới quay
    const pullAt = 0.75;
    const spinSec = Math.max(0.6, total / 1000 - lead);
    const turns = spinSec > 2.4 ? 5 : 2;
    // Chọn một mặt mang chủ đề được chọn
    const faceIdx = sel + n * Math.floor(Math.random() * (F / n));
    const target = turns * 360 + faceIdx * step;
    let lastIdx = 0;
    let lastTickAt = 0;
    const pullT = setTimeout(() => setPulling(true), pullAt * 1000);
    const startT = setTimeout(() => setStarted(true), lead * 1000);
    const leverT = setTimeout(() => setPulling(false), pullAt * 1000 + 700);
    const controls = animate(rot, [0, target + step * 0.28, target], {
      duration: spinSec,
      delay: lead,
      times: [0, 0.92, 1],
      ease: [[0.3, 0.05, 0.1, 1], 'easeInOut'],
      onUpdate: (v) => {
        blur.set(Math.min(3.2, Math.abs(rot.getVelocity()) / 700));
        const idx = Math.floor((v + step / 2) / step);
        const now = performance.now();
        if (idx !== lastIdx && now - lastTickAt > 45) {
          lastTickAt = now;
          cb.current.onTick?.();
        }
        lastIdx = idx;
      },
      onComplete: () => {
        blur.set(0);
        setLanded(true);
        cb.current.onLand?.();
      }
    });
    return () => {
      controls.stop();
      clearTimeout(leverT);
      clearTimeout(pullT);
      clearTimeout(startT);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const selColor = SLICE_COLORS[sel % SLICE_COLORS.length];

  return (
    <div className="flex-1 flex flex-col items-center justify-center gap-6 min-h-0" style={{ color: NAVY }}>
      <style>{`@keyframes slotBulb{0%{opacity:1}50%{opacity:.3}}`}</style>

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
        className="card rounded-[26px] px-8 py-5 flex items-center gap-4"
      >
        <span className="w-14 h-14 rounded-2xl flex items-center justify-center bg-[#1f3a8a]">
          <Sparkles className="w-7 h-7 text-white" />
        </span>
        <span className="flex flex-col">
          <span className="text-[38px] font-extrabold leading-tight">Quay chủ đề</span>
          <span className="text-[22px] font-semibold" style={{ color: MUTED }}>Chọn chủ đề cho câu {qNum}/{qTotal}</span>
        </span>
      </motion.div>

      {/* Máy slot */}
      <motion.div
        initial={{ opacity: 0, scale: 0.85, y: 30 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }}
        className="relative"
      >
        <div className="card relative rounded-[40px] p-3">
          <div className="rounded-[30px] pt-6 pb-7">
            <Bulbs count={13} fast={landed} />

            {/* Biển tiêu đề */}
            <div className="flex justify-center my-4">
              <span className={`pill ${landed ? 'pill-green' : 'pill-blue'} px-6 py-2 text-[24px] font-extrabold`}>
                {landed ? 'Đã chọn chủ đề' : started ? 'Đang quay…' : 'Chuẩn bị quay…'}
              </span>
            </div>

            {/* Cửa sổ trống quay */}
            <div className="relative mx-7 rounded-[24px] overflow-hidden" style={{ height: WIN_H, width: FACE_W + 40, background: '#eef2f9', boxShadow: 'inset 0 0 0 1px #dfe5f0, inset 0 10px 30px rgba(28,45,90,.12)' }}>
              <div className="absolute inset-0" style={{ perspective: 1100, perspectiveOrigin: '50% 50%' }}>
                <motion.div
                  className="absolute left-5"
                  style={{
                    top: (WIN_H - FACE_H) / 2,
                    width: FACE_W,
                    height: FACE_H,
                    transformStyle: 'preserve-3d',
                    transform: drumTransform
                  }}
                >
                  {faces.map((ci, i) => {
                    const color = SLICE_COLORS[ci % SLICE_COLORS.length];
                    return (
                      <motion.div
                        key={i}
                        className="absolute inset-0 flex items-center justify-center rounded-[14px]"
                        style={{
                          transform: `rotateX(${-i * step}deg) translateZ(${radius}px)`,
                          backfaceVisibility: 'hidden',
                          WebkitBackfaceVisibility: 'hidden',
                          background: `linear-gradient(135deg, ${shade(color, 30)} 0%, ${color} 60%, ${shade(color, -20)} 100%)`,
                          boxShadow: 'inset 0 2px 0 rgba(255,255,255,.3)',
                          filter: faceFilter
                        }}
                      >
                        <span className="text-white font-black text-[50px] leading-none" style={{ textShadow: '0 4px 0 rgba(0,0,0,.25)' }}>
                          {shortLabel(cats[ci])}
                        </span>
                      </motion.div>
                    );
                  })}
                </motion.div>
              </div>

              {/* Bóng cong của trống */}
              <div
                className="absolute inset-0 pointer-events-none"
                style={{ background: 'linear-gradient(180deg, rgba(238,242,249,.97) 0%, rgba(238,242,249,.55) 26%, rgba(255,255,255,0) 50%, rgba(238,242,249,.55) 74%, rgba(238,242,249,.97) 100%)' }}
              />

              {/* Khung trúng giữa */}
              <motion.div
                className="absolute left-2 right-2 rounded-[18px] pointer-events-none"
                style={{ top: (WIN_H - FACE_H) / 2 - 8, height: FACE_H + 16, border: `5px solid ${landed ? selColor : NAVY}`, transition: 'border-color .3s' }}
                animate={
                  landed
                    ? { boxShadow: ['0 0 0 4px #ffffff, 0 0 0px rgba(0,0,0,0)', `0 0 0 4px #ffffff, 0 0 44px 8px ${selColor}`] }
                    : { boxShadow: '0 0 0 4px #ffffff, 0 10px 24px rgba(15,27,61,.18)' }
                }
                transition={landed ? { duration: 0.9, repeat: Infinity, repeatType: 'reverse' } : { duration: 0.3 }}
              />
              {/* Kim hai bên */}
              {['left', 'right'].map((side) => (
                <svg
                  key={side}
                  className="absolute top-1/2"
                  style={{ [side]: -2, transform: `translateY(-50%) ${side === 'right' ? 'scaleX(-1)' : ''}` }}
                  width="34" height="56" viewBox="0 0 34 56" aria-hidden="true"
                >
                  <path d="M0 0 L34 28 L0 56 Z" fill={NAVY} stroke="#ffffff" strokeWidth="3" />
                </svg>
              ))}
            </div>

            <div className="mt-5">
              <Bulbs count={13} fast={landed} offset={1} />
            </div>
          </div>
        </div>

        {/* Cần gạt */}
        <div className="absolute top-[150px] -right-[58px] w-[60px] h-[260px] flex justify-center" aria-hidden="true">
          <div className="absolute bottom-0 w-[46px] h-[70px] rounded-[14px]" style={{ background: '#ffffff', border: '1px solid #e4e9f2', boxShadow: '0 10px 24px rgba(28,45,90,.15)' }} />
          <motion.div
            className="absolute bottom-[40px] w-[14px] rounded-full"
            style={{ height: 190, background: 'linear-gradient(90deg,#c3cbdb,#f4f6fa,#c3cbdb)' }}
            animate={{ height: pulling ? [190, 50, 190] : 190 }}
            transition={{ duration: 0.6, times: [0, 0.45, 1], ease: 'easeInOut' }}
          >
            <span
              className="absolute -top-[30px] left-1/2 -translate-x-1/2 w-[52px] h-[52px] rounded-full"
              style={{ background: 'radial-gradient(circle at 35% 30%, #6f8fff, #2f6fed 50%, #1f3a8a)', boxShadow: '0 0 0 4px #ffffff, 0 8px 16px rgba(28,45,90,.3)' }}
            />
          </motion.div>
        </div>
      </motion.div>
    </div>
  );
}
