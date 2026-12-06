import * as THREE from 'three';

/**
 * Thế giới "Cầu Cảng Giao Thương Việt – Anh" cho chế độ Dịch Việt → Anh (vi_to_en):
 * Vịnh biển ngọc bích chia đôi hai bờ văn hóa (Bờ Việt mái ngói đỏ, đèn lồng, tre trúc ↔
 * Bờ Anh tháp đồng hồ, bốt đỏ, tòa tháp kính), nối liền qua cầu dây văng, tàu thuyền & khinh khí cầu.
 */
export function buildHarborBridgeWorld({ scene, mat, box, track, rand, hemi }) {
  if (hemi) {
    hemi.color.setHex(0xf4fffe);
    hemi.groundColor.setHex(0xbfe8e2);
  }

  const waterMat = mat(0x7fd8d2, { roughness: 0.25, metalness: 0.08 });
  const deepWater = mat(0x5bc2bc, { roughness: 0.3 });
  const sandMat = mat(0xf6ecd9);
  const grassVi = mat(0xd3f0d8);
  const stoneEn = mat(0xe6edf2);
  const white = mat(0xf9fbfc);
  const terracotta = mat(0xe05a33, { roughness: 0.65 });
  const teal = mat(0x0d9488, { roughness: 0.5 });
  const tealDark = mat(0x115e59, { roughness: 0.55 });
  const orange = mat(0xf97316, { roughness: 0.5 });
  const redBooth = mat(0xdc2626, { roughness: 0.45 });
  const gold = mat(0xf59e0b, { roughness: 0.35, metalness: 0.2 });
  const wood = mat(0xa47148);
  const leafGreen = mat(0x47b872);

  // Mặt biển ngọc bích trải rộng toàn bản đồ
  const ocean = new THREE.Mesh(track(new THREE.PlaneGeometry(260, 260)), waterMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.receiveShadow = true;
  scene.add(ocean);

  // Vệt luồng nước đậm tạo chiều sâu cho kênh đào
  const channel = new THREE.Mesh(track(new THREE.PlaneGeometry(14, 240)), deepWater);
  channel.rotation.x = -Math.PI / 2;
  channel.position.set(12.5, 0.01, 10);
  scene.add(channel);

  const crossChannel = new THREE.Mesh(track(new THREE.PlaneGeometry(240, 13)), deepWater);
  crossChannel.rotation.x = -Math.PI / 2;
  crossChannel.position.set(10, 0.011, 12.5);
  scene.add(crossChannel);

  // Helper tạo đảo / bờ đất nổi trên mặt nước
  const addIsland = (x, z, w, d, topMat) => {
    box(w + 1.2, 0.45, d + 1.2, sandMat, x, 0.2, z);
    box(w, 0.55, d, topMat, x, 0.5, z);
  };

  // Đảo trung tâm (nơi đặt Sân khấu Cảng Quốc Tế)
  addIsland(0, 0, 16.5, 13.5, white);
  // Bờ Việt Nam (góc Tây-Nam & Tây-Bắc: x < 4)
  addIsland(-20, 24, 22, 20, grassVi);
  addIsland(-22, -16, 22, 20, grassVi);
  addIsland(0, -24, 18, 16, grassVi);
  // Bờ Quốc tế / Anh (góc Đông-Nam & Đông-Bắc: x > 20, z > 20)
  addIsland(29, 29, 24, 24, stoneEn);
  addIsland(28, -14, 20, 18, stoneEn);
  addIsland(-1, 28, 16, 16, stoneEn);

  // Sân khấu trung tâm: Nhà ga Cảng Quốc Tế trắng – ngọc – cam (cao ~3.45 khớp podium3d)
  box(11.2, 3.0, 7.6, white, 0, 1.85, 0);
  box(11.35, 0.38, 7.75, tealDark, 0, 2.95, 0);
  box(11.5, 0.26, 7.9, white, 0, 3.4, 0);
  // 2 trụ tháp hải đăng nhỏ hai bên sân khấu
  [-6.4, 6.4].forEach((sx, idx) => {
    const towerCol = idx === 0 ? orange : teal;
    const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.72, 0.95, 4.2, 12)), white);
    base.position.set(sx, 2.35, 2.8);
    base.castShadow = true;
    const band = new THREE.Mesh(track(new THREE.CylinderGeometry(0.78, 0.84, 0.9, 12)), towerCol);
    band.position.set(sx, 3.1, 2.8);
    const lantern = new THREE.Mesh(track(new THREE.CylinderGeometry(0.55, 0.55, 0.7, 12)), gold);
    lantern.position.set(sx, 4.75, 2.8);
    const dome = new THREE.Mesh(track(new THREE.ConeGeometry(0.72, 0.75, 12)), towerCol);
    dome.position.set(sx, 5.4, 2.8);
    scene.add(base, band, lantern, dome);
  });

  // 2 cây cầu dây văng nối các bờ qua kênh ngọc bích
  const buildBridge = (x, z, length, alongX = true) => {
    const g = new THREE.Group();
    const deck = new THREE.Mesh(track(new THREE.BoxGeometry(alongX ? length : 3.6, 0.35, alongX ? 3.6 : length)), white);
    deck.position.y = 1.65;
    deck.castShadow = true;
    deck.receiveShadow = true;
    g.add(deck);
    [-length * 0.28, length * 0.28].forEach((offset, idx) => {
      const col = idx === 0 ? orange : teal;
      const pylonL = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 5.2, 0.45)), col);
      const pylonR = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 5.2, 0.45)), col);
      const cross = new THREE.Mesh(track(new THREE.BoxGeometry(alongX ? 0.45 : 3.8, 0.4, alongX ? 3.8 : 0.45)), col);
      if (alongX) {
        pylonL.position.set(offset, 3.2, -1.7);
        pylonR.position.set(offset, 3.2, 1.7);
        cross.position.set(offset, 5.1, 0);
      } else {
        pylonL.position.set(-1.7, 3.2, offset);
        pylonR.position.set(1.7, 3.2, offset);
        cross.position.set(0, 5.1, offset);
      }
      pylonL.castShadow = true;
      pylonR.castShadow = true;
      g.add(pylonL, pylonR, cross);
    });
    g.position.set(x, 0, z);
    scene.add(g);
  };

  buildBridge(13.2, 0, 15, true);    // Cầu Đông nối đảo trung tâm sang bờ Quốc tế
  buildBridge(0, 13.5, 15, false);   // Cầu Nam
  buildBridge(13.2, 28, 16, true);   // Cầu giao thương phía trước camera

  // Kiến trúc Bờ Việt: Đền mái ngói cong đỏ cam, trụ đèn lồng, khóm tre xanh
  const addVietPavilion = (x, z, scale = 1) => {
    const g = new THREE.Group();
    const hall = new THREE.Mesh(track(new THREE.BoxGeometry(4.4, 2.2, 3.6)), mat(0xfff7ed));
    hall.position.y = 1.65;
    hall.castShadow = true;
    const roof1 = new THREE.Mesh(track(new THREE.ConeGeometry(3.6, 1.35, 4)), terracotta);
    roof1.rotation.y = Math.PI / 4;
    roof1.position.y = 3.25;
    roof1.castShadow = true;
    const roof2 = new THREE.Mesh(track(new THREE.ConeGeometry(2.5, 1.15, 4)), terracotta);
    roof2.rotation.y = Math.PI / 4;
    roof2.position.y = 4.35;
    roof2.castShadow = true;
    g.add(hall, roof1, roof2);
    g.position.set(x, 0, z);
    g.scale.setScalar(scale);
    scene.add(g);
  };

  addVietPavilion(-19, 22, 1.15);
  addVietPavilion(-24, 29, 0.9);
  addVietPavilion(-21, -15, 1.1);
  addVietPavilion(-1, -23, 1.0);

  // Kiến trúc Bờ Anh / Quốc tế: Tháp đồng hồ kiểu Big Ben, bốt điện thoại đỏ, tòa nhà kính xanh ngọc
  const addClockTower = (x, z) => {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(track(new THREE.BoxGeometry(2.8, 9.2, 2.8)), mat(0xf3e8d2));
    shaft.position.y = 5.1;
    shaft.castShadow = true;
    const belfry = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 2.1, 3.2)), white);
    belfry.position.y = 10.4;
    belfry.castShadow = true;
    const dialGeo = track(new THREE.CircleGeometry(0.85, 24));
    [
      [0, 10.4, 1.63, 0],
      [1.63, 10.4, 0, Math.PI / 2],
      [-1.63, 10.4, 0, -Math.PI / 2]
    ].forEach(([dx, dy, dz, ry]) => {
      const dial = new THREE.Mesh(dialGeo, gold);
      dial.position.set(dx, dy, dz);
      dial.rotation.y = ry;
      g.add(dial);
    });
    const spire = new THREE.Mesh(track(new THREE.ConeGeometry(2.1, 3.4, 4)), tealDark);
    spire.rotation.y = Math.PI / 4;
    spire.position.y = 13.1;
    spire.castShadow = true;
    g.add(shaft, belfry, spire);
    g.position.set(x, 0, z);
    scene.add(g);
  };

  addClockTower(26, 24);
  // Tòa nhà kính hiện đại & bốt điện thoại đỏ quanh quảng trường Quốc tế
  [
    [34, 22, 4.4, 4.2, 6.8, teal],
    [33, 33, 4.8, 4.4, 5.6, mat(0x0284c7)],
    [23, 35, 4.0, 3.8, 4.8, tealDark],
    [27, -14, 4.6, 4.2, 6.2, teal],
    [-2, 27, 4.2, 4.0, 4.6, orange]
  ].forEach(([x, z, w, d, h, trimMat]) => {
    box(w, h, d, white, x, 0.55 + h / 2, z);
    box(w + 0.12, 0.35, d + 0.12, trimMat, x, 0.55 + h + 0.15, z);
  });

  // Bốt điện thoại đỏ đặc trưng
  [[22, 28], [29, 29], [1, 24]].forEach(([x, z]) => {
    box(0.85, 1.9, 0.85, redBooth, x, 1.5, z);
    box(0.92, 0.25, 0.92, redBooth, x, 2.55, z);
  });

  // Cây xanh hai bờ
  const trunkGeo = track(new THREE.CylinderGeometry(0.11, 0.15, 1.0, 6));
  const crownSphere = track(new THREE.SphereGeometry(0.7, 12, 10));
  const crownCone = track(new THREE.ConeGeometry(0.75, 1.9, 8));
  const plantShoreTree = (x, z, pine = false) => {
    const t = new THREE.Mesh(trunkGeo, wood);
    t.position.set(x, 1.05, z);
    t.castShadow = true;
    const c = new THREE.Mesh(pine ? crownCone : crownSphere, leafGreen);
    c.position.set(x, pine ? 2.2 : 1.9, z);
    c.castShadow = true;
    scene.add(t, c);
  };

  [[-14, 18, false], [-25, 18, false], [-16, 30, false], [-16, -10, false], [-26, -20, false], [4, -20, false]].forEach(([x, z, p]) => plantShoreTree(x, z, p));
  [[21, 21, true], [37, 28, true], [28, 38, true], [23, -10, true], [33, -18, true], [-5, 32, true]].forEach(([x, z, p]) => plantShoreTree(x, z, p));

  // Đoàn tàu thủy & thuyền buồm chạy dọc 2 kênh đào
  const hullGeo = track(new THREE.BoxGeometry(1.35, 0.55, 3.2));
  const bowGeo = track(new THREE.ConeGeometry(0.95, 1.2, 4));
  bowGeo.rotateX(Math.PI / 2);
  bowGeo.rotateZ(Math.PI / 4);
  const cabinGeo = track(new THREE.BoxGeometry(1.0, 0.65, 1.4));
  const boatColors = [orange, teal, redBooth, gold];

  const boats = [];
  const WATERWAYS = [
    { axis: 'z', fixed: 12.5, dir: 1 },
    { axis: 'z', fixed: 12.5, dir: -1, offsetLane: -2.6 },
    { axis: 'x', fixed: 12.5, dir: 1, offsetLane: 2.4 },
    { axis: 'x', fixed: 12.5, dir: -1, offsetLane: -2.4 }
  ];

  for (let i = 0; i < 8; i++) {
    const lane = WATERWAYS[i % WATERWAYS.length];
    const g = new THREE.Group();
    const hull = new THREE.Mesh(hullGeo, boatColors[i % boatColors.length]);
    hull.position.y = 0.28;
    hull.castShadow = true;
    const cabin = new THREE.Mesh(cabinGeo, white);
    cabin.position.set(0, 0.78, -0.2);
    cabin.castShadow = true;
    const stack = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.18, 0.6, 8)), tealDark);
    stack.position.set(0, 1.28, -0.35);
    g.add(hull, cabin, stack);

    const pos = -45 + (i * 17) % 110;
    g.userData = {
      axis: lane.axis,
      fixed: lane.fixed + (lane.offsetLane || 2.4),
      dir: lane.dir,
      pos,
      speed: 2.6 + (i % 3) * 0.7,
      phase: i * 0.9
    };
    scene.add(g);
    boats.push(g);
  }

  // Khinh khí cầu song ngữ bay lơ lửng trên vịnh
  const balloonSphere = track(new THREE.SphereGeometry(1.45, 18, 14));
  const basketGeo = track(new THREE.BoxGeometry(0.65, 0.55, 0.65));
  const balloons = [];
  [
    { x: 16, y: 9.2, z: 16, col: orange },
    { x: -10, y: 10.4, z: 10, col: teal },
    { x: 28, y: 10.8, z: 8, col: gold }
  ].forEach((cfg, idx) => {
    const g = new THREE.Group();
    const env = new THREE.Mesh(balloonSphere, cfg.col);
    env.scale.set(1, 1.22, 1);
    env.castShadow = true;
    const bsk = new THREE.Mesh(basketGeo, wood);
    bsk.position.y = -2.1;
    g.add(env, bsk);
    g.position.set(cfg.x, cfg.y, cfg.z);
    g.userData = { baseX: cfg.x, baseY: cfg.y, baseZ: cfg.z, phase: idx * 1.6 };
    scene.add(g);
    balloons.push(g);
  });

  return {
    update(t, dt) {
      for (const b of boats) {
        const u = b.userData;
        u.pos += u.dir * u.speed * dt;
        if (u.pos > 68) u.pos = -48;
        if (u.pos < -48) u.pos = 68;
        if (u.axis === 'x') {
          b.position.set(u.pos, Math.sin(t * 2.4 + u.phase) * 0.06, u.fixed);
          b.rotation.y = u.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        } else {
          b.position.set(u.fixed, Math.sin(t * 2.4 + u.phase) * 0.06, u.pos);
          b.rotation.y = u.dir > 0 ? 0 : Math.PI;
        }
        b.rotation.z = Math.sin(t * 2 + u.phase) * 0.04;
      }

      for (const bl of balloons) {
        const u = bl.userData;
        bl.position.y = u.baseY + Math.sin(t * 0.8 + u.phase) * 0.65;
        bl.position.x = u.baseX + Math.cos(t * 0.35 + u.phase) * 1.4;
        bl.rotation.y = t * 0.25;
      }
    }
  };
}
