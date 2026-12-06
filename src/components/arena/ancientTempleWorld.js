import * as THREE from 'three';

/**
 * Thế giới "Đền Cổ & Ốc Đảo Giải Mã Kho Báu" cho chế độ Lật ô chữ (hidden_word):
 * Cồn cát vàng ấm, đền bậc thang trung tâm, kim tự tháp, cột đá obelisk khắc cổ ngữ,
 * ốc đảo ngọc bích với hàng cọ xanh, đĩa la bàn cổ xoay tròn và tinh thể lơ lửng.
 */
export function buildAncientTempleWorld({ scene, mat, box, track, rand, hemi }) {
  if (hemi) {
    hemi.color.setHex(0xfff8eb);
    hemi.groundColor.setHex(0xe8cfa8);
  }

  const sandLight = mat(0xf6e7ce, { roughness: 0.92 });
  const sandWarm = mat(0xeed7b5, { roughness: 0.9 });
  const sandstone = mat(0xe5c596, { roughness: 0.82 });
  const sandstoneDark = mat(0xc79c63, { roughness: 0.85 });
  const slate = mat(0x1e293b, { roughness: 0.55 });
  const amber = mat(0xea580c, { roughness: 0.45 });
  const gold = mat(0xf59e0b, { roughness: 0.3, metalness: 0.35 });
  const glowGold = track(new THREE.MeshBasicMaterial({ color: 0xfef08a }));
  const oasisWater = mat(0x38bdf8, { roughness: 0.25 });
  const palmLeaf = mat(0x3ca35c, { roughness: 0.72 });
  const palmTrunk = mat(0x9a6b43, { roughness: 0.85 });

  // Nền cát sa mạc vàng sáng dịu
  const desert = new THREE.Mesh(track(new THREE.PlaneGeometry(260, 260)), sandLight);
  desert.rotation.x = -Math.PI / 2;
  desert.receiveShadow = true;
  scene.add(desert);

  // Những đồi cát thoải mềm ở xa
  const duneGeo = track(new THREE.CylinderGeometry(6, 13, 2.2, 24));
  [
    [-26, -24, 1.4], [28, -24, 1.3], [-28, 22, 1.2], [44, 16, 1.5], [16, 46, 1.4], [46, 42, 1.6]
  ].forEach(([x, z, s]) => {
    const d = new THREE.Mesh(duneGeo, sandWarm);
    d.position.set(x, 0.7, z);
    d.scale.set(s, 0.7, s * 0.85);
    d.receiveShadow = true;
    scene.add(d);
  });

  // Đại lộ đá cổ lát thẳng tới Đền Bậc Thang trung tâm
  for (let k = -6; k <= 14; k++) {
    if (Math.abs(k) < 2) continue;
    box(4.2, 0.14, 2.6, sandstone, 0, 0.07, k * 3.2);
    box(2.6, 0.14, 4.2, sandstone, k * 3.2, 0.07, 0);
  }

  // Quảng trường La Bàn Cổ ngay phía trước camera (x = 21, z = 21)
  const compassBase = new THREE.Mesh(track(new THREE.CylinderGeometry(8.5, 9.0, 0.28, 48)), sandstone);
  compassBase.position.set(21, 0.14, 21);
  compassBase.receiveShadow = true;
  scene.add(compassBase);

  const outerDial = new THREE.Group();
  const ring1 = new THREE.Mesh(track(new THREE.RingGeometry(6.2, 7.3, 36)), slate);
  ring1.rotation.x = -Math.PI / 2;
  outerDial.add(ring1);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const mark = new THREE.Mesh(track(new THREE.BoxGeometry(0.55, 0.12, 1.1)), gold);
    mark.position.set(Math.cos(a) * 6.75, 0.06, Math.sin(a) * 6.75);
    mark.rotation.y = -a;
    outerDial.add(mark);
  }
  outerDial.position.set(21, 0.3, 21);
  scene.add(outerDial);

  const innerDial = new THREE.Group();
  const ring2 = new THREE.Mesh(track(new THREE.RingGeometry(3.6, 4.6, 28)), amber);
  ring2.rotation.x = -Math.PI / 2;
  innerDial.add(ring2);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const pointer = new THREE.Mesh(track(new THREE.ConeGeometry(0.45, 1.2, 4)), gold);
    pointer.rotation.x = Math.PI / 2;
    pointer.rotation.z = -a;
    pointer.position.set(Math.cos(a) * 4.1, 0.08, Math.sin(a) * 4.1);
    innerDial.add(pointer);
  }
  innerDial.position.set(21, 0.32, 21);
  scene.add(innerDial);

  // Sân khấu trung tâm: Đền Bậc Thang Ziggurat 3 cấp bằng đá sa thạch & viền hổ phách (cao ~3.45 khớp podium3d)
  box(13.2, 1.15, 9.6, sandstoneDark, 0, 0.58, 0);
  box(12.0, 1.15, 8.5, sandstone, 0, 1.72, 0);
  box(11.0, 1.1, 7.5, mat(0xfaf3e3), 0, 2.84, 0);
  box(11.18, 0.24, 7.68, slate, 0, 3.45, 0);
  // Bậc thang dẫn lên mặt trước đền
  box(3.6, 0.75, 1.2, gold, 0, 0.38, 5.1);
  box(3.2, 1.5, 1.0, gold, 0, 0.75, 4.35);
  box(2.8, 2.25, 0.9, gold, 0, 1.12, 3.75);

  // 4 Đài lửa thần ở 4 góc đền trung tâm
  const flames = [];
  const flameGeo = track(new THREE.OctahedronGeometry(0.46, 0));
  [[-6.1, -4.3], [6.1, -4.3], [-6.1, 4.3], [6.1, 4.3]].forEach(([x, z], idx) => {
    box(1.1, 2.4, 1.1, slate, x, 1.2, z);
    box(1.35, 0.32, 1.35, gold, x, 2.52, z);
    const fl = new THREE.Mesh(flameGeo, idx % 2 === 0 ? amber : glowGold);
    fl.position.set(x, 3.15, z);
    fl.userData = { baseY: 3.15, phase: idx * 1.3 };
    scene.add(fl);
    flames.push(fl);
  });

  // Helper dựng Kim Tự Tháp bậc thang
  const addSteppedPyramid = (x, z, base = 9, levels = 5) => {
    for (let i = 0; i < levels; i++) {
      const s = base * (1 - i * 0.17);
      const h = 1.15;
      box(s, h, s, i % 2 === 0 ? sandstone : sandstoneDark, x, i * h + h / 2, z);
    }
    const cap = new THREE.Mesh(track(new THREE.ConeGeometry(base * 0.16, 1.4, 4)), gold);
    cap.rotation.y = Math.PI / 4;
    cap.position.set(x, levels * 1.15 + 0.7, z);
    cap.castShadow = true;
    scene.add(cap);
  };

  addSteppedPyramid(-18, -14, 10.5, 5);
  addSteppedPyramid(20, -16, 9.2, 4);
  addSteppedPyramid(36, 30, 11.0, 5);

  // Helper dựng cột đá Obelisk + tinh thể vàng bay lơ lửng trên đỉnh
  const relics = [];
  const relicGeo = track(new THREE.OctahedronGeometry(0.62, 0));
  const addObelisk = (x, z, h = 5.4) => {
    box(1.6, 0.7, 1.6, sandstoneDark, x, 0.35, z);
    const shaft = new THREE.Mesh(track(new THREE.CylinderGeometry(0.48, 0.72, h, 4)), slate);
    shaft.rotation.y = Math.PI / 4;
    shaft.position.set(x, 0.7 + h / 2, z);
    shaft.castShadow = true;
    scene.add(shaft);

    const gem = new THREE.Mesh(relicGeo, gold);
    gem.position.set(x, 0.7 + h + 1.05, z);
    gem.castShadow = true;
    gem.userData = { baseY: 0.7 + h + 1.05, phase: x * 0.3 + z * 0.2 };
    scene.add(gem);
    relics.push(gem);
  };

  [[-10, 9, 4.8], [10, 9, 4.8], [13, 21, 5.6], [21, 13, 5.6], [29, 21, 5.2], [21, 29, 5.2], [-14, 24, 5.0]].forEach(([x, z, h]) => {
    addObelisk(x, z, h);
  });

  // Cổng đá cổ & hàng cột đền Hy Lạp/Ai Cập
  const colGeo = track(new THREE.CylinderGeometry(0.45, 0.5, 4.2, 12));
  const addRuinsArch = (x, z, rotY = 0) => {
    const g = new THREE.Group();
    const c1 = new THREE.Mesh(colGeo, sandstone);
    c1.position.set(-1.8, 2.1, 0);
    c1.castShadow = true;
    const c2 = new THREE.Mesh(colGeo, sandstone);
    c2.position.set(1.8, 2.1, 0);
    c2.castShadow = true;
    const lintel = new THREE.Mesh(track(new THREE.BoxGeometry(4.6, 0.65, 1.1)), sandstoneDark);
    lintel.position.set(0, 4.5, 0);
    lintel.castShadow = true;
    g.add(c1, c2, lintel);
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    scene.add(g);
  };

  addRuinsArch(0, 13.5, 0);
  addRuinsArch(13.5, 0, Math.PI / 2);
  addRuinsArch(31, 12, 0.4);
  addRuinsArch(12, 33, -0.3);

  // Ốc đảo xanh mát với hồ nước ngọc & cây cọ sa mạc + rương kho báu
  const oasis = new THREE.Mesh(track(new THREE.CircleGeometry(5.6, 36)), oasisWater);
  oasis.rotation.x = -Math.PI / 2;
  oasis.position.set(-5, 0.03, 26);
  scene.add(oasis);

  const oasisRim = new THREE.Mesh(track(new THREE.RingGeometry(5.5, 6.8, 36)), mat(0xcce8c9));
  oasisRim.rotation.x = -Math.PI / 2;
  oasisRim.position.set(-5, 0.02, 26);
  scene.add(oasisRim);

  const palmTrunkGeo = track(new THREE.CylinderGeometry(0.14, 0.24, 3.2, 7));
  const frondGeo = track(new THREE.ConeGeometry(0.55, 2.1, 5));
  const plantPalm = (x, z) => {
    const g = new THREE.Group();
    const tr = new THREE.Mesh(palmTrunkGeo, palmTrunk);
    tr.position.y = 1.6;
    tr.rotation.z = (rand() - 0.5) * 0.16;
    tr.castShadow = true;
    g.add(tr);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const fr = new THREE.Mesh(frondGeo, palmLeaf);
      fr.position.set(Math.cos(a) * 0.85, 3.15, Math.sin(a) * 0.85);
      fr.rotation.z = -Math.PI / 2.6;
      fr.rotation.y = -a;
      fr.castShadow = true;
      g.add(fr);
    }
    g.position.set(x, 0, z);
    g.scale.setScalar(0.85 + rand() * 0.35);
    scene.add(g);
  };

  [
    [-11, 24], [-8, 31], [1, 28], [-3, 20], [16, 7], [7, 17],
    [28, 15], [15, 28], [33, 38], [39, 21], [-16, 4], [5, -14]
  ].forEach(([x, z]) => plantPalm(x, z));

  // Rương kho báu hé mở vàng lấp lánh bên ốc đảo & chân đền
  [[2, 24], [18, 18], [24, 18]].forEach(([x, z], idx) => {
    box(1.3, 0.75, 0.95, palmTrunk, x, 0.38, z);
    box(1.34, 0.25, 0.99, gold, x, 0.85, z);
    const glint = new THREE.Mesh(track(new THREE.SphereGeometry(0.28, 10, 8)), glowGold);
    glint.position.set(x, 0.78 + (idx % 2) * 0.05, z);
    scene.add(glint);
  });

  return {
    update(t) {
      outerDial.rotation.y = t * 0.22;
      innerDial.rotation.y = -t * 0.38;

      for (const gem of relics) {
        const u = gem.userData;
        gem.position.y = u.baseY + Math.sin(t * 1.9 + u.phase) * 0.35;
        gem.rotation.y = t * 1.1 + u.phase;
      }

      for (const fl of flames) {
        const u = fl.userData;
        const pulse = 0.88 + Math.sin(t * 7 + u.phase) * 0.18;
        fl.scale.set(pulse, 1 + Math.cos(t * 9 + u.phase) * 0.24, pulse);
        fl.position.y = u.baseY + Math.sin(t * 6 + u.phase) * 0.08;
      }
    }
  };
}
