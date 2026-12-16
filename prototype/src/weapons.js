import * as THREE from 'three';
import { loadModelSet } from './models.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';

// =====================================================================
// FPS 스타일 무기 뷰모델 (무기 8종). 별도 씬/카메라로 렌더.
// 무기 로컬 좌표: 손잡이 중심 = 원점, 칼날 방향 = +Y, 날(edge) = +X, 두께 = Z
//
// 표시 방식: "평소엔 내리고, 벨 때만 휘두르기"
//  - 평소: 화면 오른쪽 아래 구석에 낮게 든다 → 화면 중앙의 과일을 가리지 않음
//  - 베는 동안(빠른 드래그): 손이 커서를 그대로 따라가 마우스 속도·거리와 칼 움직임이 일치 (v0.4)
//  - 드래그를 멈추거나 떼면 팔로스루 후 구석으로 복귀
// =====================================================================

const M = {
  steel: new THREE.MeshStandardMaterial({ color: 0xe6ebf0, metalness: 1, roughness: 0.16 }),
  darkSteel: new THREE.MeshStandardMaterial({ color: 0x5d6670, metalness: 0.9, roughness: 0.35 }),
  blued: new THREE.MeshStandardMaterial({ color: 0x3a4a66, metalness: 0.9, roughness: 0.3 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xd4a843, metalness: 1, roughness: 0.3 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xb8913a, metalness: 0.9, roughness: 0.4 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x7b4b26, roughness: 0.75 }),
  darkWood: new THREE.MeshStandardMaterial({ color: 0x4a2c16, roughness: 0.8 }),
  leather: new THREE.MeshStandardMaterial({ color: 0x3a2418, roughness: 0.85 }),
  red: new THREE.MeshStandardMaterial({ color: 0x9a1c1c, roughness: 0.7 }),
  glove: new THREE.MeshStandardMaterial({ color: 0x5a3a24, roughness: 0.9 }),
  // 르네상스풍 소매: 부풀린 슬래시 소매(빨강) + 안감(노랑)
  sleeve: new THREE.MeshStandardMaterial({ color: 0x9e2a2a, roughness: 0.85 }),
  sleeveSlash: new THREE.MeshStandardMaterial({ color: 0xe8c04a, roughness: 0.8 }),
};

const mesh = (g, m) => new THREE.Mesh(g, m);

// 곧은/휜 칼날 실루엣
function bladeShape(len, w, tip, curve = 0, N = 12) {
  const bend = (x, y) => new THREE.Vector2(x + curve * Math.pow(y / len, 2), y);
  const pts = [];
  for (let i = 0; i <= N; i++) pts.push(bend(w / 2, ((len - tip) * i) / N));
  pts.push(bend(w * 0.05, len));
  for (let i = N; i >= 0; i--) pts.push(bend(-w / 2, ((len - tip * 0.55) * i) / N));
  return new THREE.Shape(pts);
}
// 물결 칼날 (플랑베르주). 손잡이 쪽 ricasso 구간은 곧게
function wavyBladeShape(len, w, tip, amp, waves, ricasso, N = 60) {
  const body = len - tip;
  const off = (y) => (y < ricasso ? 0 : amp * Math.sin(((y - ricasso) / (body - ricasso)) * waves * Math.PI * 2));
  const pts = [];
  for (let i = 0; i <= N; i++) { const y = (body * i) / N; pts.push(new THREE.Vector2(w / 2 + off(y), y)); }
  pts.push(new THREE.Vector2(0, len));
  for (let i = N; i >= 0; i--) { const y = (body * i) / N; pts.push(new THREE.Vector2(-w / 2 + off(y), y)); }
  return new THREE.Shape(pts);
}
function extrude(shape, thick, bevel = 0.003) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: thick, bevelEnabled: true, bevelThickness: thick * 0.45, bevelSize: bevel, bevelSegments: 1, curveSegments: 16,
  });
  g.translate(0, 0, -thick / 2);
  g.computeVertexNormals();
  return g;
}
function wireWrap(g, r, y0, n, step, mat) {
  for (let i = 0; i < n; i++) {
    const w = mesh(new THREE.TorusGeometry(r, 0.0035, 4, 12), mat);
    w.rotation.x = Math.PI / 2; w.position.y = y0 + i * step; g.add(w);
  }
}

