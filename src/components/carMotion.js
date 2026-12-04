/**
 * Tính vị trí (x, z) và góc quay rotationY cho xe có đầu hướng +Z ở góc 0.
 * - road.axis === 'x': x cố định, xe chạy dọc trục Z
 * - road.axis === 'z': z cố định, xe chạy dọc trục X
 */
export function computeCarTransform(road, pos, dir) {
  const isFixedX = road.axis === 'x';
  return {
    x: isFixedX ? road.fixed + road.lane : pos,
    z: isFixedX ? pos : road.fixed + road.lane,
    rotationY: (isFixedX ? 0 : Math.PI / 2) + (dir < 0 ? Math.PI : 0)
  };
}
