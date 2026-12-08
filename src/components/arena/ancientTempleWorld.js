import * as THREE from 'three';
import { createKit } from './kit.js';

/** Thế giới "Đền Cổ" cho chế độ Lật ô chữ: đền đá kem, kim tự tháp bậc, hàng cột và ốc đảo. */
export function buildAncientTempleWorld(ctx) {
  const { scene, mat, box, track, rand, pal, hemi } = ctx;
  if (hemi) {
    hemi.color.setHex(0xffffff);
    hemi.groundColor.setHex(0xeeddc4);
  }
  const kit = createKit(ctx);

  const cream = mat(0xfffbf3);
  const stone = mat(0xf4e3c8);
  const stoneDeep = mat(0xe8cfa6);
  const terracotta = mat(0xf7bb8a);
  const trim = mat(0xc9702f);
  const gold = mat(0xf7bd45, { roughness: 0.4 });
  const leaf = mat(0x7cc48a);
  const trunk = mat(0xc9a883);
  const water = mat(0xaedcee, { roughness: 0.3 });
  const lawn = mat(0xe2edcf);

  kit.flat(260, 260, mat(pal.ground), 0, 0, 0);
  kit.paths(mat(pal.road), 2.8);
  kit.flat(17, 13, mat(pal.plaza), 0, 0);

  // Đền trung tâm (mặt trên cao ~3.45 để khớp bục vinh danh)
  box(12.4, 1.1, 8.9, stone, 0, 0.55, 0);
  box(11.4, 2.1, 7.9, cream, 0, 2.15, 0);
  box(11.46, 0.28, 7.96, trim, 0, 2.85, 0);
  box(11.2, 0.25, 7.7, stone, 0, 3.32, 0);
  for (let i = 0; i < 6; i++) kit.cyl(0.26, 0.3, 2.1, stone, -4.5 + i * 1.8, 2.15, 4.2, 14);
  for (let s = 0; s < 3; s++) box(3 - s * 0.3, 0.36, 0.5, cream, 0, 0.18 + s * 0.36, 5.7 - s * 0.5);

  const pyramid = (x, z, base, levels, step = 0.9) => {
    for (let i = 0; i < levels; i++) {
      const s = base * (1 - (i / levels) * 0.78);
      box(s, step, s, i % 2 ? stone : cream, x, i * step + step / 2, z);
    }
    kit.add(track(new THREE.ConeGeometry(base * 0.12, 0.9, 4)), gold, x, levels * step + 0.45, z).rotation.y = Math.PI / 4;
  };
  pyramid(-7.5, -7.5, 7, 6); // điểm nhấn ở đỉnh màn hình

  const house = (x, z, w, d) => {
    const h = 1.1 + rand() * 2.2;
    box(w, h, d, cream, x, h / 2, z);
    box(w + 0.2, 0.22, d + 0.2, rand() < 0.35 ? terracotta : stoneDeep, x, h + 0.08, z);
    box(0.7, 0.9, 0.05, stoneDeep, x, 0.45, z + d / 2 + 0.02);
  };
  [[15, 28, -9.5, 8.5], [-30, -18, -9.5, 8.5], [-30, -18, 15, 28], [33.6, 47, 15, 26.4], [15, 26.4, 33.6, 47], [15, 28, -29, -15.5]]
    .forEach(([x0, x1, z0, z1]) => kit.fillBlock(x0, x1, z0, z1, 2, rand, house));
  [[-11.5, 8.5, -29, -15.5], [-12, 8.5, 33.6, 47], [33.6, 47, -10, 8.5]]
    .forEach(([x0, x1, z0, z1]) => kit.fillBlock(x0, x1, z0, z1, 3, rand, house));
  pyramid(39.5, 39.5, 9, 6);

  const column = (x, z, h = 2.6) => {
    box(0.9, 0.22, 0.9, stoneDeep, x, 0.11, z);
    kit.cyl(0.28, 0.34, h, cream, x, 0.22 + h / 2, z, 14);
    box(0.85, 0.24, 0.85, stone, x, 0.34 + h, z);
  };
  [-9, -9, -9].forEach((x, i) => column(x, -2.5 + i * 2.8));

  const frondGeo = track(new THREE.SphereGeometry(0.75, 10, 6));
  frondGeo.scale(1.35, 0.14, 0.42);
  frondGeo.translate(0.85, 0, 0);
  const palm = (x, z, scale = 1) => {
    const g = new THREE.Group();
    kit.cyl(0.13, 0.2, 2.4, trunk, 0, 1.2, 0, 7, g);
    for (let i = 0; i < 6; i++) {
      const frond = kit.add(frondGeo, leaf, 0, 2.45, 0, g);
      frond.rotation.set(0, (i / 6) * Math.PI * 2, -0.28);
    }
    g.position.set(x, 0, z);
    g.scale.setScalar(scale);
    scene.add(g);
  };

  // Ốc đảo và hàng cột ở nửa dưới màn hình
  kit.flat(14.5, 14.5, stone, 20.5, 20.5, 0.02);
  kit.disc(5.4, lawn, 20.5, 20.5);
  kit.disc(2.9, water, 20.5, 20.5, 0.045);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.4;
    column(20.5 + Math.cos(a) * 6.4, 20.5 + Math.sin(a) * 6.4, 1.5 + (k % 3) * 0.35);
  }
  [[17.2, 17.6], [24.2, 23.4], [17.4, 23.8], [23.8, 17]].forEach(([x, z]) => palm(x, z, 0.9 + rand() * 0.2));
  for (let i = -10; i <= 62; i += 6) {
    if (Math.abs(i - 11) < 3 || Math.abs(i - 30) < 3) continue;
    palm(i, 27.4, 0.75);
    palm(27.4, i, 0.75);
  }

  // Viên ngọc trên đỉnh kim tự tháp và trên nóc đền
  const gemGeo = track(new THREE.OctahedronGeometry(0.55));
  const gems = [[-7.5, 7.3, -7.5], [-3, 4.4, 0], [3, 4.4, 0]].map(([x, y, z], i) => ({
    mesh: kit.add(gemGeo, gold, x, y, z),
    baseY: y,
    phase: i * 1.7
  }));

  return {
    update(t) {
      for (const gem of gems) {
        gem.mesh.position.y = gem.baseY + Math.sin(t * 1.6 + gem.phase) * 0.22;
        gem.mesh.rotation.y = t * 0.8 + gem.phase;
      }
    }
  };
}
