import React, { useEffect, useState } from 'react';

export const STAGE_W = 1080;
export const STAGE_H = 1920;

/** Khung 1080x1920 cố định tự co giãn vừa cửa sổ (theo mô hình ve-tranh-duong-pho) */
export function StageFrame({ children }) {
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const fit = () => {
      const vw = window.visualViewport?.width || window.innerWidth;
      const vh = window.visualViewport?.height || window.innerHeight;
      setScale(Math.min(vw / STAGE_W, vh / STAGE_H));
    };
    fit();
    window.addEventListener('resize', fit);
    window.addEventListener('orientationchange', fit);
    window.visualViewport?.addEventListener('resize', fit);
    return () => {
      window.removeEventListener('resize', fit);
      window.removeEventListener('orientationchange', fit);
      window.visualViewport?.removeEventListener('resize', fit);
    };
  }, []);

  return (
    <div className="w-[100dvw] h-[100dvh] flex items-center justify-center bg-[#eef2f9] overflow-hidden">
      <div
        style={{ width: STAGE_W * scale, height: STAGE_H * scale }}
        className="relative overflow-hidden shadow-[0_0_48px_rgba(28,45,90,0.12)]"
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
