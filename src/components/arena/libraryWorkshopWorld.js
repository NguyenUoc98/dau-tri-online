import * as THREE from 'three';

/**
 * Thế giới "Quần Đảo Mây Văn Chương" (phong cách Monument Valley) cho chế độ Sắp xếp từ (word_scramble):
 * Không có mặt đất phẳng hay đường phố — các hòn đảo đá bát giác lơ lửng giữa biển mây bồng bềnh,
 * nối bằng cầu vòm cong, Cổng Nguyệt Môn, Lầu Văn Chương mái lục giác, thác nước đổ xuống mây,
 * hồ sen tĩnh lặng và đèn trời bay chậm ở rìa khung hình.
 */
export function buildLibraryWorkshopWorld({ scene, mat, box, track, rand, hemi }) {
  if (hemi) {
    hemi.color.setHex(0xfffaff);
    hemi.groundColor.setHex(0xd4caf2);
  }

  const ivory = mat(0xfbf9ff, { roughness: 0.8 });
  const marble = mat(0xf1edfb, { roughness: 0.82 });
  const cliffTop = mat(0xc4b5fd, { roughness: 0.85 });
  const cliffDeep = mat(0x8b74d8, { roughness: 0.9 });
  const violet = mat(0x7c3aed, { roughness: 0.58 });
  const violetDark = mat(0x5b21b6, { roughness: 0.62 });
  const gold = mat(0xf5b841, { roughness: 0.4, metalness: 0.2 });
  const sakura = mat(0xf9c6df, { roughness: 0.78 });
  const wisteria = mat(0xd8b4fe, { roughness: 0.78 });
  const waterMat = mat(0x9bd5f5, { roughness: 0.22 });
  const cloudMat = mat(0xffffff, { roughness: 0.95 });
  const trunkMat = mat(0x9f86c0, { roughness: 0.85 });
  const lanternGlow = track(new THREE.MeshBasicMaterial({ color: 0xfef08a }));

  // Đáy bầu trời sâu phía dưới để tôn độ nổi của các đảo bay (y = -7)
  const skyAbyss = new THREE.Mesh(track(new THREE.PlaneGeometry(300, 300)), mat(0xe6dff8));
  skyAbyss.rotation.x = -Math.PI / 2;
  skyAbyss.position.y = -7;
  scene.add(skyAbyss);

  // Helper tạo Hòn Đảo Đá Bay (mặt trên phẳng bát giác/lục giác, đáy vát chóp đá lơ lửng)
  const addFloatingIsland = (x, y, z, radius, depth = 4.6, sides = 8) => {
    const g = new THREE.Group();
    const deck = new THREE.Mesh(
      track(new THREE.CylinderGeometry(radius, radius * 0.96, 0.55, sides)),
      ivory
    );
    deck.position.y = -0.27;
    deck.castShadow = true;
    deck.receiveShadow = true;

    const rim = new THREE.Mesh(
      track(new THREE.CylinderGeometry(radius * 1.02, radius * 0.98, 0.18, sides)),
      cliffTop
    );
    rim.position.y = -0.58;

    const under = new THREE.Mesh(
      track(new THREE.ConeGeometry(radius * 0.94, depth, sides)),
      cliffDeep
    );
    under.rotation.x = Math.PI;
    under.position.y = -0.65 - depth / 2;
    under.castShadow = true;

    g.add(deck, rim, under);
    g.position.set(x, y, z);
    g.rotation.y = Math.PI / sides;
    scene.add(g);
    return g;
  };

  // Helper tạo Cầu Vòm Đá nối giữa hai đảo bay
  const addArchedBridge = (x1, y1, z1, x2, y2, z2, steps = 9) => {
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const bx = x1 + (x2 - x1) * f;
      const bz = z1 + (z2 - z1) * f;
      const arch = Math.sin(f * Math.PI) * 1.15;
      const by = y1 + (y2 - y1) * f + arch;
      const seg = new THREE.Mesh(track(new THREE.BoxGeometry(1.45, 0.28, 1.45)), i % 2 === 0 ? ivory : marble);
      seg.position.set(bx, by, bz);
      seg.rotation.y = Math.atan2(x2 - x1, z2 - z1);
      seg.castShadow = true;
      seg.receiveShadow = true;
      scene.add(seg);
    }
  };

  // Helper trồng cây Anh Đào / Tử Đằng dáng mềm trên đảo
  const trunkGeo = track(new THREE.CylinderGeometry(0.12, 0.2, 1.35, 7));
  const puffGeo = track(new THREE.IcosahedronGeometry(0.78, 1));
  const plantSkyTree = (x, y, z, isSakura = true, scale = 1, parent = scene) => {
    const g = new THREE.Group();
    const tr = new THREE.Mesh(trunkGeo, trunkMat);
    tr.position.y = 0.68;
    tr.castShadow = true;
    const leafMat = isSakura ? sakura : wisteria;
    const c1 = new THREE.Mesh(puffGeo, leafMat);
    c1.position.set(0, 1.65, 0);
    c1.scale.set(1.25, 0.9, 1.25);
    c1.castShadow = true;
    const c2 = new THREE.Mesh(puffGeo, leafMat);
    c2.position.set(0.45, 1.4, 0.3);
    c2.scale.setScalar(0.75);
    g.add(tr, c1, c2);
    g.position.set(x, y, z);
    g.scale.setScalar(scale);
    parent.add(g);
    return g;
  };

  // ==================== 1. ĐẢO TRUNG TÂM & BỤC ĐÀI VĂN CHƯƠNG (0, 0, 0) ====================
  addFloatingIsland(0, 0, 0, 9.8, 5.8, 8);

  // Sân khấu trung tâm dạng đài đá ngọc bát giác thanh thoát (cao ~3.45 khớp podium3d)
  const stageBase = new THREE.Mesh(track(new THREE.CylinderGeometry(6.6, 7.1, 1.2, 8)), marble);
  stageBase.position.set(0, 0.6, 0);
  stageBase.rotation.y = Math.PI / 8;
  stageBase.castShadow = true;
  stageBase.receiveShadow = true;
  scene.add(stageBase);

  box(10.6, 1.95, 7.2, ivory, 0, 2.15, 0);
  box(10.8, 0.32, 7.4, violetDark, 0, 3.05, 0);
  box(10.95, 0.24, 7.55, ivory, 0, 3.35, 0);

  // Bậc thang đá Monument Valley dẫn lên mặt trước sân khấu
  for (let s = 0; s < 4; s++) {
    box(3.2 - s * 0.2, 0.35, 0.85, s % 2 === 0 ? gold : ivory, 0, 0.18 + s * 0.35, 5.4 - s * 0.55);
  }

  // Hai trụ Cuộn Thư Pháp (Scroll Pillars) đối xứng hai bên đảo chính
  const scrollCyl = track(new THREE.CylinderGeometry(0.48, 0.48, 3.4, 16));
  const scrollCap = track(new THREE.CylinderGeometry(0.62, 0.62, 0.24, 16));
  [[-6.6, 1.8], [1.8, -6.6]].forEach(([x, z]) => {
    const body = new THREE.Mesh(scrollCyl, ivory);
    body.position.set(x, 1.7, z);
    body.castShadow = true;
    const topCap = new THREE.Mesh(scrollCap, gold);
    topCap.position.set(x, 3.45, z);
    const botCap = new THREE.Mesh(scrollCap, violet);
    botCap.position.set(x, 0.12, z);
    scene.add(body, topCap, botCap);
  });

  plantSkyTree(-6.2, 0, -4.5, true, 1.05);
  plantSkyTree(5.2, 0, 5.2, false, 0.95);

  // ==================== 2. ĐẢO HỒ SEN & CẦU VÒM TIỀN CẢNH (21, -0.6, 21) ====================
  const lotusIsland = addFloatingIsland(21, -0.6, 21, 9.2, 5.4, 8);
  lotusIsland.userData = { baseY: -0.6, phase: 0.5 };

  // Cầu vòm đá uốn cong nối đảo chính (0,0,0) tới đảo Hồ Sen (21,-0.6,21) qua trạm nghỉ (10.5, 0.2, 10.5)
  addFloatingIsland(10.5, 0.1, 10.5, 3.6, 3.2, 6);
  addArchedBridge(4.8, 0, 4.8, 8.5, 0.1, 8.5, 5);
  addArchedBridge(12.5, 0.1, 12.5, 16.2, -0.6, 16.2, 5);

  // Hồ Gương Sen tròn giữa đảo tiền cảnh
  const pool = new THREE.Mesh(track(new THREE.CircleGeometry(4.8, 40)), waterMat);
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(21, -0.57, 21);
  scene.add(pool);

  const poolBorder = new THREE.Mesh(track(new THREE.TorusGeometry(4.85, 0.22, 10, 40)), marble);
  poolBorder.rotation.x = Math.PI / 2;
  poolBorder.position.set(21, -0.52, 21);
  scene.add(poolBorder);

  // Vòng gợn sóng nước lan nhẹ trên hồ sen
  const rippleGeo = track(new THREE.RingGeometry(1.2, 1.42, 32));
  const rippleMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }));
  const ripple = new THREE.Mesh(rippleGeo, rippleMat);
  ripple.rotation.x = -Math.PI / 2;
  ripple.position.set(21, -0.54, 21);
  scene.add(ripple);

  // 3 Bông sen 3D nở trên mặt hồ
  const lotusPetalGeo = track(new THREE.ConeGeometry(0.45, 0.55, 6));
  const padGeo = track(new THREE.CircleGeometry(0.75, 16));
  const padMat = mat(0x7bc99c);
  [[19.5, 20.2], [22.4, 21.8], [20.8, 22.9]].forEach(([lx, lz]) => {
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(lx, -0.55, lz);
    const flower = new THREE.Mesh(lotusPetalGeo, sakura);
    flower.position.set(lx, -0.28, lz);
    scene.add(pad, flower);
  });

  plantSkyTree(26.2, -0.6, 17.5, true, 1.15);
  plantSkyTree(17.2, -0.6, 26.2, false, 1.1);

  // ==================== 3. CÁC ĐẢO VỆ TINH MANG DẤU ẤN RIÊNG HAI CÁNH ====================
  const bobbingIslands = [];

  // Cánh Trái Trên (-8, +1.4, 5): Đảo Cổng Nguyệt Môn (Moon Gate)
  const moonIsl = addFloatingIsland(-8.5, 1.3, 5.5, 5.2, 4.2, 6);
  const moonGate = new THREE.Mesh(track(new THREE.TorusGeometry(2.15, 0.34, 14, 36)), violet);
  moonGate.position.set(0, 2.05, 0);
  moonGate.rotation.y = Math.PI / 4;
  moonGate.castShadow = true;
  moonIsl.add(moonGate);
  plantSkyTree(-2.1, 0, -1.6, true, 0.95, moonIsl);
  moonIsl.userData = { baseY: 1.3, phase: 0.2 };
  bobbingIslands.push(moonIsl);

  // Cánh Phải Trên (5.5, +1.1, -8.5): Đảo Lầu Văn Chương mái lục giác cong
  const pavilionIsl = addFloatingIsland(5.5, 1.1, -8.5, 5.4, 4.4, 6);
  for (let c = 0; c < 6; c++) {
    const a = (c / 6) * Math.PI * 2;
    const pillar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.16, 2.5, 8)), ivory);
    pillar.position.set(Math.cos(a) * 1.85, 1.25, Math.sin(a) * 1.85);
    pillar.castShadow = true;
    pavilionIsl.add(pillar);
  }
  const roofLower = new THREE.Mesh(track(new THREE.ConeGeometry(2.85, 1.15, 6)), violetDark);
  roofLower.position.y = 2.95;
  roofLower.castShadow = true;
  const roofUpper = new THREE.Mesh(track(new THREE.ConeGeometry(1.9, 1.0, 6)), violet);
  roofUpper.position.y = 3.85;
  roofUpper.castShadow = true;
  const finial = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.32, 0)), gold);
  finial.position.y = 4.55;
  pavilionIsl.add(roofLower, roofUpper, finial);
  pavilionIsl.userData = { baseY: 1.1, phase: 1.5 };
  bobbingIslands.push(pavilionIsl);

  // Cánh Phải Giữa (17, +0.5, 5): Đảo Thác Nước Đổ Xuống Mây & Đài Nghiên Bút
  const fallsIsl = addFloatingIsland(17.5, 0.5, 5.5, 5.6, 4.8, 7);
  // Dải thác nước xanh ngọc đổ từ mép đảo xuống tầng mây
  const waterfall = new THREE.Mesh(track(new THREE.BoxGeometry(1.7, 5.6, 0.35)), waterMat);
  waterfall.position.set(0, -2.6, 4.9);
  fallsIsl.add(waterfall);
  // Tháp Bút Đá thanh thoát trên đảo thác
  const brushPedestal = new THREE.Mesh(track(new THREE.CylinderGeometry(1.2, 1.5, 0.8, 6)), marble);
  brushPedestal.position.y = 0.4;
  const brushShaft = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.34, 3.2, 10)), ivory);
  brushShaft.position.y = 2.2;
  brushShaft.castShadow = true;
  const brushTip = new THREE.Mesh(track(new THREE.ConeGeometry(0.46, 1.35, 12)), violet);
  brushTip.position.y = 4.35;
  brushTip.castShadow = true;
  fallsIsl.add(brushPedestal, brushShaft, brushTip);
  fallsIsl.userData = { baseY: 0.5, phase: 2.4 };
  bobbingIslands.push(fallsIsl);

  // Cánh Trái Giữa (5.5, -0.3, 17.5): Đảo Sách Mở Điêu Khắc & Thang Đá
  const bookIsl = addFloatingIsland(5.5, -0.3, 17.5, 5.2, 4.4, 6);
  const pedestal = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 0.9, 2.2)), marble);
  pedestal.position.y = 0.45;
  const leftPage = new THREE.Mesh(track(new THREE.BoxGeometry(1.65, 0.22, 2.1)), ivory);
  leftPage.position.set(-0.76, 1.18, 0);
  leftPage.rotation.z = -0.22;
  leftPage.castShadow = true;
  const rightPage = new THREE.Mesh(track(new THREE.BoxGeometry(1.65, 0.22, 2.1)), ivory);
  rightPage.position.set(0.76, 1.18, 0);
  rightPage.rotation.z = 0.22;
  rightPage.castShadow = true;
  const spine = new THREE.Mesh(track(new THREE.BoxGeometry(0.35, 0.26, 2.2)), gold);
  spine.position.set(0, 1.0, 0);
  bookIsl.add(pedestal, leftPage, rightPage, spine);
  plantSkyTree(-2.2, 0, 1.8, false, 0.85, bookIsl);
  bookIsl.userData = { baseY: -0.3, phase: 3.3 };
  bobbingIslands.push(bookIsl);

  // Hai đảo xa phía dưới khung hình (32, -1.2, 20) & (20, -1.1, 32) & (33, -1.5, 33)
  const far1 = addFloatingIsland(32, -1.1, 20, 4.8, 4.0, 6);
  plantSkyTree(0, 0, 0, true, 1.1, far1);
  far1.userData = { baseY: -1.1, phase: 0.9 };
  bobbingIslands.push(far1);

  const far2 = addFloatingIsland(20, -1.2, 32, 4.6, 4.0, 6);
  const miniArch = new THREE.Mesh(track(new THREE.TorusGeometry(1.7, 0.26, 12, 30)), gold);
  miniArch.position.y = 1.6;
  miniArch.rotation.y = -Math.PI / 4;
  far2.add(miniArch);
  far2.userData = { baseY: -1.2, phase: 2.1 };
  bobbingIslands.push(far2);

  const far3 = addFloatingIsland(33.5, -1.4, 33.5, 6.2, 4.8, 7);
  plantSkyTree(-1.5, 0, 1.0, false, 1.2, far3);
  plantSkyTree(1.5, 0, -1.0, true, 0.95, far3);
  far3.userData = { baseY: -1.4, phase: 3.8 };
  bobbingIslands.push(far3);

  // ==================== 4. BIỂN MÂY BỒNG BỀNH TRÔI CHẬM DƯỚI CHÂN ĐẢO ====================
  const cloudPuff = track(new THREE.SphereGeometry(1.5, 14, 10));
  const clouds = [];
  const CLOUD_SPOTS = [
    [-12, -2.6, -4, 1.3], [11, -2.8, -3, 1.15], [-3, -2.5, 12, 1.25],
    [14, -2.9, 14, 1.4], [27, -2.7, 11, 1.2], [11, -2.8, 27, 1.3],
    [28, -2.9, 28, 1.45], [38, -3.1, 27, 1.35], [26, -3.0, 39, 1.25],
    [-8, -3.0, -14, 1.4]
  ];

  CLOUD_SPOTS.forEach(([cx, cy, cz, sc], idx) => {
    const g = new THREE.Group();
    [[0, 0, 0, 1.25], [1.35, -0.15, 0.3, 0.92], [-1.25, -0.2, -0.2, 0.85], [0.3, 0.25, -0.8, 0.78]].forEach(([ox, oy, oz, r]) => {
      const m = new THREE.Mesh(cloudPuff, cloudMat);
      m.position.set(ox, oy, oz);
      m.scale.set(r * 1.25, r * 0.62, r);
      g.add(m);
    });
    g.position.set(cx, cy, cz);
    g.scale.setScalar(sc);
    g.userData = { baseX: cx, baseZ: cz, speed: 0.35 + (idx % 3) * 0.12, phase: idx * 0.85 };
    scene.add(g);
    clouds.push(g);
  });

  // ==================== 5. ĐÈN TRỜI (SKY LANTERNS) BAY LÊN CHẬM Ở RÌA KHUNG ====================
  const lanternBodyGeo = track(new THREE.CylinderGeometry(0.36, 0.26, 0.78, 8));
  const lanterns = [];
  [
    [-11, 2, 9], [10, 3, -10], [28, 1, 13], [13, 2, 28], [34, 1, 26], [26, 2, 35]
  ].forEach(([lx, ly, lz], idx) => {
    const g = new THREE.Group();
    const shell = new THREE.Mesh(lanternBodyGeo, idx % 2 === 0 ? gold : sakura);
    const core = new THREE.Mesh(track(new THREE.SphereGeometry(0.18, 8, 8)), lanternGlow);
    core.position.y = -0.22;
    g.add(shell, core);
    g.position.set(lx, ly, lz);
    g.userData = { baseX: lx, baseZ: lz, y: ly + rand() * 6, speed: 0.42 + (idx % 3) * 0.1, phase: idx * 1.3 };
    scene.add(g);
    lanterns.push(g);
  });

  return {
    update(t, dt) {
      // Đảo vệ tinh nhấp nhô rất êm
      for (const isl of bobbingIslands) {
        const u = isl.userData;
        isl.position.y = u.baseY + Math.sin(t * 0.85 + u.phase) * 0.22;
      }

      // Vòng sóng nước trên hồ sen lan nhẹ
      const rp = (t * 0.45) % 1;
      ripple.scale.setScalar(0.6 + rp * 2.4);
      rippleMat.opacity = (1 - rp) * 0.5;

      // Mây trôi ngang êm dịu dưới chân các đảo
      for (const c of clouds) {
        const u = c.userData;
        c.position.x = u.baseX + Math.sin(t * 0.22 + u.phase) * 2.1;
        c.position.z = u.baseZ + Math.cos(t * 0.18 + u.phase) * 1.4;
      }

      // Đèn trời dâng chậm ở rìa xa
      for (const l of lanterns) {
        const u = l.userData;
        u.y += u.speed * dt;
        if (u.y > 13) u.y = 0.5;
        l.position.y = u.y;
        l.position.x = u.baseX + Math.sin(t * 0.7 + u.phase) * 0.35;
      }
    }
  };
}
