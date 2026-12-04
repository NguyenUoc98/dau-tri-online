import * as THREE from 'three';

const STAGE_TOP_Y = 4.14;
const BLOCK_W = 2.35;
const BLOCK_D = 2.15;

export const PODIUM_SLOTS = [
  { rank: 2, x: -2.95, height: 2.65, bandColor: 0xb8c2d3, avatarR: 0.72, riseDelay: 0.35 },
  { rank: 1, x: 0, height: 3.85, bandColor: 0xf2a91a, avatarR: 0.88, riseDelay: 0.6 },
  { rank: 3, x: 2.95, height: 1.95, bandColor: 0xd9874a, avatarR: 0.68, riseDelay: 0.1 }
];

/**
 * Tính tiến độ trồi bục [0..1] theo thời gian từ khi vào pha PODIUM (ease-out cubic).
 */
export function computePodiumProgress(elapsedSec, riseDelay, duration = 0.85) {
  if (!Number.isFinite(elapsedSec) || elapsedSec <= riseDelay) return 0;
  const raw = Math.min(1, Math.max(0, (elapsedSec - riseDelay) / duration));
  return 1 - (1 - raw) ** 3;
}

/**
 * Chiếu tọa độ 3D thế giới sang tọa độ 2D trên khung Stage (0..stageW, 0..stageH).
 */
export function projectWorldToStage(worldPos, camera, stageW, stageH) {
  const v = worldPos.clone().project(camera);
  return {
    x: ((v.x + 1) * 0.5) * stageW,
    y: ((-v.y + 1) * 0.5) * stageH
  };
}

function drawAvatarFallback(ctx, name, bandHex) {
  const size = 256;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = '#eef2f9';
  ctx.fillRect(0, 0, size, size);
  if (!name) return;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#4f46e5');
  grad.addColorStop(1, '#7c3aed');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = bandHex;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 5, 0, Math.PI * 2);
  ctx.stroke();

  const ch = (String(name).trim()[0] || 'U').toUpperCase();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 112px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ch, size / 2, size / 2 + 6);
}

/**
 * Tạo vương miện 3D bằng hình khối vàng + ngọc gắn trên đầu hạng 1.
 */
function createCrown3D({ track, mat }) {
  const crown = new THREE.Group();
  const gold = mat(0xf5b31a, { roughness: 0.24, metalness: 0.58 });
  const ruby = mat(0xe5484d, { roughness: 0.2, metalness: 0.25 });
  const sapphire = mat(0x2f6fed, { roughness: 0.2, metalness: 0.25 });

  // Vành đế vương miện
  const band = new THREE.Mesh(track(new THREE.CylinderGeometry(0.48, 0.42, 0.22, 24)), gold);
  band.castShadow = true;
  crown.add(band);

  const rim = new THREE.Mesh(track(new THREE.TorusGeometry(0.45, 0.055, 10, 28)), gold);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = -0.1;
  crown.add(rim);

  // 5 mũi nhọn + viên ngọc trên đỉnh
  const spikeGeo = track(new THREE.ConeGeometry(0.11, 0.38, 8));
  const jewelGeo = track(new THREE.SphereGeometry(0.065, 10, 8));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const r = 0.39;
    const spike = new THREE.Mesh(spikeGeo, gold);
    spike.position.set(Math.sin(a) * r, 0.26, Math.cos(a) * r);
    spike.rotation.z = -Math.sin(a) * 0.16;
    spike.rotation.x = Math.cos(a) * 0.16;
    spike.castShadow = true;
    crown.add(spike);

    const jewel = new THREE.Mesh(jewelGeo, i % 2 === 0 ? ruby : sapphire);
    jewel.position.set(Math.sin(a) * (r + 0.05), 0.46, Math.cos(a) * (r + 0.05));
    crown.add(jewel);
  }

  return crown;
}

/**
 * Tạo cụm bục vinh danh 3D (hạng 2 trái, hạng 1 giữa, hạng 3 phải) + avatar tròn 3D + vương miện 3D.
 */
