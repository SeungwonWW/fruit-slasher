import * as THREE from 'three';
import { parseManifest } from '../src/models.js';
import { buildRobotFromGLB } from '../src/robots/glb.js';
import { buildWeaponFromGLB } from '../src/weapons.js';

const stubFace = ({ w, h }) => ({ mesh: new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial()), set() {}, update() {}, dispose() {} });

test('manifest: 문자열 id 만, 중복 없이', () => {
  expect(parseManifest({ models: ['boss', 'boss', 3, '', 'knife'] })).toEqual(['boss', 'knife']);
  expect(parseManifest(null)).toEqual([]);
  expect(parseManifest({})).toEqual([]);
});

function robotTemplate() {
  const scene = new THREE.Group();
  const body = new THREE.Group(); body.name = 'body'; body.position.y = 1; scene.add(body);
  body.add(new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.5), new THREE.MeshStandardMaterial()));
  const head = new THREE.Group(); head.name = 'head'; head.position.y = 0.6; body.add(head);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.2), new THREE.MeshStandardMaterial()); face.name = 'face'; face.position.z = 0.26; head.add(face);
  for (const [n, x] of [['armR', 0.5], ['armL', -0.5]]) {
    const a = new THREE.Group(); a.name = n; a.position.set(x, 0.2, 0); body.add(a);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.1), new THREE.MeshStandardMaterial()); m.position.y = -0.25; a.add(m);
  }
  return scene;
}

test('로봇 GLB: 부품 계약(Parts)을 갖춘다', () => {
  const tpl = robotTemplate();
  const p = buildRobotFromGLB(tpl, 1.5, { model: 'mini', eyeColor: '#fff' }, stubFace);
  for (const k of ['root', 'body', 'head', 'helmet', 'face']) expect(p[k], k).toBeTruthy();
  expect(p.body.name).toBe('body');
  expect(p.helmet.getObjectByName('head')).toBe(p.head); // helmet 노드가 없으면 head (게임이 움직이는 그룹으로 감쌈)
  for (const a of [p.armR, p.armL]) { expect(a.pivot).toBeTruthy(); expect(a.anchor).toBeTruthy(); }
  expect(p.armR.pivot.getObjectByName('armR')).toBeTruthy(); // 원래 팔 노드는 게임이 돌리는 피벗 안에
  expect(p.flashMats.length).toBeGreaterThan(0);
  expect(typeof p.idle).toBe('function');
  expect(typeof p.dying).toBe('function');
  expect(p.topY).toBeCloseTo(1.7 * 1.5, 2); // 얼굴 화면 윗변(1.6 + 0.1m) × 크기
});

test('로봇 GLB: 손 anchor 는 로봇 크기와 상관없이 월드 크기 1', () => {
  const p = buildRobotFromGLB(robotTemplate(), 1.45, { model: 'humanoid', eyeColor: '#f00' }, stubFace);
  p.root.updateMatrixWorld(true);
  const v = new THREE.Vector3(); p.armR.anchor.getWorldScale(v);
  expect(v.x).toBeCloseTo(1, 4);
});

test('로봇 GLB: 템플릿을 오염시키지 않는다 (재질은 복제, 지오메트리는 공유 표시)', () => {
  const tpl = robotTemplate();
  const tplMat = tpl.getObjectByName('body').children[0].material;
  const p = buildRobotFromGLB(tpl, 1, { model: 'mini', eyeColor: '#fff' }, stubFace);
  const bodyMesh = p.body.children.find(o => o.isMesh);
  expect(bodyMesh.material).not.toBe(tplMat);
  expect(bodyMesh.geometry.userData.shared).toBe(true);
  expect(p.flashMats).not.toContain(tplMat);
});

test('로봇 GLB: 팔 노드가 없어도 빈 팔을 만들어 동작한다', () => {
  const tpl = new THREE.Group(); tpl.add(new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1), new THREE.MeshStandardMaterial()));
  const p = buildRobotFromGLB(tpl, 1, { model: 'cloid', eyeColor: '#0ff' }, stubFace);
  expect(p.armR.pivot).toBeTruthy();
  expect(p.armL.anchor).toBeTruthy();
});

test('무기 GLB: muzzle·chain 노드를 연출 훅으로 연결', () => {
  const tpl = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, 0.01), new THREE.MeshStandardMaterial()); tpl.add(bar);
  const chain = new THREE.Group(); chain.name = 'chain'; tpl.add(chain);
  const muzzle = new THREE.Object3D(); muzzle.name = 'muzzle'; muzzle.position.y = 0.4; tpl.add(muzzle);
  const g = buildWeaponFromGLB(tpl, { pose: 'aim' });
  expect(g.userData.chain.name).toBe('chain');
  expect(g.userData.flash).toBeTruthy();
  expect(g.userData.flash.parent.name).toBe('muzzle');
  expect(g.getObjectByName('chain')).not.toBe(chain); // 복제본
  const m = g.children[0].children.find(o => o.isMesh) ?? g.getObjectByProperty('isMesh', true);
  expect(m.geometry.userData.shared).toBe(true);
});

