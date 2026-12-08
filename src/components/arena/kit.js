import * as THREE from 'three';

/**
 * Bộ dựng hình dùng chung cho các thế giới isometric: cùng "ngữ pháp" với thành phố Trắc nghiệm
 * (nền nhạt, khối trắng viền màu, chi tiết nhỏ) để phần nền không tranh chỗ với thẻ nội dung.
 *
 * Toạ độ trên khung 1080x1920: quanh (-5,-5) là đỉnh màn hình, (0,0) là sau thẻ đề,
 * quanh (21,21) là khoảng trống nửa dưới.
 */
export function createKit({ scene, mat, box, track }) {
  const add = (geo, material, x, y, z, parent = scene) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  /** Mảng phẳng nằm trên mặt đất */
  const flat = (w, d, material, x, z, y = 0.02) => {
    const m = add(track(new THREE.PlaneGeometry(w, d)), material, x, y, z);
    m.rotation.x = -Math.PI / 2;
    m.castShadow = false;
    return m;
  };

  const disc = (r, material, x, z, y = 0.03) => {
    const m = add(track(new THREE.CircleGeometry(r, 48)), material, x, y, z);
    m.rotation.x = -Math.PI / 2;
    m.castShadow = false;
    return m;
  };

  const cyl = (rTop, rBottom, h, material, x, y, z, sides = 24, parent = scene) =>
    add(track(new THREE.CylinderGeometry(rTop, rBottom, h, sides)), material, x, y, z, parent);

  const trunkGeo = track(new THREE.CylinderGeometry(0.09, 0.12, 0.9, 6));
  const leafGeo = track(new THREE.SphereGeometry(0.62, 14, 10));
  const tree = (x, z, leaf, trunk, scale = 1) => {
    add(trunkGeo, trunk, x, 0.45 * scale, z).scale.setScalar(scale);
    add(leafGeo, leaf, x, 1.25 * scale, z).scale.setScalar(scale);
  };

  /** Toà nhà trắng, một viền màu gần nóc và dải cửa sổ mờ ở hai mặt nhìn thấy */
  const building = (x, z, w, d, h, { wall, trim, glass }) => {
    box(w, h, d, wall, x, h / 2, z);
    box(w + 0.04, 0.22, d + 0.04, trim, x, h - 0.3, z);
    for (let y = 0.8; y < h - 0.7; y += 1.1) {
      box(w * 0.74, 0.34, 0.05, glass, x, y, z + d / 2 + 0.02);
      box(0.05, 0.34, d * 0.74, glass, x + w / 2 + 0.02, y, z);
    }
  };

  /** Lấp một ô đất bằng n x n công trình; `make(x, z, w, d)` tự quyết kiểu công trình */
  const fillBlock = (x0, x1, z0, z1, n, rand, make) => {
    const cw = (x1 - x0) / n;
    const cd = (z1 - z0) / n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        make(x0 + cw * (i + 0.5), z0 + cd * (j + 0.5), cw * (0.55 + rand() * 0.25), cd * (0.55 + rand() * 0.25));
      }
    }
  };

  /** Lưới lối đi giống bố cục đường phố của thành phố Trắc nghiệm */
  const paths = (material, width = 3.4) => {
    [-14, 11, 30].forEach((x) => flat(width, 170, material, x, 0, 0.01));
    [-12, 11, 30].forEach((z) => flat(170, width, material, 0, z, 0.012));
  };

  return { add, flat, disc, cyl, tree, building, fillBlock, paths };
}