// ---- 무기 8종 (spec §5). 근접 무기: +Y = 칼날. 원거리 무기: +Y = 총구 방향, +X = 위쪽(조준 자세에서 화면 위)
const MX = {
  orange: new THREE.MeshStandardMaterial({ color: 0xf07a1a, roughness: 0.55 }),
  yellow: new THREE.MeshStandardMaterial({ color: 0xffd23a, roughness: 0.5 }),
  toyRed: new THREE.MeshStandardMaterial({ color: 0xe8323a, roughness: 0.45 }),
  olive: new THREE.MeshStandardMaterial({ color: 0x5b6b3a, roughness: 0.7 }),
  black: new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.6 }),
  ito: new THREE.MeshStandardMaterial({ color: 0x23233a, roughness: 0.9 }),
  string: new THREE.MeshBasicMaterial({ color: 0xf2ecd8 }),
  flash: new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.95 }),
};

function muzzleFlash(g, y, size = 0.05) {
  const f = mesh(new THREE.SphereGeometry(size, 8, 6), MX.flash);
  f.position.y = y; f.scale.set(1, 1.8, 1); f.visible = false;
  g.userData.flash = f; g.add(f);
}

function knife() {
  const g = new THREE.Group();
  const handle = mesh(new THREE.BoxGeometry(0.03, 0.12, 0.022), M.darkWood);
  for (const y of [-0.03, 0.03]) { const r = mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.024, 6), M.brass); r.rotation.x = Math.PI / 2; r.position.y = y; g.add(r); }
  const blade = mesh(extrude(bladeShape(0.22, 0.05, 0.07, 0.01), 0.004), M.steel); blade.position.set(0.005, 0.06, 0);
  g.add(handle, blade);
  return g;
}

function katana() {
  const g = new THREE.Group();
  const tsuka = mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.26, 10), MX.ito);
  wireWrap(g, 0.018, -0.1, 6, 0.04, M.gold);
  const kashira = mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.02, 10), M.gold); kashira.position.y = -0.14;
  const tsuba = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.008, 18), M.darkSteel); tsuba.position.y = 0.135;
  const habaki = mesh(new THREE.BoxGeometry(0.03, 0.03, 0.012), M.gold); habaki.position.y = 0.155;
  const blade = mesh(extrude(bladeShape(0.78, 0.032, 0.07, 0.045), 0.006), M.steel); blade.position.y = 0.14;
  g.add(tsuka, kashira, tsuba, habaki, blade);
  return g;
}

function hammer() {
  const g = new THREE.Group();
  const handle = mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.42, 10), MX.yellow); handle.position.y = 0.05;
  const head = mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.2, 16), MX.toyRed); head.rotation.z = Math.PI / 2; head.position.y = 0.3;
  for (const sd of [-1, 1]) {
    const cap = mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.03, 16), MX.yellow);
    cap.rotation.z = Math.PI / 2; cap.position.set(sd * 0.11, 0.3, 0); g.add(cap);
    for (let i = 1; i <= 2; i++) { // 주름(아코디언)
      const fold = mesh(new THREE.TorusGeometry(0.086, 0.006, 6, 16), MX.toyRed);
      fold.rotation.y = Math.PI / 2; fold.position.set(sd * 0.03 * i, 0.3, 0); g.add(fold);
    }
  }
  g.add(handle, head);
  return g;
}

