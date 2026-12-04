import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCarTransform } from '../src/components/carMotion.js';

test('computeCarTransform aligns car forward vector (+Z at rotY=0) with movement direction', () => {
  for (const axis of ['x', 'z']) {
    for (const dir of [1, -1]) {
      const a = computeCarTransform({ axis, fixed: 11, lane: 0.8 }, 10, dir);
      const b = computeCarTransform({ axis, fixed: 11, lane: 0.8 }, 10 + dir * 2, dir);

      const moveDx = Math.sign(b.x - a.x);
      const moveDz = Math.sign(b.z - a.z);
      const forwardX = Math.round(Math.sin(a.rotationY)) || 0;
      const forwardZ = Math.round(Math.cos(a.rotationY)) || 0;

      assert.equal(forwardX, moveDx, `axis=${axis} dir=${dir} forwardX`);
      assert.equal(forwardZ, moveDz, `axis=${axis} dir=${dir} forwardZ`);
    }
  }
});
