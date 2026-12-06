import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildWorld } from '../src/components/arena/index.js';

function makeSeeded(seed = 20261127) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const PALETTES = {
  quiz: {
    ground: 0xe9eef6, road: 0xdbe2ee, plaza: 0xf3f6fb, stageTrim: 0x1f3a8a,
    stagePanels: [0xe5484d, 0x2f6fed, 0xf2a91a, 0x22a565],
    accentMats: [0x1f3a8a, 0x2f6fed, 0xf2a91a, 0x22a565, 0xd5dce8],
    cars: [0xe5484d, 0x2f6fed, 0xf2a91a, 0x22a565, 0xffffff, 0x8b5cf6]
  },
  word_scramble: {
    ground: 0xeee8fb, road: 0xe1d8f4, plaza: 0xf8f5ff, stageTrim: 0x5b21b6,
    stagePanels: [0x7c3aed, 0xd946ef, 0x6366f1, 0xf59e0b],
    accentMats: [0x5b21b6, 0x7c3aed, 0xd946ef, 0xf59e0b, 0xd5dce8],
    cars: [0x7c3aed, 0xd946ef, 0x6366f1, 0xf59e0b, 0xffffff, 0xa855f7]
  },
  vi_to_en: {
    ground: 0xe3f4f1, road: 0xcfe8e3, plaza: 0xf4fbf9, stageTrim: 0x115e59,
    stagePanels: [0xf97316, 0x0d9488, 0x10b981, 0x0284c7],
    accentMats: [0x115e59, 0x0d9488, 0x10b981, 0xf97316, 0xd5dce8],
    cars: [0x0d9488, 0x10b981, 0xf97316, 0x0284c7, 0xffffff, 0x14b8a6]
  },
  hidden_word: {
    ground: 0xf7ecdf, road: 0xead8c3, plaza: 0xfef9f2, stageTrim: 0x9a3412,
    stagePanels: [0x1e293b, 0xea580c, 0xf59e0b, 0x1e293b],
    accentMats: [0x9a3412, 0xea580c, 0xf59e0b, 0x1e293b, 0xd5dce8],
    cars: [0xea580c, 0xf59e0b, 0x1e293b, 0xd97706, 0xffffff, 0xfbbf24]
  }
};

test('buildWorld builds 4 distinct Three.js 3D worlds and animates cleanly without NaN transforms', () => {
  const counts = {};

  for (const mode of ['quiz', 'word_scramble', 'vi_to_en', 'hidden_word']) {
    const scene = new THREE.Scene();
    const hemi = new THREE.HemisphereLight(0xffffff, 0xd6deec, 1.9);
    scene.add(hemi);
    const disposables = [];
    const track = (obj) => { disposables.push(obj); return obj; };
    const mat = (color, extra = {}) => track(new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...extra }));
    const box = (w, h, d, material, x, y, z) => {
      const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), material);
      m.position.set(x, y, z);
      scene.add(m);
      return m;
    };

    const world = buildWorld(mode, {
      scene,
      mat,
      box,
      track,
      rand: makeSeeded(),
      pal: PALETTES[mode],
      hemi
    });

    assert.equal(typeof world?.update, 'function', `Expected update() on ${mode} world`);
    assert.ok(scene.children.length > 20, `Expected populated 3D scene for ${mode}`);
    assert.ok(disposables.length > 15, `Expected tracked disposables for ${mode}`);
    counts[mode] = scene.children.length;

    // Step animation frames
    for (let step = 1; step <= 5; step++) {
      world.update(step * 0.5, 0.016);
    }

    scene.traverse((obj) => {
      assert.ok(Number.isFinite(obj.position.x) && Number.isFinite(obj.position.y) && Number.isFinite(obj.position.z), `Non-finite position in ${mode}`);
      assert.ok(Number.isFinite(obj.rotation.x) && Number.isFinite(obj.rotation.y) && Number.isFinite(obj.rotation.z), `Non-finite rotation in ${mode}`);
    });

    for (const d of disposables) d.dispose?.();
  }

  // Distinct scene structures across modes
  assert.notEqual(counts.quiz, counts.word_scramble);
  assert.notEqual(counts.word_scramble, counts.vi_to_en);
  assert.notEqual(counts.vi_to_en, counts.hidden_word);
});
