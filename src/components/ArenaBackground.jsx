import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { STAGE_W, STAGE_H } from './StageFrame.jsx';
import { createPodiumGroup, updatePodiumGroup, updatePodiumAvatars, projectWorldToStage } from './podium3d.js';
import { computeCarTransform } from './carMotion.js';

const ANSWER_COLORS = [0xe5484d, 0x2f6fed, 0xf2a91a, 0x22a565];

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
export function ArenaBackground({ variant = 'question', heat = 0, highlight = -1, podiumPlayers = null, onPodiumAnchors }) {
  const hostRef = useRef(null);
  const live = useRef({ variant, heat, highlight, podiumPlayers, onPodiumAnchors });
  live.current = { variant, heat, highlight, podiumPlayers, onPodiumAnchors };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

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
    renderer.setClearColor(0xeef2f9, 1);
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
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd6deec, 1.9));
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

    const white = mat(0xf8fafd);
    const whiteSoft = mat(0xeef2f8);
    const grey = mat(0xd5dce8);
    const navy = mat(0x1f3a8a);
    const leaf = mat(0x56bd72);
    const trunk = mat(0xb8c1cf);

    // Mặt đất + đường
    const ground = new THREE.Mesh(track(new THREE.PlaneGeometry(260, 260)), mat(0xe9eef6));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    const roadMat = mat(0xdbe2ee);
    const dashMat = mat(0xffffff);
    [[0, 11, 160, 3.4], [11, 0, 3.4, 160], [-14, 0, 3.4, 160], [0, -12, 160, 3.4]].forEach(([x, z, w, d]) => {
      const road = new THREE.Mesh(track(new THREE.PlaneGeometry(w, d)), roadMat);
      road.rotation.x = -Math.PI / 2;
      road.position.set(x, 0.01, z);
      road.receiveShadow = true;
      scene.add(road);
      const horizontal = w > d;
      for (let i = -78; i <= 78; i += 3) {
        const dash = new THREE.Mesh(track(new THREE.PlaneGeometry(horizontal ? 1.2 : 0.14, horizontal ? 0.14 : 1.2)), dashMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(horizontal ? i : x, 0.02, horizontal ? z : i);
        scene.add(dash);
      }
    });
    // Sân bê tông quanh sân khấu
    const plaza = new THREE.Mesh(track(new THREE.PlaneGeometry(17, 13)), mat(0xf3f6fb));
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(0, 0.015, 0);
    plaza.receiveShadow = true;
    scene.add(plaza);

    // Sân khấu trung tâm: khối trắng, viền navy, cụm máy trên mái, màn hình 4 màu
    box(11, 3.2, 7.5, white, 0, 1.6, 0);
    box(11.06, 0.36, 7.56, navy, 0, 2.75, 0);
    box(11.2, 0.25, 7.7, whiteSoft, 0, 3.32, 0);
    for (let ix = 0; ix < 4; ix++) {
      for (let iz = 0; iz < 2; iz++) {
        box(0.9, 0.45, 0.9, grey, -3.6 + ix * 2.4, 3.68, -1.6 + iz * 3.2);
      }
    }
    ANSWER_COLORS.forEach((c, i) => {
      const panel = new THREE.Mesh(track(new THREE.PlaneGeometry(1.9, 1.3)), track(new THREE.MeshBasicMaterial({ color: c })));
      panel.position.set(-3.3 + i * 2.2, 1.35, 3.77);
      scene.add(panel);
    });
    // Cửa bên hông (mặt +x)
    for (let i = 0; i < 3; i++) box(0.08, 1.6, 1.3, mat(0xc9d3e3), 5.52, 0.8, -2.2 + i * 2.2);

    // Bồn chứa cạnh sân khấu
    [[-8.5, -2], [-8.5, 0.6], [-8.5, 3.2]].forEach(([x, z]) => {
      const tank = new THREE.Mesh(track(new THREE.CylinderGeometry(1, 1, 3.6, 24)), white);
      tank.position.set(x, 1.8, z);
      tank.castShadow = true;
      tank.receiveShadow = true;
      scene.add(tank);
    });

    // Cây xanh dọc đường
    const trunkGeo = track(new THREE.CylinderGeometry(0.09, 0.12, 0.9, 6));
    const leafGeo = track(new THREE.SphereGeometry(0.62, 14, 10));
    const plantTree = (x, z) => {
      const t = new THREE.Mesh(trunkGeo, trunk);
      t.position.set(x, 0.45, z);
      t.castShadow = true;
      const l = new THREE.Mesh(leafGeo, leaf);
      l.position.set(x, 1.25, z);
      l.scale.setScalar(0.8 + rand() * 0.4);
      l.castShadow = true;
      scene.add(t, l);
    };
    for (let i = -30; i <= 30; i += 4) {
      if (Math.abs(i) > 7) { plantTree(i, 13.6); plantTree(i, -14.6); }
      if (Math.abs(i) > 8) { plantTree(13.6, i); plantTree(-16.6, i); }
    }
    [[-7, 5.5], [7, 5.5], [-7, -5.5], [7, -5.5]].forEach(([x, z]) => plantTree(x, z));

    // ---------- Khu phố phía trước (nửa dưới màn hình) ----------
    const lawn = mat(0xdcefe2);
    const water = mat(0xa9d2f5, { roughness: 0.3 });
    const asphalt = mat(0xd3dae7);
    const accentMats = [navy, mat(0x2f6fed), mat(0xf2a91a), mat(0x22a565), grey];
    const carCols = [0xe5484d, 0x2f6fed, 0xf2a91a, 0x22a565, 0xffffff, 0x8b5cf6];
    // Ô tô low-poly: thân xe vuốt (nắp ca-pô, cabin, cốp), kính, 4 bánh, đèn trước/sau. Đầu xe hướng +z.
    const CAR_W = 0.86;
    const extrudeSide = (pts, width) => {
      const sh = new THREE.Shape();
      pts.forEach(([z, y], i) => (i ? sh.lineTo(z, y) : sh.moveTo(z, y)));
      sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: width, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 });
      g.translate(0, 0, -width / 2);
      g.rotateY(-Math.PI / 2); // trục dài của hình dạng → trục z thế giới
      return track(g);
    };
    const carBodyGeo = extrudeSide([
      [-0.92, 0.14], [-0.92, 0.42], [-0.58, 0.47], [-0.42, 0.76], [0.22, 0.78],
      [0.48, 0.5], [0.9, 0.44], [0.94, 0.3], [0.92, 0.14]
    ], CAR_W - 0.06);
    const carGlassGeo = extrudeSide([[-0.52, 0.48], [-0.39, 0.73], [0.2, 0.75], [0.43, 0.5]], CAR_W - 0.02);
    const wheelGeo = track(new THREE.CylinderGeometry(0.17, 0.17, 0.13, 14));
    wheelGeo.rotateZ(Math.PI / 2);
    const hubGeo = track(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 10));
    hubGeo.rotateZ(Math.PI / 2);
    const lampGeo = track(new THREE.BoxGeometry(0.2, 0.08, 0.04));
    const carGlass = mat(0x24324f, { roughness: 0.25 });
    const tyre = mat(0x2b3140);
    const hub = mat(0xd5dce8);
    const headLamp = track(new THREE.MeshBasicMaterial({ color: 0xfff4c2 }));
    const tailLamp = track(new THREE.MeshBasicMaterial({ color: 0xe5484d }));
    const carPaint = carCols.map((c) => mat(c, { roughness: 0.45 }));
    const makeCar = (colorIdx) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(carBodyGeo, carPaint[colorIdx % carPaint.length]);
      body.castShadow = true;
      body.receiveShadow = true;
      const glassM = new THREE.Mesh(carGlassGeo, carGlass);
      g.add(body, glassM);
      [[-1, -0.56], [1, -0.56], [-1, 0.56], [1, 0.56]].forEach(([sx, z]) => {
        const w = new THREE.Mesh(wheelGeo, tyre);
        w.position.set(sx * (CAR_W / 2 - 0.02), 0.17, z);
        w.castShadow = true;
        const hc = new THREE.Mesh(hubGeo, hub);
        hc.position.copy(w.position);
        g.add(w, hc);
      });
      [-1, 1].forEach((sx) => {
        const hl = new THREE.Mesh(lampGeo, headLamp);
        hl.position.set(sx * 0.26, 0.36, 0.95);
        const tl = new THREE.Mesh(lampGeo, tailLamp);
        tl.position.set(sx * 0.26, 0.36, -0.96);
        g.add(hl, tl);
      });
      return g;
    };
    const parkCar = (colorIdx, x, z, flip = false) => {
      const c = makeCar(colorIdx);
      c.position.set(x, 0, z);
      if (flip) c.rotation.y = Math.PI;
      scene.add(c);
      return c;
    };
    const flat = (w, d, material, x, z, y = 0.02) => {
      const m = new THREE.Mesh(track(new THREE.PlaneGeometry(w, d)), material);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.receiveShadow = true;
      scene.add(m);
      return m;
    };
    // Toà nhà có viền màu trên nóc + cụm máy
    const building = (x, z, w, d, h) => {
      box(w, h, d, white, x, h / 2, z);
      box(w + 0.04, 0.24, d + 0.04, accentMats[Math.floor(rand() * accentMats.length)], x, h - 0.32, z);
      if (w > 3 && d > 3) box(1, 0.4, 1, grey, x + (rand() - 0.5) * (w - 2), h + 0.2, z + (rand() - 0.5) * (d - 2));
      // dải cửa sổ mặt trước (+z) và hông (+x)
      const rows = Math.max(1, Math.floor((h - 0.8) / 1.1));
      for (let r = 0; r < rows; r++) {
        const y = 0.8 + r * 1.1;
        if (y > h - 0.7) break;
        box(w * 0.78, 0.36, 0.05, mat(0xc5d0e2), x, y, z + d / 2 + 0.02);
        box(0.05, 0.36, d * 0.78, mat(0xc5d0e2), x + w / 2 + 0.02, y, z);
      }
    };
    // Lấp một ô phố bằng các toà nhà ngẫu nhiên
    const fillBlock = (x0, x1, z0, z1, n = 2) => {
      const cw = (x1 - x0) / n;
      const cd = (z1 - z0) / n;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const w = cw * (0.55 + rand() * 0.3);
          const d = cd * (0.55 + rand() * 0.3);
          const h = 1.4 + rand() * 4.2;
          building(x0 + cw * (i + 0.5), z0 + cd * (j + 0.5), w, d, h);
        }
      }
    };

    // ---------- Khu phố phía sau (nửa trên màn hình) — cùng phong cách với phía trước ----------
    // Hai bên sân khấu (giữa các trục đường x = -14 / 11, z = -12 / 11)
    fillBlock(15, 28, -9.5, 8.5);              // văn phòng bên phải
    fillBlock(-30, -18, -9.5, 8.5);            // văn phòng bên trái
    // Hàng sau (z < -12)
    fillBlock(-11.5, 8.5, -28, -15.5, 3);      // dãy nhà ngay sau sân khấu
    flat(13, 12.5, lawn, 21.5, -21.8);         // công viên sau phải
    const pond2 = new THREE.Mesh(track(new THREE.CircleGeometry(2.6, 40)), water);
    pond2.rotation.x = -Math.PI / 2;
    pond2.position.set(22.5, 0.03, -21.5);
    scene.add(pond2);
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      plantTree(21.5 + Math.cos(a) * 5, -21.8 + Math.sin(a) * 4.8);
    }
    flat(12, 12.5, asphalt, -24, -21.8);       // bãi đỗ xe sau trái
    for (let k = 0; k < 5; k++) {
      flat(0.12, 2.2, dashMat, -28.4 + k * 1.6, -19, 0.03);
      parkCar(k * 2 + 1, -27.6 + k * 1.6, -19, k % 2 === 1);
    }
    building(-23, -25, 6, 4.5, 6.5);           // toà tháp sau trái
    box(6.06, 0.3, 4.56, navy, -23, 4.6, -25);
    fillBlock(-11.5, 8.5, -44, -31, 3);        // hàng xa nhất
    fillBlock(15, 28, -44, -31);
    fillBlock(-30, -18, -44, -31);
    // Bên trái phía trước (x < -14, z > 11)
    fillBlock(-30, -18, 15, 28);

    // Ô A (ngay trước sân khấu): công viên + hồ nước
    flat(14, 14, lawn, 20.5, 20.5);
    const pond = new THREE.Mesh(track(new THREE.CircleGeometry(3.2, 40)), water);
    pond.rotation.x = -Math.PI / 2;
    pond.position.set(22, 0.03, 21);
    scene.add(pond);
    flat(0.9, 9, mat(0xf3f6fb), 17, 20.5, 0.025);
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      plantTree(20.5 + Math.cos(a) * 6 + (rand() - 0.5), 20.5 + Math.sin(a) * 6 + (rand() - 0.5));
    }
    // Ô B, C: khu văn phòng
    fillBlock(33.6, 47, 15, 26.4);
    fillBlock(15, 26.4, 33.6, 47);
    // Ô D: bãi đỗ xe + toà tháp
    flat(14, 14, asphalt, 39.5, 39.5);
    for (let k = 0; k < 6; k++) flat(0.12, 2.2, dashMat, 34 + k * 1.6, 36.2, 0.03);
    for (let k = 0; k < 5; k++) {
      parkCar(k * 3, 34.8 + k * 1.6, 36.2, k % 2 === 0);
    }
    building(42, 42, 6, 6, 7.5);
    box(6.06, 0.3, 6.06, navy, 42, 5.2, 42);
    // Hai bên rìa
    fillBlock(-12, 8.5, 33.6, 47, 3);
    fillBlock(33.6, 47, -10, 8.5, 3);
    fillBlock(51, 64, 33.6, 47);
    fillBlock(33.6, 47, 51, 64);
    flat(14, 14, lawn, 57, 57);
    for (let k = 0; k < 10; k++) plantTree(51.5 + rand() * 11, 51.5 + rand() * 11);

    // Cây dọc các đường mới
    for (let i = -10; i <= 64; i += 4) {
      if (Math.abs(i - 11) < 3 || Math.abs(i - 30) < 3) continue; // không trồng giữa ngã tư
      plantTree(i, 31.9 - 4.2); plantTree(i, 32.3);
      plantTree(31.9 - 4.2, i); plantTree(32.3, i);
    }

    // Xe chạy trên đường (chuyển động nhẹ cho cảnh sống động)
    const cars = [];
    const ROADS = [
      { axis: 'z', fixed: 11, lane: 0.8 }, { axis: 'z', fixed: 30, lane: -0.8 },
      { axis: 'x', fixed: 11, lane: -0.8 }, { axis: 'x', fixed: 30, lane: 0.8 },
      { axis: 'z', fixed: -14, lane: -0.8 }, { axis: 'x', fixed: -12, lane: 0.8 }
    ];
      for (let k = 0; k < 14; k++) {
      const road = ROADS[k % ROADS.length];
      const g = makeCar(k);
      const dir = road.lane > 0 ? 1 : -1;
      const pos = -45 + rand() * 115;
      const tf = computeCarTransform(road, pos, dir);
      g.position.set(tf.x, 0, tf.z);
      g.rotation.y = tf.rotationY;
      g.userData = { road, dir, pos, speed: 3 + rand() * 2.5 };
      scene.add(g);
      cars.push(g);
    }
    // Thêm đường mới (z = 30, x = 30)
    [[30, 0, 3.4, 160, true], [0, 30, 160, 3.4, false]].forEach(([x, z, w, d]) => {
      flat(w, d, roadMat, x, z, 0.01);
      const horizontal = w > d;
      for (let i = -78; i <= 78; i += 3) {
        flat(horizontal ? 1.2 : 0.14, horizontal ? 0.14 : 1.2, dashMat, horizontal ? i : x, horizontal ? z : i, 0.02);
      }
    });

    // 4 khối đáp án lơ lửng trên mái — đúng hình biểu tượng: tam giác, thoi, tròn, vuông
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
    const CUBE_Y = 4.7;
    const cubes = ANSWER_COLORS.map((c, i) => {
      const m = new THREE.Mesh(answerShape(i), mat(c, { roughness: 0.5 }));
      m.castShadow = true;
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
    const confettiCols = [...ANSWER_COLORS, 0x1f3a8a, 0xffffff];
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
      for (const c of cars) {
        const u = c.userData;
        u.pos += u.dir * u.speed * dt;
        if (u.pos > 75) u.pos = -50;
        if (u.pos < -50) u.pos = 75;
        const tf = computeCarTransform(u.road, u.pos, u.dir);
        c.position.set(tf.x, 0, tf.z);
        c.rotation.y = tf.rotationY;
      }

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
        // Quay chậm qua lại quanh hướng camera để luôn nhìn rõ mặt hình
        m.rotation.y = Math.PI / 4 + Math.sin(t * 0.6 + u.phase) * 0.6;
        m.rotation.x = Math.sin(t * 0.5 + u.phase) * 0.12;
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
  }, []);

  return (
    <div ref={hostRef} aria-hidden="true" className="absolute inset-0 z-0 bg-[#eef2f9]">
      {/* Làm dịu nền phía dưới để thẻ nội dung luôn dễ đọc */}
      <div className="absolute inset-0 pointer-events-none z-[1] bg-[linear-gradient(180deg,rgba(238,242,249,0)_60%,rgba(238,242,249,.3)_100%)]" />
    </div>
  );
}