test('무기 GLB: 총인데 muzzle 이 없으면 모델 꼭대기에 섬광', () => {
  const tpl = new THREE.Group(); tpl.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, 0.05), new THREE.MeshStandardMaterial()));
  const g = buildWeaponFromGLB(tpl, { pose: 'aim' });
  expect(g.userData.flash).toBeTruthy();
  expect(g.userData.flash.position.y).toBeCloseTo(0.2, 3);
});

test('로봇 GLB: 게임이 helmet·팔 피벗을 움직여도 원래 배치가 유지된다', () => {
  const tpl = robotTemplate();
  const hm = new THREE.Group(); hm.name = 'helmet'; hm.position.set(0, 0.3, 0.05); hm.rotation.z = 0.2;
  hm.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshStandardMaterial()));
  tpl.getObjectByName('head').add(hm);
  tpl.getObjectByName('armR').rotation.y = 0.3;
  const p = buildRobotFromGLB(tpl, 1, { model: 'mini', eyeColor: '#fff' }, stubFace);
  p.root.updateMatrixWorld(true);
  const hw = () => { const o = p.root.getObjectByName('helmet'); return [o.getWorldPosition(new THREE.Vector3()), o.getWorldQuaternion(new THREE.Quaternion())]; };
  const aw = () => p.root.getObjectByName('armR').getWorldQuaternion(new THREE.Quaternion());
  const [hp0, hq0] = hw(); const aq0 = aw();
  // monsters.js 가 하는 일: 경직 후 helmet.position.y 를 0으로 수렴, rotation.z = 0, 팔 rotation.x = 0
  p.helmet.position.y = 0; p.helmet.rotation.z = 0; p.armR.pivot.rotation.x = 0;
  p.root.updateMatrixWorld(true);
  const [hp1, hq1] = hw();
  expect(hp1.distanceTo(hp0)).toBeLessThan(1e-6);
  expect(hq1.angleTo(hq0)).toBeLessThan(1e-6);
  expect(aw().angleTo(aq0)).toBeLessThan(1e-6);
  expect(hq0.angleTo(new THREE.Quaternion())).toBeGreaterThan(0.1); // 원래 회전(0.2)이 실제로 있음
});

test('로봇 GLB: Blender식(XZ 평면 + 회전) 얼굴도 크기·위치를 맞춘다', () => {
  const tpl = robotTemplate();
  const old = tpl.getObjectByName('face'); old.removeFromParent();
  const g = new THREE.PlaneGeometry(0.42, 0.24); g.rotateX(-Math.PI / 2); // XZ 평면 (법선 +Y)
  const face = new THREE.Mesh(g, new THREE.MeshStandardMaterial()); face.name = 'face';
  face.rotation.x = Math.PI / 2; face.position.set(0.02, 0.03, 0.21); // 회전해서 정면을 보게 둠
  tpl.getObjectByName('head').add(face);
  let size = null;
  const p = buildRobotFromGLB(tpl, 1, { model: 'mini', eyeColor: '#fff' }, (o) => { size = o; return stubFace(o); });
  expect(size.w).toBeCloseTo(0.42, 3);
  expect(size.h).toBeCloseTo(0.24, 3);
  const fm = p.face.mesh;
  expect(fm.position.x).toBeCloseTo(0.02, 3);
  expect(fm.position.y).toBeCloseTo(0.03, 3);
  expect(fm.position.z).toBeGreaterThan(0.21);
});

test('로봇 GLB: 원래 발광색(LED)을 기억해 점멸 후 되돌릴 수 있다', () => {
  const tpl = robotTemplate();
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.05), new THREE.MeshStandardMaterial({ emissive: 0x00ff00 }));
  tpl.getObjectByName('head').add(led);
  const p = buildRobotFromGLB(tpl, 1, { model: 'mini', eyeColor: '#fff' }, stubFace);
  const m = p.flashMats.find(x => x.emissive.getHex() === 0x00ff00);
  expect(m.userData.baseEmissive.getHex()).toBe(0x00ff00);
});

test('무기 GLB: chain 의 원래 높이를 기억한다', () => {
  const tpl = new THREE.Group();
  const chain = new THREE.Group(); chain.name = 'chain'; chain.position.y = 0.08; tpl.add(chain);
  const g = buildWeaponFromGLB(tpl, {});
  expect(g.userData.chain.userData.baseY).toBeCloseTo(0.08, 6);
});

test('무기 GLB: 크기가 이상한 muzzle 노드에서도 섬광은 무기 기준 크기', () => {
  const tpl = new THREE.Group();
  const muzzle = new THREE.Object3D(); muzzle.name = 'muzzle'; muzzle.scale.setScalar(0.01); muzzle.position.y = 0.3; tpl.add(muzzle);
  const g = buildWeaponFromGLB(tpl, { pose: 'aim' });
  g.updateMatrixWorld(true);
  const v = new THREE.Vector3(); g.userData.flash.getWorldScale(v);
  expect(v.x).toBeCloseTo(1, 4);
});