export function createPodiumGroup({ track, mat }) {
  const group = new THREE.Group();
  group.visible = false;

  const whiteBody = mat(0xffffff, { roughness: 0.45, metalness: 0.02 });
  const softBase = mat(0xf4f7fc, { roughness: 0.7 });
  const navyAccent = mat(0x1f3a8a, { roughness: 0.4, metalness: 0.15 });
  const goldTrim = mat(0xf2a91a, { roughness: 0.28, metalness: 0.45 });

  // Bệ tròn hai tầng đặt trên mái sân khấu trung tâm
  const baseLower = new THREE.Mesh(track(new THREE.CylinderGeometry(5.1, 5.4, 0.28, 48)), softBase);
  baseLower.position.set(0, 3.84, 0);
  baseLower.castShadow = true;
  baseLower.receiveShadow = true;
  group.add(baseLower);

  const baseUpper = new THREE.Mesh(track(new THREE.CylinderGeometry(4.75, 4.9, 0.18, 48)), navyAccent);
  baseUpper.position.set(0, 4.05, 0);
  baseUpper.castShadow = true;
  baseUpper.receiveShadow = true;
  group.add(baseUpper);

  const trimRing = new THREE.Mesh(track(new THREE.TorusGeometry(4.82, 0.045, 10, 64)), goldTrim);
  trimRing.rotation.x = Math.PI / 2;
  trimRing.position.set(0, 4.14, 0);
  group.add(trimRing);

  const slots = PODIUM_SLOTS.map((cfg) => {
    const meshGroup = new THREE.Group();
    meshGroup.position.set(cfg.x, STAGE_TOP_Y, 0);

    const bodyH = cfg.height - 0.24;
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(BLOCK_W, bodyH, BLOCK_D)), whiteBody);
    body.position.y = bodyH / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    meshGroup.add(body);

    const stripe = new THREE.Mesh(track(new THREE.BoxGeometry(BLOCK_W + 0.08, 0.12, BLOCK_D + 0.08)), navyAccent);
    stripe.position.y = bodyH - 0.04;
    stripe.castShadow = true;
    meshGroup.add(stripe);

    const bandMat = mat(cfg.bandColor, { roughness: 0.28, metalness: 0.35 });
    const cap = new THREE.Mesh(track(new THREE.BoxGeometry(BLOCK_W + 0.22, 0.24, BLOCK_D + 0.22)), bandMat);
    cap.position.y = cfg.height - 0.12;
    cap.castShadow = true;
    cap.receiveShadow = true;
    meshGroup.add(cap);

    // Huy hiệu nổi mặt trước (+z) với số vạch hạng (I / II / III)
    const badge = new THREE.Mesh(track(new THREE.CylinderGeometry(0.46, 0.46, 0.09, 32)), bandMat);
    badge.rotation.x = Math.PI / 2;
    badge.position.set(0, bodyH * 0.55, BLOCK_D / 2 + 0.045);
    badge.castShadow = true;
    meshGroup.add(badge);

    const barCount = cfg.rank;
    const barGeo = track(new THREE.BoxGeometry(0.09, 0.44, 0.06));
    const spacing = 0.17;
    for (let b = 0; b < barCount; b++) {
      const bar = new THREE.Mesh(barGeo, navyAccent);
      bar.position.set((b - (barCount - 1) / 2) * spacing, bodyH * 0.55, BLOCK_D / 2 + 0.095);
      meshGroup.add(bar);
    }

    // Huy chương Avatar tròn 3D lơ lửng ngay trên đỉnh bục
    const avatarBaseY = STAGE_TOP_Y + cfg.height + cfg.avatarR + 0.32;
    const avatarGroup = new THREE.Group();
    avatarGroup.position.set(cfg.x, avatarBaseY, 0);

    const coin = new THREE.Mesh(track(new THREE.CylinderGeometry(cfg.avatarR, cfg.avatarR, 0.16, 48)), bandMat);
    coin.rotation.x = Math.PI / 2;
    coin.castShadow = true;
    avatarGroup.add(coin);

    const rim = new THREE.Mesh(track(new THREE.TorusGeometry(cfg.avatarR, 0.085, 14, 48)), bandMat);
    rim.castShadow = true;
    avatarGroup.add(rim);

    let avatarTex = null;
    let avatarCanvas = null;
    let avatarCtx = null;
    if (typeof document !== 'undefined') {
      avatarCanvas = document.createElement('canvas');
      avatarCanvas.width = 256;
      avatarCanvas.height = 256;
      avatarCtx = avatarCanvas.getContext('2d');
      drawAvatarFallback(avatarCtx, '', `#${cfg.bandColor.toString(16).padStart(6, '0')}`);
      avatarTex = track(new THREE.CanvasTexture(avatarCanvas));
      avatarTex.colorSpace = THREE.SRGBColorSpace;
    }

    const avatarMat = track(new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: avatarTex
    }));
    const faceGeo = track(new THREE.CircleGeometry(cfg.avatarR - 0.04, 48));
    const frontFace = new THREE.Mesh(faceGeo, avatarMat);
    frontFace.position.z = 0.086;
    const backFace = new THREE.Mesh(faceGeo, avatarMat);
    backFace.rotation.y = Math.PI;
    backFace.position.z = -0.086;
    avatarGroup.add(frontFace, backFace);

    group.add(meshGroup, avatarGroup);

    return {
      ...cfg,
      meshGroup,
      avatarGroup,
      avatarBaseY,
      avatarMat,
      avatarTex,
      avatarCanvas,
      avatarCtx,
      lastKey: ''
    };
  });

  // Vương miện 3D đặt trên đầu avatar hạng 1
  const crown3d = createCrown3D({ track, mat });
  const rank1 = slots[1];
  const crownBaseY = rank1.avatarBaseY + rank1.avatarR + 0.42;
  crown3d.position.set(rank1.x, crownBaseY, 0);
  group.add(crown3d);

  // Sao/kim cương vàng trang trí bay nhẹ hai bên bục
  const crown = new THREE.Group();
  const gemGeo = track(new THREE.OctahedronGeometry(0.24, 0));
  [
    { x: -4.4, y: 6.2, z: -0.6 },
    { x: 4.4, y: 5.8, z: -0.6 },
    { x: -1.9, y: 8.6, z: -1.4 },
    { x: 1.9, y: 8.6, z: -1.4 }
  ].forEach((pos, idx) => {
    const gem = new THREE.Mesh(gemGeo, goldTrim);
    gem.position.set(pos.x, pos.y, pos.z);
    gem.userData = { baseY: pos.y, phase: idx * 1.1 };
    gem.castShadow = true;
    crown.add(gem);
  });
  group.add(crown);

  // Neo tọa độ ngay trên đỉnh avatar 3D (và trên vương miện 3D với hạng 1)
  const anchors = slots.map((s) => new THREE.Vector3(
    s.x,
    s.avatarBaseY + s.avatarR + (s.rank === 1 ? 1.05 : 0.32),
    0
  ));

  return { group, slots, crown, crown3d, crownBaseY, anchors };
}

