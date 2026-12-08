import * as THREE from 'three';
import { createKit } from './kit.js';

/** Thế giới "Vườn Thư Viện" cho chế độ Sắp xếp từ: thư viện mái vòm, chồng sách, khối chữ cái. */
export function buildLibraryWorkshopWorld(ctx) {
  const { scene, mat, box, track, rand, pal, hemi } = ctx;
  if (hemi) {
    hemi.color.setHex(0xffffff);
    hemi.groundColor.setHex(0xdad5ee);
  }
  const kit = createKit(ctx);

  const white = mat(0xfaf9ff);
  const soft = mat(0xefecf9);
  const glass = mat(0xd3cdea);
  const violet = mat(0x8b5cf6);
  const violetDark = mat(pal.stageTrim);
  const lilac = mat(0xc4b5fd);
  const periwinkle = mat(0xa5b4fc);
  const gold = mat(0xf5c35b, { roughness: 0.45 });
  const leaf = mat(0xb7a4f0);
  const blossom = mat(0xf3c4e1);
  const trunk = mat(0xbdb5d3);
  const lawn = mat(0xe3dcf7);
  const water = mat(0xb9d4f8, { roughness: 0.3 });
  const trims = [violet, lilac, periwinkle, blossom];

  kit.flat(260, 260, mat(pal.ground), 0, 0, 0);
  kit.paths(mat(pal.road));
  kit.flat(17, 13, mat(pal.plaza), 0, 0);

  // Thư viện trung tâm (mặt trên cao ~3.45 để khớp bục vinh danh)
  box(11, 3.2, 7.5, white, 0, 1.6, 0);
  box(11.06, 0.3, 7.56, violetDark, 0, 2.85, 0);
  box(11.2, 0.25, 7.7, soft, 0, 3.32, 0);
  for (let i = 0; i < 6; i++) kit.cyl(0.22, 0.22, 2.7, soft, -4.4 + i * 1.76, 1.35, 4.1, 16);
  box(11, 0.25, 1.1, soft, 0, 0.12, 4.4);

  // Mái vòm phía sau: điểm nhấn ở đỉnh màn hình
  kit.cyl(2.5, 2.5, 2.4, white, -6.5, 1.2, -6.5, 32);
  kit.cyl(2.6, 2.6, 0.25, violetDark, -6.5, 2.45, -6.5, 32);
  kit.add(track(new THREE.SphereGeometry(2.4, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2)), lilac, -6.5, 2.55, -6.5);
  kit.add(track(new THREE.OctahedronGeometry(0.4)), gold, -6.5, 5.3, -6.5);

  // Chồng sách: bìa màu nhạt, ruột trắng
  const book = (x, y, z, w, d, cover, turn) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = turn;
    kit.add(track(new THREE.BoxGeometry(w, 0.16, d)), cover, 0, 0.08, 0, g);
    kit.add(track(new THREE.BoxGeometry(w - 0.22, 0.34, d - 0.14)), white, 0.05, 0.33, 0, g);
    kit.add(track(new THREE.BoxGeometry(w, 0.16, d)), cover, 0, 0.58, 0, g);
    scene.add(g);
  };
  const stack = (x, z, count = 3, size = 1) => {
    for (let i = 0; i < count; i++) {
      book(x, i * 0.66, z, (2.8 - i * 0.25) * size, (2.1 - i * 0.18) * size, trims[Math.floor(rand() * trims.length)], (rand() - 0.5) * 0.5);
    }
  };

  // Khối chữ cái trên nóc thư viện và quanh vườn
  const letterTexture = (letter) => {
    if (typeof document === 'undefined') return null; // chạy trong test Node
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const g = canvas.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#7c3aed';
    g.font = '800 84px "Be Vietnam Pro", system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(letter, 64, 70);
    const texture = track(new THREE.CanvasTexture(canvas));
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  };
  const cubeGeo = track(new THREE.BoxGeometry(1.3, 1.3, 1.3));
  const cubes = [];
  const letterCube = (letter, x, y, z, scale = 1, floating = false) => {
    const face = mat(0xffffff, { map: letterTexture(letter) });
    const m = kit.add(cubeGeo, face, x, y, z);
    m.scale.setScalar(scale);
    if (floating) cubes.push({ mesh: m, baseY: y, phase: cubes.length * 1.4 });
    else m.rotation.y = (rand() - 0.5) * 0.7;
  };
  ['C', 'H', 'Ữ'].forEach((l, i) => letterCube(l, -2.8 + i * 2.8, 4.5, 0, 1, true));

  const pick = () => trims[Math.floor(rand() * trims.length)];
  const hall = (x, z, w, d) => kit.building(x, z, w, d, 1.4 + rand() * 3, { wall: white, trim: pick(), glass });
  [[15, 28, -9.5, 8.5], [-30, -18, -9.5, 8.5], [-30, -18, 15, 28], [33.6, 47, 15, 26.4], [15, 26.4, 33.6, 47], [15, 28, -29, -15.5]]
    .forEach(([x0, x1, z0, z1]) => kit.fillBlock(x0, x1, z0, z1, 2, rand, hall));
  [[-11.5, 8.5, -29, -15.5], [-12, 8.5, 33.6, 47], [33.6, 47, -10, 8.5]]
    .forEach(([x0, x1, z0, z1]) => kit.fillBlock(x0, x1, z0, z1, 3, rand, hall));
  stack(-9, 1, 4);
  stack(8.4, -6, 3);

  // Vườn đọc sách ở nửa dưới màn hình: sân tròn, hồ gương, cây tím, sách và khối chữ
  kit.flat(14.5, 14.5, lawn, 20.5, 20.5);
  kit.disc(5, mat(pal.plaza), 20.5, 20.5);
  kit.disc(2.8, water, 20.5, 20.5, 0.045);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2 + 0.26;
    kit.tree(20.5 + Math.cos(a) * 6.3, 20.5 + Math.sin(a) * 6.3, k % 3 === 0 ? blossom : leaf, trunk, 0.9 + rand() * 0.25);
  }
  stack(16.8, 24.2, 3, 0.8);
  stack(24.4, 16.8, 2, 0.8);
  letterCube('A', 36.5, 0.65, 36.5);
  letterCube('B', 38.4, 0.65, 35.2, 0.85);
  letterCube('C', 37.2, 1.8, 36, 0.75);
  stack(41, 41, 5, 1.3);
  kit.flat(14, 14, lawn, 40, 40);

  for (let i = -10; i <= 62; i += 4) {
    if (Math.abs(i - 11) < 3 || Math.abs(i - 30) < 3) continue;
    kit.tree(i, 27.4, leaf, trunk, 0.85);
    kit.tree(27.4, i, leaf, trunk, 0.85);
  }

  return {
    update(t) {
      for (const c of cubes) {
        c.mesh.position.y = c.baseY + Math.sin(t * 1.1 + c.phase) * 0.22;
        c.mesh.rotation.y = Math.sin(t * 0.5 + c.phase) * 0.4;
      }
    }
  };
}
