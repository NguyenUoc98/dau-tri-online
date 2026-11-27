import React, { useEffect, useState } from 'react';

export const STAGE_W = 1080;
export const STAGE_H = 1920;

/** Khung 1080x1920 cố định tự co giãn vừa cửa sổ (theo mô hình ve-tranh-duong-pho) */
export function StageFrame({ children }) {
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const fit = () => {
      setScale(Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H));
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  return (
    <div className="w-screen h-screen flex items-center justify-center bg-[#07040f] overflow-hidden">
      <div
        style={{ width: STAGE_W * scale, height: STAGE_H * scale }}
        className="relative overflow-hidden shadow-[0_0_80px_rgba(0,0,0,0.8)]"
      >
        <div
          className="stage-bg absolute left-0 top-0 select-none overflow-hidden"
          style={{
            width: STAGE_W,
            height: STAGE_H,
            transform: `scale(${scale})`,
            transformOrigin: 'top left'
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
