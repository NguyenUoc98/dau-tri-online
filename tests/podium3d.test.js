import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  PODIUM_SLOTS,
  computePodiumProgress,
  projectWorldToStage,
  createPodiumGroup,
  updatePodiumGroup
} from '../src/components/podium3d.js';

test('PODIUM_SLOTS defines ranks 2, 1, 3 left-to-right with rank 1 tallest', () => {
  assert.deepEqual(PODIUM_SLOTS.map((s) => s.rank), [2, 1, 3]);
  assert.ok(PODIUM_SLOTS[0].x < PODIUM_SLOTS[1].x);
  assert.ok(PODIUM_SLOTS[1].x < PODIUM_SLOTS[2].x);
  assert.ok(PODIUM_SLOTS[1].height > PODIUM_SLOTS[0].height);
  assert.ok(PODIUM_SLOTS[0].height > PODIUM_SLOTS[2].height);
});

test('computePodiumProgress clamps to [0, 1] and eases out', () => {
  assert.equal(computePodiumProgress(-1, 0.2, 0.8), 0);
  assert.equal(computePodiumProgress(0.1, 0.2, 0.8), 0);
  const mid = computePodiumProgress(0.6, 0.2, 0.8);
  assert.ok(mid > 0.5 && mid < 1);
  assert.equal(computePodiumProgress(2.0, 0.2, 0.8), 1);
});

test('projectWorldToStage maps origin to stage center', () => {
  const cam = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 100);
  cam.position.set(0, 0, 10);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  const pt = projectWorldToStage(new THREE.Vector3(0, 0, 0), cam, 1080, 1920);
  assert.ok(Math.abs(pt.x - 540) < 0.01);
  assert.ok(Math.abs(pt.y - 960) < 0.01);
});

test('createPodiumGroup and updatePodiumGroup animate slots and visibility', () => {
  const tracked = [];
  const track = (obj) => { tracked.push(obj); return obj; };
  const mat = (color, extra = {}) => track(new THREE.MeshStandardMaterial({ color, ...extra }));
  const podium = createPodiumGroup({ track, mat });

  assert.equal(podium.slots.length, 3);
  assert.equal(podium.anchors.length, 3);
  assert.ok(podium.crown3d, 'has 3D crown mesh group');
  assert.ok(podium.slots.every((s) => s.avatarGroup && s.avatarMat));
  assert.ok(tracked.length > 0);

  updatePodiumGroup(podium, 0, false);
  assert.equal(podium.group.visible, false);

  updatePodiumGroup(podium, 3, true);
  assert.equal(podium.group.visible, true);
  assert.ok(podium.slots[1].meshGroup.scale.y > 0.99);
  assert.ok(podium.slots[1].avatarGroup.scale.x > 0.99);
  assert.ok(podium.crown3d.visible);
});
