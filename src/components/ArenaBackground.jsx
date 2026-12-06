import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { STAGE_W, STAGE_H } from './StageFrame.jsx';
import { createPodiumGroup, updatePodiumGroup, updatePodiumAvatars, projectWorldToStage } from './podium3d.js';
import { buildWorld } from './arena/index.js';

const ARENA_PALETTES = {
  quiz: {
    clearBg: 0xeef2f9,
    ground: 0xe9eef6,
    road: 0xdbe2ee,
    plaza: 0xf3f6fb,
    stageTrim: 0x1f3a8a,
    stagePanels: [0xe5484d, 0x2f6fed, 0xf2a91a, 0x22a565],
    accentMats: [0x1f3a8a, 0x2f6fed, 0xf2a91a, 0x22a565, 0xd5dce8],
    cars: [0xe5484d, 0x2f6fed, 0xf2a91a, 0x22a565, 0xffffff, 0x8b5cf6],
    cssBg: '#eef2f9',
    cssFade: 'rgba(238,242,249,.3)'
  },
  word_scramble: {
    clearBg: 0xf1eef9,
    ground: 0xeeeaf8,
    road: 0xe3ddf0,
    plaza: 0xf6f4fc,
    stageTrim: 0x6d28d9,
    stagePanels: [0x7c3aed, 0x8b5cf6, 0x6366f1, 0xa78bfa],
    accentMats: [0x6d28d9, 0x7c3aed, 0x8b5cf6, 0xa5b4fc, 0xd5dce8],
    cars: [0x7c3aed, 0x8b5cf6, 0x6366f1, 0xa78bfa, 0xffffff, 0xc4b5fd],
    cssBg: '#f1eef9',
    cssFade: 'rgba(241,238,249,.35)'
  },
  vi_to_en: {
    clearBg: 0xeaf7f5,
    ground: 0xe3f4f1,
    road: 0xcfe8e3,
    plaza: 0xf4fbf9,
    stageTrim: 0x115e59,
    stagePanels: [0xf97316, 0x0d9488, 0x10b981, 0x0284c7],
    accentMats: [0x115e59, 0x0d9488, 0x10b981, 0xf97316, 0xd5dce8],
    cars: [0x0d9488, 0x10b981, 0xf97316, 0x0284c7, 0xffffff, 0x14b8a6],
    cssBg: '#eaf7f5',
    cssFade: 'rgba(234,247,245,.3)'
  },
  hidden_word: {
    clearBg: 0xfbf3ea,
    ground: 0xf7ecdf,
    road: 0xead8c3,
    plaza: 0xfef9f2,
    stageTrim: 0x9a3412,
    stagePanels: [0x1e293b, 0xea580c, 0xf59e0b, 0x1e293b],
    accentMats: [0x9a3412, 0xea580c, 0xf59e0b, 0x1e293b, 0xd5dce8],
    cars: [0xea580c, 0xf59e0b, 0x1e293b, 0xd97706, 0xffffff, 0xfbbf24],
    cssBg: '#fbf3ea',
    cssFade: 'rgba(251,243,234,.3)'
  }
};

/** Bộ sinh số ngẫu nhiên cố định để bố cục thành phố giống nhau mỗi lần tải */
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Nền 3D isometric sáng: sân khấu trung tâm, nhà xưởng trắng, cây xanh, đường,
 * 4 khối đáp án lơ lửng có đổ bóng mềm.
 * - variant: question | reveal | leaderboard | podium
 * - heat: 0..1 — vòng cảnh báo đỏ quanh sân khấu khi sắp hết giờ
 * - highlight: chỉ số đáp án đúng (khi reveal) — khối đó nhô lên, các khối khác thu nhỏ
 */