/**
 * Cập nhật texture avatar tròn 3D từ danh sách Top 3 [rank1, rank2, rank3].
 */
export function updatePodiumAvatars(podiumObj, podiumList) {
  if (!podiumObj?.slots || typeof document === 'undefined') return;
  // podiumList là [rank1, rank2, rank3]; slots theo thứ tự trái-phải [rank2, rank1, rank3]
  const bySlot = [podiumList?.[1] || null, podiumList?.[0] || null, podiumList?.[2] || null];

  podiumObj.slots.forEach((slot, idx) => {
    const p = bySlot[idx];
    const key = p ? `${p.userId || ''}|${p.nickname || ''}|${p.avatar || ''}` : 'empty';
    if (key === slot.lastKey) return;
    slot.lastKey = key;

    const bandHex = `#${slot.bandColor.toString(16).padStart(6, '0')}`;
    drawAvatarFallback(slot.avatarCtx, p?.nickname || '', bandHex);
    if (slot.avatarTex) slot.avatarTex.needsUpdate = true;

    const rawUrl = String(p?.avatar || '').trim();
    if (!rawUrl || typeof Image === 'undefined') return;

    const src = /^data:image\//i.test(rawUrl)
      ? rawUrl
      : `/api/avatar-proxy?url=${encodeURIComponent(rawUrl)}`;

    const img = new Image();
    img.onload = () => {
      if (slot.lastKey !== key) return;
      const size = 256;
      slot.avatarCtx.clearRect(0, 0, size, size);
      slot.avatarCtx.save();
      slot.avatarCtx.beginPath();
      slot.avatarCtx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
      slot.avatarCtx.clip();
      slot.avatarCtx.drawImage(img, 0, 0, size, size);
      slot.avatarCtx.restore();
      if (slot.avatarTex) slot.avatarTex.needsUpdate = true;
    };
    img.src = src;
  });
}

/**
 * Cập nhật trạng thái hiển thị, độ trồi bục, avatar 3D và vương miện 3D theo thời gian.
 */
export function updatePodiumGroup(podiumObj, elapsedSec, active) {
  podiumObj.group.visible = active;
  if (!active) {
    for (const s of podiumObj.slots) {
      s.meshGroup.scale.y = 0.001;
      s.avatarGroup.scale.setScalar(0.001);
    }
    podiumObj.crown3d.visible = false;
    return;
  }

  for (let i = 0; i < podiumObj.slots.length; i++) {
    const s = podiumObj.slots[i];
    const p = computePodiumProgress(elapsedSec, s.riseDelay, 0.85);
    s.meshGroup.scale.y = Math.max(0.001, p);

    const avP = computePodiumProgress(elapsedSec, s.riseDelay + 0.35, 0.55);
    s.avatarGroup.scale.setScalar(Math.max(0.001, avP));
    const bob = Math.sin(elapsedSec * 2.2 + i * 1.1) * 0.08;
    s.avatarGroup.position.y = s.avatarBaseY + bob;
    s.avatarGroup.rotation.y = Math.sin(elapsedSec * 1.3 + i * 0.9) * 0.22;
  }

  const crownP = computePodiumProgress(elapsedSec, 1.05, 0.5);
  podiumObj.crown3d.visible = crownP > 0.02;
  podiumObj.crown3d.scale.setScalar(Math.max(0.001, crownP));
  podiumObj.crown3d.position.y = podiumObj.crownBaseY + Math.sin(elapsedSec * 2.2 + 1.1) * 0.08;
  podiumObj.crown3d.rotation.y = elapsedSec * 1.1;

  podiumObj.crown.children.forEach((gem) => {
    const { baseY, phase } = gem.userData;
    gem.position.y = baseY + Math.sin(elapsedSec * 2.2 + phase) * 0.18;
    gem.rotation.y = elapsedSec * 1.4 + phase;
  });
}