function chainsaw() {
  const g = new THREE.Group();
  const body = mesh(new THREE.BoxGeometry(0.11, 0.17, 0.1), MX.orange); body.position.y = -0.02;
  const motor = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.1, 12), MX.black); motor.rotation.x = Math.PI / 2; motor.position.set(-0.02, -0.04, 0.0);
  const loop = mesh(new THREE.TorusGeometry(0.06, 0.01, 6, 14, Math.PI), MX.black); loop.position.set(0, 0.04, 0); loop.rotation.y = Math.PI / 2;
  const bar = mesh(new THREE.BoxGeometry(0.06, 0.42, 0.012), M.steel); bar.position.y = 0.27;
  const tip = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.012, 14), M.steel); tip.rotation.x = Math.PI / 2; tip.position.y = 0.48;
  const chain = new THREE.Group();
  for (let i = 0; i < 18; i++) for (const sd of [-1, 1]) {
    const t = mesh(new THREE.BoxGeometry(0.012, 0.016, 0.016), M.darkSteel);
    t.position.set(sd * 0.034, 0.08 + i * 0.022, 0); chain.add(t);
  }
  g.userData.chain = chain;
  g.add(body, motor, loop, bar, tip, chain);
  return g;
}

function revolver() {
  const g = new THREE.Group();
  const barrel = mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.2, 10), M.blued); barrel.position.set(0.02, 0.12, 0);
  const drum = mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.05, 12), M.darkSteel); drum.position.set(0.012, 0.01, 0);
  const frame = mesh(new THREE.BoxGeometry(0.05, 0.06, 0.022), M.blued); frame.position.set(0.012, -0.03, 0);
  const grip = mesh(new THREE.BoxGeometry(0.11, 0.035, 0.03), M.wood); grip.position.set(-0.05, -0.06, 0); grip.rotation.z = 0.35;
  const sight = mesh(new THREE.BoxGeometry(0.01, 0.01, 0.004), M.blued); sight.position.set(0.035, 0.21, 0);
  muzzleFlash(g, 0.24, 0.035);
  g.add(barrel, drum, frame, grip, sight);
  return g;
}

function shotgun() {
  const g = new THREE.Group();
  for (const sd of [-1, 1]) { const b = mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.5, 10), M.darkSteel); b.position.set(0.02, 0.22, sd * 0.015); g.add(b); }
  const pump = mesh(new THREE.BoxGeometry(0.03, 0.12, 0.05), M.wood); pump.position.set(0.0, 0.16, 0);
  const recv = mesh(new THREE.BoxGeometry(0.05, 0.12, 0.04), M.blued); recv.position.set(0.012, -0.06, 0);
  const stock = mesh(new THREE.BoxGeometry(0.06, 0.26, 0.035), M.wood); stock.position.set(-0.02, -0.24, 0); stock.rotation.z = -0.15;
  muzzleFlash(g, 0.5, 0.06);
  g.add(pump, recv, stock);
  return g;
}

function bazooka() {
  const g = new THREE.Group();
  const tube = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 16, 1, true), MX.olive); tube.position.set(0.04, 0.12, 0);
  const bell = mesh(new THREE.CylinderGeometry(0.065, 0.05, 0.08, 16, 1, true), MX.olive); bell.position.set(0.04, -0.37, 0);
  const rim = mesh(new THREE.TorusGeometry(0.05, 0.008, 6, 16), MX.black); rim.rotation.x = Math.PI / 2; rim.position.set(0.04, 0.57, 0);
  const grip = mesh(new THREE.BoxGeometry(0.08, 0.03, 0.03), MX.black); grip.position.set(-0.03, 0.0, 0);
  const sight = mesh(new THREE.BoxGeometry(0.04, 0.02, 0.01), MX.black); sight.position.set(0.1, 0.3, 0);
  const warhead = mesh(new THREE.ConeGeometry(0.04, 0.1, 12), MX.toyRed); warhead.position.set(0.04, 0.6, 0);
  g.userData.warhead = warhead;
  muzzleFlash(g, 0.62, 0.08);
  tube.material.side = THREE.DoubleSide;
  g.add(tube, bell, rim, grip, sight, warhead);
  return g;
}

