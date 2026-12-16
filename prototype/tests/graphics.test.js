import * as THREE from 'three';
import { SceneAOPass } from '../src/graphics.js';
import { QUALITY } from '../src/quality.js';

test('GTAO 계산에서 반투명·스프라이트·잘린(클리핑) 메시는 빼고, 끝나면 되돌린다', () => {
  const scene = new THREE.Scene();
  const opaque = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ transparent: true }));
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial());
  const half = new THREE.Mesh(new THREE.SphereGeometry(), new THREE.MeshStandardMaterial({ clippingPlanes: [new THREE.Plane()] }));
  const hidden = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ transparent: true })); hidden.visible = false;
  scene.add(opaque, ring, sprite, half, hidden);
  const ao = new SceneAOPass(scene, new THREE.PerspectiveCamera(), 8, 8);
  ao._overrideVisibility();
  expect(opaque.visible).toBe(true);
  expect(ring.visible).toBe(false);
  expect(sprite.visible).toBe(false);
  expect(half.visible).toBe(false);
  ao._restoreVisibility();
  expect([ring.visible, sprite.visible, half.visible]).toEqual([true, true, true]);
  expect(hidden.visible).toBe(false); // 원래 숨겨진 것은 그대로
});

test('낮음 화질은 이전과 같은 픽셀 비율(최대 2)', () => {
  expect(QUALITY.low.pixelRatio).toBe(2);
});
