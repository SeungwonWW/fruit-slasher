import { FLESH, FLESH_KINDS } from '../src/flesh.js';
import { FRUIT_TYPES } from '../src/fruits.js';

test('모든 과일에 단면 파라미터가 있다', () => {
  for (const t of FRUIT_TYPES) expect(FLESH[t.id], t.id).toBeTruthy();
});

test('kind 는 정해진 8종 중 하나', () => {
  expect(FLESH_KINDS).toEqual(['melon', 'citrus', 'kiwi', 'pome', 'stone', 'coconut', 'pineapple', 'berry']);
  for (const [id, f] of Object.entries(FLESH)) expect(FLESH_KINDS, id).toContain(f.kind);
});

test('키위만 x 축, 나머지는 y 축', () => {
  expect(FLESH.kiwi.axis).toBe('x');
  for (const [id, f] of Object.entries(FLESH)) if (id !== 'kiwi') expect(f.axis ?? 'y', id).toBe('y');
});

import * as THREE from 'three';
import { updateHalfPlane, normalizeModel } from '../src/fruits.js';
import { makeFleshMaterial } from '../src/flesh.js';

test('뿅망치 튕기기 객체(단면 없음)도 updateHalfPlane 에서 에러가 나지 않는다', () => {
  const h = { obj: new THREE.Group(), plane: new THREE.Plane(), localPlane: new THREE.Plane(new THREE.Vector3(1, 0, 0), 99) };
  expect(() => updateHalfPlane(h)).not.toThrow();
});

test('GLB 정규화: 몸통만 기준으로 크기·중심을 맞추고, 게임의 크기 보정에 덮어써지지 않는다', () => {
  const root = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(5, 16, 12)); body.name = 'body'; body.position.set(10, 0, 0);
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(40, 40, 40)); leaf.name = 'leaf'; leaf.position.set(10, 30, 0);
  root.add(body, leaf);
  const model = normalizeModel(root, 0.1);
  model.scale.setScalar(1.5); // main.js 의 visual.scale.setScalar(r / type.r) 흉내
  model.scale.setScalar(1);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(body);
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  expect(Math.max(size.x, size.y, size.z)).toBeCloseTo(0.2, 3);
  expect(c.length()).toBeLessThan(1e-3);
  expect(model.userData.fleshHalf[0]).toBeCloseTo(0.1, 3);
});

test('GLB 과일은 단면 정규화에 그 비주얼의 몸통 크기(fleshHalf)를 쓴다', () => {
  const type = { id: 'pineapple', r: 0.17, scale: [0.85, 1.25, 0.85], model: { userData: { fleshHalf: [9, 9, 9] } } };
  const m = makeFleshMaterial(type, new THREE.Vector4(), new THREE.Matrix4(), new THREE.Plane(), [0.1, 0.2, 0.1]);
  expect(m.userData.fleshUniforms.uScale.value.toArray()).toEqual([0.1, 0.2, 0.1]);
});

test('GLB 로드 전에 만든 절차적 과일은 type.model 이 생겨도 절차적 크기를 쓴다', () => {
  const type = { id: 'pineapple', r: 0.17, scale: [0.85, 1.25, 0.85], model: { userData: { fleshHalf: [9, 9, 9] } } };
  const m = makeFleshMaterial(type, new THREE.Vector4(), new THREE.Matrix4(), new THREE.Plane(), undefined);
  const u = m.userData.fleshUniforms.uScale.value;
  expect(u.y).toBeCloseTo(0.17 * 1.25, 6);
});