function homingPod() {
  const g = new THREE.Group();
  const pod = mesh(new THREE.BoxGeometry(0.15, 0.36, 0.15), MX.black); pod.position.set(0.05, 0.12, 0);
  const trim = mesh(new THREE.BoxGeometry(0.155, 0.02, 0.155), M.gold); trim.position.set(0.05, 0.28, 0);
  const tips = new THREE.Group();
  for (const [x, z] of [[0.02, -0.035], [0.02, 0.035], [0.08, -0.035], [0.08, 0.035]]) {
    const t = mesh(new THREE.ConeGeometry(0.022, 0.06, 10), MX.toyRed); t.position.set(x, 0.33, z); tips.add(t);
  }
  const grip = mesh(new THREE.BoxGeometry(0.08, 0.03, 0.03), MX.black); grip.position.set(-0.03, 0.0, 0);
  g.userData.tips = tips;
  muzzleFlash(g, 0.36, 0.07);
  g.add(pod, trim, tips, grip);
  return g;
}

// ---------------------------------------------------------------------
// GLB 교체: public/models/weapons/<무기 id>.glb (id = config.js WEAPONS 의 id)
// 모델 규칙: 단위 m(viewScale 적용 전), 손잡이 중심 = 원점, 칼날·총구 방향 = +Y, 날(edge) = +X
// 선택 노드: muzzle(총구 섬광 위치) · chain(전기톱 체인, 누르는 동안 움직임) · warhead · tips(장전 표시)
const WEAPON_GLB = new Map();
export async function loadWeaponModels(ids) {
  for (const [id, scene] of await loadModelSet('weapons', ids)) WEAPON_GLB.set(id, scene);
  return WEAPON_GLB.size;
}

export function buildWeaponFromGLB(template, def = {}) {
  const g = new THREE.Group();
  const model = skeletonClone(template);
  model.traverse(o => { if (o.isMesh) o.geometry.userData.shared = true; });
  g.add(model);
  const node = (n) => model.getObjectByName(n);
  for (const k of ['chain', 'warhead', 'tips']) { const n = node(k); if (n) g.userData[k] = n; }
  if (g.userData.chain) g.userData.chain.userData.baseY = g.userData.chain.position.y;
  const muzzle = node('muzzle');
  if (muzzle || def.pose === 'aim') {
    const f = mesh(new THREE.SphereGeometry(0.05, 8, 6), MX.flash);
    f.scale.set(1, 1.8, 1); f.visible = false;
    if (muzzle) { // 노드 배율(Blender 빈 객체는 배율이 제각각)을 상쇄해 섬광 크기를 무기 기준으로
      muzzle.add(f); g.updateMatrixWorld(true);
      const ws = muzzle.getWorldScale(new THREE.Vector3());
      f.scale.set(1 / ws.x, 1.8 / ws.y, 1 / ws.z);
    }
    else { g.updateMatrixWorld(true); f.position.y = new THREE.Box3().setFromObject(model).max.y; g.add(f); }
    g.userData.flash = f;
  }
  return g;
}

// [오른손, 왼손(쌍수일 때)]
const BUILDERS = {
  knife: [knife], katana: [katana], hammer: [hammer], chainsaw: [chainsaw],
  revolver: [revolver], shotgun: [shotgun], bazooka: [bazooka], homing: [homingPod],
};