export function ArenaBackground({ variant = 'question', gameMode = 'quiz', heat = 0, highlight = -1, podiumPlayers = null, onPodiumAnchors }) {
  const hostRef = useRef(null);
  const live = useRef({ variant, gameMode, heat, highlight, podiumPlayers, onPodiumAnchors });
  live.current = { variant, gameMode, heat, highlight, podiumPlayers, onPodiumAnchors };
  const palette = ARENA_PALETTES[gameMode] || ARENA_PALETTES.quiz;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const pal = ARENA_PALETTES[gameMode] || ARENA_PALETTES.quiz;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch {
      return undefined; // Không có WebGL: giữ nền màu sáng bằng CSS
    }
    const syncPixelRatio = () => {
      const vw = window.visualViewport?.width || window.innerWidth || STAGE_W;
      const vh = window.visualViewport?.height || window.innerHeight || STAGE_H;
      const fitScale = Math.min(vw / STAGE_W, vh / STAGE_H);
      const ratio = Math.min(1.5, Math.max(window.devicePixelRatio || 1, Math.min(2160 / STAGE_H, fitScale)));
      renderer.setPixelRatio(ratio);
      renderer.setSize(STAGE_W, STAGE_H, false);
    };
    syncPixelRatio();
    window.addEventListener('resize', syncPixelRatio);
    renderer.setClearColor(pal.clearBg, 1);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const canvas = renderer.domElement;
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    host.appendChild(canvas);

    const disposables = [];
    const track = (obj) => { disposables.push(obj); return obj; };
    const rand = seeded(20261127);

    const scene = new THREE.Scene();

    // Camera isometric (orthographic); mục tiêu lệch xuống để sân khấu hiện ở phần trên màn hình
    const viewH = 44;
    const aspect = STAGE_W / STAGE_H;
    const cam = new THREE.OrthographicCamera((-viewH * aspect) / 2, (viewH * aspect) / 2, viewH / 2, -viewH / 2, 0.1, 400);
    const target = new THREE.Vector3(10.6, 1.6, 10.6); // tòa nhà nằm trong khoảng trống giữa ô KPI và thẻ câu hỏi

    // Ánh sáng mềm + bóng đổ
    const hemi = new THREE.HemisphereLight(0xffffff, 0xd6deec, 1.9);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffffff, 2.1);
    sun.position.set(8 - 28, 60, 8 + 36);
    sun.target.position.set(8, 0, 8);
    scene.add(sun.target);
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    sun.shadow.camera.left = -64;
    sun.shadow.camera.right = 64;
    sun.shadow.camera.top = 64;
    sun.shadow.camera.bottom = -64;
    sun.shadow.camera.far = 220;
    sun.shadow.bias = -0.0005;
    sun.shadow.radius = 6;
    scene.add(sun);

    const mat = (color, extra = {}) => track(new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...extra }));
    const box = (w, h, d, material, x, y, z) => {
      const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), material);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      scene.add(m);
      return m;
    };

    const world = buildWorld(gameMode, { scene, mat, box, track, rand, pal, hemi, sun });

    // Khối điêu khắc 3D trên mái sân khấu theo từng chế độ game
    const makeRoundedRectShape = (w, h, r) => {
      const sh = new THREE.Shape();
      const hw = w / 2;
      const hh = h / 2;
      sh.moveTo(-hw + r, -hh);
      sh.lineTo(hw - r, -hh);
      sh.quadraticCurveTo(hw, -hh, hw, -hh + r);
      sh.lineTo(hw, hh - r);
      sh.quadraticCurveTo(hw, hh, hw - r, hh);
      sh.lineTo(-hw + r, hh);
      sh.quadraticCurveTo(-hw, hh, -hw, hh - r);
      sh.lineTo(-hw, -hh + r);
      sh.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
      return sh;
    };

    const answerShape = (i) => {
      const sh = new THREE.Shape();
      if (i === 0) {
        sh.moveTo(0, 0.78); sh.lineTo(0.72, -0.5); sh.lineTo(-0.72, -0.5); sh.closePath();
      } else if (i === 1) {
        sh.moveTo(0, 0.78); sh.lineTo(0.62, 0); sh.lineTo(0, -0.78); sh.lineTo(-0.62, 0); sh.closePath();
      } else if (i === 2) {
        sh.absarc(0, 0, 0.62, 0, Math.PI * 2, false);
      } else {
        sh.moveTo(-0.58, -0.58); sh.lineTo(0.58, -0.58); sh.lineTo(0.58, 0.58); sh.lineTo(-0.58, 0.58); sh.closePath();
      }
      const g = new THREE.ExtrudeGeometry(sh, {
        depth: 0.42, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 3, curveSegments: 32
      });
      g.center();
      return track(g);
    };

    const buildRoofSculpture = (i, color) => {
      if (gameMode === 'word_scramble') {
        const g = new THREE.ExtrudeGeometry(makeRoundedRectShape(1.18, 1.18, 0.22), {
          depth: 0.38, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 3
        });
        g.center();
        const m = new THREE.Mesh(track(g), mat(color, { roughness: 0.42 }));
        m.castShadow = true;
        return m;
      }
      if (gameMode === 'vi_to_en') {
        if (i === 1 || i === 2) {
          const ringGeo = track(new THREE.TorusGeometry(0.52, 0.15, 16, 36));
          const m = new THREE.Mesh(ringGeo, mat(color, { roughness: 0.35 }));
          m.castShadow = true;
          return m;
        }
        const g = new THREE.ExtrudeGeometry(makeRoundedRectShape(1.36, 1.05, 0.26), {
          depth: 0.34, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.05, bevelSegments: 3
        });
        g.center();
        const m = new THREE.Mesh(track(g), mat(color, { roughness: 0.45 }));
        m.castShadow = true;
        return m;
      }
      if (gameMode === 'hidden_word') {
        const group = new THREE.Group();
        const slabGeo = track(new THREE.ExtrudeGeometry(makeRoundedRectShape(1.06, 1.38, 0.2), {
          depth: 0.26, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 3
        }));
        slabGeo.center();
        const front = new THREE.Mesh(slabGeo, mat(color, { roughness: 0.45 }));
        front.castShadow = true;
        const badgeGeo = track(new THREE.BoxGeometry(0.42, 0.42, 0.08));
        const badge = new THREE.Mesh(badgeGeo, mat(0xfef08a, { roughness: 0.3 }));
        badge.position.set(0, 0, 0.2);
        group.add(front, badge);
        return group;
      }
      const m = new THREE.Mesh(answerShape(i), mat(color, { roughness: 0.5 }));
      m.castShadow = true;
      return m;
    };

    const CUBE_Y = 4.7;
    const cubes = pal.stagePanels.map((c, i) => {
      const m = buildRoofSculpture(i, c);
      m.position.set(-3.3 + i * 2.2, CUBE_Y, 0);
      m.userData = { baseX: -3.3 + i * 2.2, phase: i * 0.8, scale: 1 };
      scene.add(m);
      return m;
    });

    // Vòng cảnh báo khi sắp hết giờ
    const ringMat = track(new THREE.MeshBasicMaterial({ color: 0xe5484d, transparent: true, opacity: 0, depthWrite: false }));
    const ring = new THREE.Mesh(track(new THREE.RingGeometry(8.4, 8.9, 72)), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    scene.add(ring);

    const podium = createPodiumGroup({ track, mat });
    scene.add(podium.group);

    // Confetti cho màn vinh danh
    const confettiGeo = track(new THREE.PlaneGeometry(0.3, 0.18));
    const confettiCols = [...pal.stagePanels, pal.stageTrim, 0xffffff];
    const confetti = [];
    for (let i = 0; i < 180; i++) {
      const m = new THREE.Mesh(confettiGeo, track(new THREE.MeshBasicMaterial({ color: confettiCols[i % confettiCols.length], side: THREE.DoubleSide })));
      m.position.set((rand() - 0.5) * 22, 2 + rand() * 18, (rand() - 0.5) * 22);
      m.userData = { vy: 0.03 + rand() * 0.04, rx: rand() * 0.12, ry: rand() * 0.12 };
      m.visible = false;
      scene.add(m);
      confetti.push(m);
    }

    const clock = new THREE.Clock();
    let heatNow = 0;
    let raf = 0;
    let podiumStart = null;
    let camViewH = viewH;
    let camBaseAng = Math.PI / 4;
    let camElev = 49;
    const camTarget = target.clone();
    const goalTarget = new THREE.Vector3();
    let lastAnchors = null;

    const loop = () => {
      const t = clock.getElapsedTime();
      const { variant: v, heat: h, highlight: hi, podiumPlayers: pp, onPodiumAnchors: reportAnchors } = live.current;
      const isPodium = v === 'podium';
      if (isPodium) updatePodiumAvatars(podium, pp);
      if (isPodium && podiumStart === null) podiumStart = t;
      else if (!isPodium) {
        podiumStart = null;
        lastAnchors = null;
      }

      heatNow += ((Number(h) || 0) - heatNow) * 0.08;
      const dt = Math.min(0.05, t - (loop.last ?? t));
      loop.last = t;
      world.update(t, dt);

      // Chuyển mượt góc camera khi vào pha vinh danh 3D
      goalTarget.set(isPodium ? 0 : 10.6, isPodium ? 5.1 : 1.6, isPodium ? 0 : 10.6);
      camTarget.lerp(goalTarget, 0.08);
      const wantViewH = isPodium ? 22 : viewH;
      if (Math.abs(wantViewH - camViewH) > 0.005) {
        camViewH += (wantViewH - camViewH) * 0.08;
        cam.left = (-camViewH * aspect) / 2;
        cam.right = (camViewH * aspect) / 2;
        cam.top = camViewH / 2;
        cam.bottom = -camViewH / 2;
        cam.updateProjectionMatrix();
      }
      camBaseAng += ((isPodium ? 0.22 : Math.PI / 4) - camBaseAng) * 0.08;
      camElev += ((isPodium ? 21 : 49) - camElev) * 0.08;

      const ang = camBaseAng + Math.sin(t * (isPodium ? 0.35 : 0.12)) * (isPodium ? 0.05 : 0.1);
      cam.position.set(camTarget.x + Math.sin(ang) * 60, camTarget.y + camElev, camTarget.z + Math.cos(ang) * 60);
      cam.lookAt(camTarget);
      cam.updateMatrixWorld();

      const showHighlight = v === 'reveal' && hi >= 0;
      cubes.forEach((m, i) => {
        const u = m.userData;
        const want = isPodium ? 0 : (showHighlight ? (i === hi ? 1.7 : 0.6) : 1);
        u.scale += (want - u.scale) * 0.08;
        m.visible = u.scale > 0.02;
        if (!m.visible) return;
        m.scale.setScalar(u.scale);
        const speed = 1 + heatNow * 2.5;
        m.position.y = CUBE_Y + (showHighlight && i === hi ? 1 : 0) + Math.sin(t * 1.2 * speed + u.phase) * 0.2;
        if (gameMode === 'hidden_word') {
          m.rotation.y = Math.PI / 4 + t * 0.55 + u.phase;
          m.rotation.z = Math.sin(t * 0.8 + u.phase) * 0.1;
        } else if (gameMode === 'word_scramble') {
          m.rotation.y = Math.PI / 4 + Math.sin(t * 0.7 + u.phase) * 0.55;
          m.rotation.z = (i % 2 === 0 ? 0.18 : -0.18) + Math.sin(t * 1.1 + u.phase) * 0.14;
        } else if (gameMode === 'vi_to_en') {
          m.rotation.y = Math.PI / 4 + (i === 1 || i === 2 ? t * 0.9 : Math.sin(t * 0.6 + u.phase) * 0.5);
          m.rotation.x = Math.sin(t * 0.6 + u.phase) * 0.15;
        } else {
          // Quay chậm qua lại quanh hướng camera để luôn nhìn rõ mặt hình
          m.rotation.y = Math.PI / 4 + Math.sin(t * 0.6 + u.phase) * 0.6;
          m.rotation.x = Math.sin(t * 0.5 + u.phase) * 0.12;
        }
      });

      updatePodiumGroup(podium, podiumStart === null ? 0 : t - podiumStart, isPodium);

      if (isPodium && reportAnchors) {
        const projected = podium.anchors.map((a) => projectWorldToStage(a, cam, STAGE_W, STAGE_H));
        const moved = !lastAnchors || projected.some((p, idx) => (
          Math.abs(p.x - lastAnchors[idx].x) >= 0.5 || Math.abs(p.y - lastAnchors[idx].y) >= 0.5
        ));
        if (moved) {
          lastAnchors = projected;
          reportAnchors(projected);
        }
      }

      ringMat.opacity = isPodium ? 0 : heatNow * (0.55 + Math.sin(t * 8) * 0.25);
      ring.scale.setScalar(1 + Math.sin(t * 8) * 0.02 * heatNow);

      const showConfetti = isPodium;
      for (const m of confetti) {
        m.visible = showConfetti;
        if (!showConfetti) continue;
        const u = m.userData;
        m.position.y -= u.vy;
        m.rotation.x += u.rx;
        m.rotation.y += u.ry;
        if (m.position.y < 0.1) m.position.y = 20;
      }

      renderer.render(scene, cam);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      window.removeEventListener('resize', syncPixelRatio);
      cancelAnimationFrame(raf);
      disposables.forEach((d) => d.dispose?.());
      renderer.dispose();
      canvas.remove();
    };
  }, [gameMode]);

  return (
    <div ref={hostRef} aria-hidden="true" className="absolute inset-0 z-0" style={{ backgroundColor: palette.cssBg }}>
      {/* Làm dịu nền phía dưới để thẻ nội dung luôn dễ đọc */}
      <div
        className="absolute inset-0 pointer-events-none z-[1]"
        style={{ background: `linear-gradient(180deg, rgba(255,255,255,0) 60%, ${palette.cssFade} 100%)` }}
      />
    </div>
  );
}