export class WeaponRig {
  constructor(envTex) {
    this.scene = new THREE.Scene();
    this.scene.environment = envTex;
    this.scene.environmentIntensity = 0.9;
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.01, 20);
    this.scene.add(new THREE.HemisphereLight(0xfff4e0, 0x554433, 1.0));
    const d = new THREE.DirectionalLight(0xffe2b8, 2.0);
    d.position.set(-1, 2, 1.5);
    this.scene.add(d);
    this.hands = [this.makeHand(1), this.makeHand(-1)]; // [오른손, 왼손]
    this.active = 0;
    this.def = null;
    this.time = 0;
    this.stroke = null;
    this._tp = new THREE.Vector3(); this._dir = new THREE.Vector3(); this._edge = new THREE.Vector3();
    this._z = new THREE.Vector3(); this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion();
  }

  makeHand(side) {
    const pivot = new THREE.Group();
    // 평소 위치: 화면 아래 구석 (중앙 시야 확보)
    const restPos = new THREE.Vector3(0.36 * side, -0.36, -0.58);
    pivot.position.copy(restPos);
    const fist = mesh(new THREE.BoxGeometry(0.085, 0.1, 0.1), M.glove);
    const knuckle = mesh(new THREE.BoxGeometry(0.09, 0.085, 0.03), M.glove); knuckle.position.set(0, 0, 0.055);
    const thumb = mesh(new THREE.BoxGeometry(0.03, 0.05, 0.035), M.glove); thumb.position.set(-0.045 * side, 0.035, 0.03);
    const cuff = mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.07, 12), M.glove); cuff.position.set(0, -0.075, 0.025); cuff.rotation.x = -0.45;
    const forearm = mesh(new THREE.CylinderGeometry(0.062, 0.05, 0.42, 12), M.sleeve); forearm.position.set(0, -0.27, 0.11); forearm.rotation.x = -0.45;
    for (let i = 0; i < 3; i++) { // 슬래시 소매 줄무늬
      const sl = mesh(new THREE.BoxGeometry(0.018, 0.3, 0.02), M.sleeveSlash);
      const a = (i - 1) * 0.9;
      sl.position.set(Math.sin(a) * 0.058, -0.27, 0.11 + Math.cos(a) * 0.058 * 0.9);
      sl.rotation.x = -0.45; g_add(pivot, sl);
    }
    const mount = new THREE.Group();
    pivot.add(fist, knuckle, thumb, cuff, forearm, mount);
    this.scene.add(pivot);
    return {
      side, pivot, mount, restPos,
      restDir: new THREE.Vector3(0.55 * side, 0.8, -0.25).normalize(), // 바깥쪽 위로 기울여 듦
      restEdge: new THREE.Vector3(-side, 0.3, 0),
      kick: 0,
    };
  }

  setWeapon(def) {
    this.def = def;
    this.stroke = null;
    this.active = 0;
    const [right, left] = BUILDERS[def.id];
    for (const h of this.hands) {
      // 이전 무기 지오메트리 해제 (재질은 모듈 공유라 유지)
      h.mount.traverse(o => { if (o.isMesh && !o.geometry.userData.shared) o.geometry.dispose(); });
      h.mount.clear();
      h.pivot.visible = h.side === 1 || !!left;
      // 짧은 무기는 손이 보이도록 조금 높게, 긴 무기는 낮게 (중앙 시야 확보)
      h.restPos.set(def.rest[0] * h.side, def.rest[1], -0.58);
    }
    const r = WEAPON_GLB.has(def.id) ? buildWeaponFromGLB(WEAPON_GLB.get(def.id), def) : right();
    r.scale.setScalar(def.viewScale);
    this.hands[0].mount.add(r);
    this.model = r;
    this.flashT = 0;
    if (left) {
      const l = left(); l.scale.setScalar(def.viewScale);
      this.hands[1].mount.add(l);
    }
    // 무기 교체 연출: 아래에서 올라옴
    for (const h of this.hands) h.pivot.position.y = h.restPos.y - 0.5;
  }

  onStrokeStart() { /* 쌍수 교대는 휘두를 때마다 처리 */ }
  onSlice() { const h = this.hands[this.def?.dual ? this.active : 0]; h.kick = 1; }
  // 원거리 무기 발사: 반동 + 총구 섬광
  onFire() { this.hands[0].kick = 1; this.flashT = 0.06; }
  get trailHand() { return this.def?.dual ? this.active : 0; }

  resize(aspect) { this.camera.aspect = aspect; this.camera.updateProjectionMatrix(); }

  // inp: { ndcX, ndcY, down, vx, vy, minSpeed } (vx, vy = 화면 px/s, 평활화된 값)
  // v0.4 "스트로크 연동": 미리 만든 휘두르기 애니메이션 대신, 베는 동안에는 손이 커서를 직접 따라간다.
  //  - 마우스가 빠르면 칼도 같은 속도로, 멀리 그으면 칼도 그만큼 멀리 움직인다 (화면 좌표 1:1)
  //  - 칼날은 그은 방향의 수직(위쪽)으로 서고, 날은 진행 방향을 향하며, 빠를수록 칼끝이 뒤로 처진다(관성)
  //  - 손은 커서보다 약간 아래·자기 쪽에 두어 칼날이 궤적 선 위를 지나가게 한다
  //  - 스트로크가 끝나면 진행 방향으로 살짝 더 밀고(팔로스루) 화면 구석으로 복귀
  update(dt, inp) {
    this.time += dt;
    const def = this.def;
    if (!def) return;
    const st = this.stroke ?? (this.stroke = { active: false, hand: 0, ux: 1, uy: 0, last: 0, follow: 0, speed: 0, tx: 0, ty: 0 });
    const speed = Math.hypot(inp.vx, inp.vy);
    const D = 0.76; // 베는 동안 손 깊이 (클수록 팔이 화면에서 작게 보임)
    const halfH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const cx = inp.ndcX * halfH * this.camera.aspect * D;
    const cy = inp.ndcY * halfH * D;
    const startSpeed = (inp.minSpeed ?? 450) * 0.75; // 베기 판정보다 살짝 먼저 칼이 나오도록

    if (def.pose === 'aim') { this.updateAim(dt, inp, cx / D, cy / D); return; }
    const chain = this.model?.userData.chain;
    if (chain) chain.position.y = (chain.userData.baseY ?? 0) + (inp.down ? ((this.time * 0.9) % 0.022) : 0); // 전기톱 체인 회전 느낌

    if (inp.down && (speed > startSpeed || inp.force)) {
      if (!st.active) {
        st.active = true;
        if (def.dual) this.active ^= 1; // 쌍수: 스트로크마다 손 교대
        st.hand = def.dual ? this.active : 0;
        if (speed > 1) { st.ux = inp.vx / speed; st.uy = -inp.vy / speed; }
      }
      // 방향은 살짝만 평활화 (급격한 칼날 뒤집힘 방지). 전기톱이 멈춰 있으면 방향 유지
      const k = speed > 1 ? 1 - Math.exp(-30 * dt) : 0;
      if (speed > 1) {
        st.ux += (inp.vx / speed - st.ux) * k;
        st.uy += (-inp.vy / speed - st.uy) * k;
      }
      const l = Math.hypot(st.ux, st.uy) || 1; st.ux /= l; st.uy /= l;
      st.last = this.time;
      st.speed = speed;
    }
    if (st.active && (!inp.down || this.time - st.last > 0.09)) {
      st.active = false;
      st.follow = 0.12;
    }
    if (st.follow > 0) st.follow -= dt;

    // 무게감: swingDur 이 클수록(무거운 무기) 손이 커서를 조금 더 늦게 따라옴
    const followRate = 14 / def.swingDur;

    for (let i = 0; i < this.hands.length; i++) {
      const h = this.hands[i];
      if (!h.pivot.visible) continue;
      const tp = this._tp.copy(h.restPos);
      tp.y += Math.sin(this.time * 1.8 + h.side) * 0.006;
      const dir = this._dir.copy(h.restDir);
      const edge = this._edge.copy(h.restEdge);
      let a = 1 - Math.exp(-9 * dt); // 제자리 복귀는 부드럽게

      const mine = st.hand === i;
      if (mine && (st.active || st.follow > 0)) {
        let px = -st.uy, py = st.ux;
        if (py < 0 || (Math.abs(py) < 0.2 && px * h.side > 0)) { px = -px; py = -py; }
        const sp = Math.min(1, st.speed / 3000);
        if (st.active) {
          st.tx = cx + 0.11 * D * h.side;
          st.ty = cy - 0.21 * D;
          tp.set(st.tx, st.ty, -D);
          a = 1 - Math.exp(-followRate * dt);
        } else {
          // 팔로스루: 마지막 진행 방향으로 조금 더 밀어줌
          const push = (1 - st.follow / 0.12) * 0.12 * (0.4 + sp);
          tp.set(st.tx + st.ux * push, st.ty + st.uy * push, -D);
          a = 1 - Math.exp(-25 * dt);
        }
        const lag = 0.15 + sp * 0.55; // 빠를수록 칼끝이 뒤로 처짐
        dir.set(px * 0.75 - st.ux * lag, py * 0.75 - st.uy * lag, -0.75).normalize();
        edge.set(st.ux, st.uy, 0);
      }

      tp.addScaledVector(dir, -0.05 * h.kick);
      h.kick = Math.max(0, h.kick - dt * 6);
      h.pivot.position.lerp(tp, a);
      // 기저: Y=칼날 방향, X=날 방향(움직임 방향), Z=X×Y
      const y = dir;
      const x = edge.addScaledVector(y, -edge.dot(y));
      if (x.lengthSq() < 1e-4) x.set(1, 0, 0).addScaledVector(y, -y.x);
      x.normalize();
      const z = this._z.crossVectors(x, y).normalize();
      this._m.makeBasis(x, y, z);
      this._q.setFromRotationMatrix(this._m);
      h.pivot.quaternion.slerp(this._q, a);
    }
  }

  // 조준 자세: 손은 오른쪽 아래에 두고 총구(+Y)가 커서 광선을 향한다. +X(무기 위쪽)는 화면 위
  // ux, uy = 커서의 카메라 공간 방향 (z = -1 기준)
  updateAim(dt, inp, ux, uy) {
    const h = this.hands[0];
    const tp = this._tp.copy(h.restPos);
    tp.y += Math.sin(this.time * 1.8) * 0.004;
    const reload = inp.reload01 ?? 1;
    if (reload < 1) tp.y -= 0.22 * Math.sin(Math.PI * reload); // 재장전: 내렸다 올림
    const dir = this._dir.set(ux * 4 - tp.x, uy * 4 - tp.y, -4 - tp.z).normalize();
    dir.y += 0.35 * h.kick; dir.normalize(); // 반동: 총구가 들림
    tp.addScaledVector(dir, -0.06 * h.kick);
    h.kick = Math.max(0, h.kick - dt * 7);
    const a = 1 - Math.exp(-18 * dt);
    h.pivot.position.lerp(tp, a);
    const up = this._edge.set(0, 1, 0);
    const x = up.addScaledVector(dir, -up.dot(dir)).normalize();
    const z = this._z.crossVectors(x, dir).normalize();
    this._m.makeBasis(x, dir, z);
    this._q.setFromRotationMatrix(this._m);
    h.pivot.quaternion.slerp(this._q, a);

    const ud = this.model?.userData ?? {};
    if (ud.flash) { this.flashT -= dt; ud.flash.visible = this.flashT > 0; }
    if (ud.warhead) ud.warhead.visible = reload >= 1;
    if (ud.tips) ud.tips.visible = reload >= 1;
  }

  render(renderer) { renderer.render(this.scene, this.camera); }
}

function g_add(parent, child) { parent.add(child); }
