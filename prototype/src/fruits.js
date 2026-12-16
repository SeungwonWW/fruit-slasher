import * as THREE from 'three';
import { loadModelSet } from './models.js';
import { makeFleshMaterial } from './flesh.js';

// =====================================================================
// 과일 정의 + 절차적 모델 생성 + GLB 교체 + 절단(클리핑 평면 트릭)
// 고품질 GLB 를 public/models/fruits/<id>.glb 에 넣고 manifest.json 의
// models 배열에 id 를 추가하면 절차적 모델 대신 자동으로 사용된다.
// =====================================================================

const rnd = (a, b) => a + Math.random() * (b - a);
const T = 512;

function makeCanvas(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  return c;
}
function colorTex(paint) {
  const t = new THREE.CanvasTexture(makeCanvas(T, T / 2, paint));
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
function grayTex(paint) {
  const t = new THREE.CanvasTexture(makeCanvas(T, T / 2, paint));
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
function fill(ctx, w, h, c) { ctx.fillStyle = c; ctx.fillRect(0, 0, w, h); }
function vgrad(ctx, w, h, stops) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}
function dots(ctx, w, h, n, color, rMin, rMax, alpha = 1, yMin = 0, yMax = 1) {
  ctx.globalAlpha = alpha; ctx.fillStyle = color;
  for (let i = 0; i < n; i++) {
    ctx.beginPath();
    ctx.arc(rnd(0, w), rnd(yMin * h, yMax * h), rnd(rMin, rMax), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function patches(ctx, w, h, n, color, rMin, rMax, alpha) {
  for (let i = 0; i < n; i++) {
    const x = rnd(0, w), y = rnd(0, h), r = rnd(rMin, rMax);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha; ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.fillRect(x - r + (x < w / 2 ? w : -w), y - r, r * 2, r * 2); // 이음새 랩
  }
  ctx.globalAlpha = 1;
}
function streaks(ctx, w, h, n, color, alpha, width) {
  ctx.strokeStyle = color; ctx.globalAlpha = alpha; ctx.lineWidth = width;
  for (let i = 0; i < n; i++) {
    const x = rnd(0, w);
    ctx.beginPath(); ctx.moveTo(x, rnd(0, h * 0.2));
    ctx.bezierCurveTo(x + rnd(-8, 8), h * 0.4, x + rnd(-8, 8), h * 0.6, x + rnd(-6, 6), rnd(h * 0.8, h));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
function fibers(ctx, w, h, n, color, alpha) {
  ctx.strokeStyle = color; ctx.globalAlpha = alpha; ctx.lineWidth = 1.2;
  for (let i = 0; i < n; i++) {
    const x = rnd(0, w), y = rnd(0, h), l = rnd(6, 22), a = rnd(-0.6, 0.6) + Math.PI / 2;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
const pores = (ctx, w, h) => { fill(ctx, w, h, '#808080'); dots(ctx, w, h, 2600, '#5a5a5a', 0.6, 1.7); dots(ctx, w, h, 600, '#a0a0a0', 0.5, 1.2); };
const fuzz = (ctx, w, h) => { fill(ctx, w, h, '#808080'); dots(ctx, w, h, 5000, '#6a6a6a', 0.4, 1.0); };

// ---------------------------------------------------------------------
export const FRUIT_TYPES = [
  {
    id: 'watermelon', name: '수박', r: 0.29, scale: [0.9, 1.05, 0.9], flesh: '#ff3552', juice: '#ff2a48', rough: 0.35,
    rind: (ctx, w, h) => {
      fill(ctx, w, h, '#4f9a35');
      const n = 14;
      ctx.fillStyle = '#1d5719';
      for (let i = 0; i < n; i++) {
        const x0 = (i / n) * w;
        ctx.beginPath();
        for (let y = 0; y <= h; y += 6) { const x = x0 + Math.sin(y * 0.06 + i) * 5 + Math.sin(y * 0.15 + i * 2) * 3; y === 0 ? ctx.moveTo(x - 8, y) : ctx.lineTo(x - 8, y); }
        for (let y = h; y >= 0; y -= 6) { const x = x0 + Math.sin(y * 0.06 + i) * 5 + Math.sin(y * 0.15 + i * 2) * 3 + Math.sin(y * 0.4 + i) * 2; ctx.lineTo(x + 8, y); }
        ctx.closePath(); ctx.fill();
      }
      dots(ctx, w, h, 400, '#86c968', 1, 3, 0.25);
    },
  },
  {
    id: 'orange', name: '오렌지', r: 0.14, flesh: '#ffa53a', juice: '#ff9a1a', rough: 0.55, bump: pores, bumpScale: 1.2,
    rind: (ctx, w, h) => { vgrad(ctx, w, h, [[0, '#f5901a'], [0.5, '#ffa424'], [1, '#e9800f']]); dots(ctx, w, h, 1800, '#e07510', 0.6, 1.6, 0.6); dots(ctx, w, h, 500, '#ffc060', 0.5, 1.2, 0.5); },
    extras: ['stemSmall'],
  },
  {
    id: 'apple', name: '사과', r: 0.13, dimple: 0.22, flesh: '#fff1c6', juice: '#fff0b0', rough: 0.3,
    rind: (ctx, w, h) => { vgrad(ctx, w, h, [[0, '#a50f22'], [0.6, '#cc1830'], [1, '#e8a32a']]); streaks(ctx, w, h, 90, '#e8394a', 0.35, 3); streaks(ctx, w, h, 60, '#7a0a18', 0.3, 2); dots(ctx, w, h, 300, '#ffd27a', 0.6, 1.4, 0.5); },
    extras: ['stem', 'leaf'],
  },
  {
    id: 'greenapple', name: '청사과', r: 0.13, dimple: 0.2, flesh: '#f7ffd6', juice: '#e8f7a0', rough: 0.3,
    rind: (ctx, w, h) => { vgrad(ctx, w, h, [[0, '#76bb2c'], [0.7, '#95d443'], [1, '#c9e26a']]); patches(ctx, w, h, 10, '#d6c24a', 20, 50, 0.3); dots(ctx, w, h, 350, '#e2f59a', 0.6, 1.5, 0.6); },
    extras: ['stem'],
  },
  {
    id: 'lemon', name: '레몬', r: 0.12, scale: [0.82, 1.08, 0.82], tips: 0.16, flesh: '#fff27a', juice: '#fff04a', rough: 0.5, bump: pores, bumpScale: 1.2,
    rind: (ctx, w, h) => { fill(ctx, w, h, '#ffe03a'); dots(ctx, w, h, 1600, '#e8c41a', 0.6, 1.5, 0.6); },
  },
  {
    id: 'lime', name: '라임', r: 0.1, flesh: '#c9f27a', juice: '#b6ec4a', rough: 0.45, bump: pores, bumpScale: 1.2,
    rind: (ctx, w, h) => { vgrad(ctx, w, h, [[0, '#3f9a1c'], [0.5, '#56b528'], [1, '#4aa422']]); dots(ctx, w, h, 1600, '#3a8a18', 0.6, 1.5, 0.6); },
  },
  {
    id: 'peach', name: '복숭아', r: 0.13, flesh: '#ffc074', juice: '#ffb060', rough: 0.75, bump: fuzz, bumpScale: 0.6,
    rind: (ctx, w, h) => { fill(ctx, w, h, '#ffc77a'); patches(ctx, w, h, 14, '#ff5a3a', 40, 90, 0.55); patches(ctx, w, h, 8, '#d9284a', 30, 60, 0.35); },
    extras: ['leaf'],
  },
  {
    id: 'coconut', name: '코코넛', r: 0.16, scale: [0.95, 1.05, 0.95], flesh: '#fffaf0', juice: '#f6f3ea', rough: 0.95, bump: fuzz, bumpScale: 2,
    rind: (ctx, w, h) => { fill(ctx, w, h, '#5b3a1e'); fibers(ctx, w, h, 1600, '#8a5a30', 0.5); fibers(ctx, w, h, 900, '#2e1c0d', 0.5); },
  },
  {
    id: 'kiwi', name: '키위', r: 0.11, scale: [1.12, 0.88, 0.88], flesh: '#7fd13b', juice: '#9be04a', rough: 0.9, bump: fuzz, bumpScale: 1.5,
    rind: (ctx, w, h) => { fill(ctx, w, h, '#8b6b3b'); dots(ctx, w, h, 4000, '#6a4f28', 0.5, 1.3, 0.6); dots(ctx, w, h, 1500, '#a88a55', 0.5, 1.1, 0.5); },
  },
  {
    id: 'plum', name: '자두', r: 0.11, flesh: '#ffcf4a', juice: '#d24a8a', rough: 0.35,
    rind: (ctx, w, h) => { vgrad(ctx, w, h, [[0, '#4a1660'], [0.5, '#5b1d6e'], [1, '#3e1050']]); patches(ctx, w, h, 12, '#8a4aa8', 30, 70, 0.35); dots(ctx, w, h, 300, '#c9a0d8', 0.5, 1.2, 0.4); },
  },
  {
    id: 'pineapple', name: '파인애플', r: 0.17, scale: [0.85, 1.25, 0.85], flesh: '#ffe25a', juice: '#ffe03a', rough: 0.7, bump: null,
    rind: (ctx, w, h) => {
      fill(ctx, w, h, '#c98a1e');
      const nx = 14, ny = 10, sx = w / nx, sy = h / ny;
      for (let j = 0; j < ny; j++) for (let i = 0; i <= nx; i++) {
        const cx = i * sx + (j % 2) * sx / 2, cy = j * sy + sy / 2;
        const g = ctx.createRadialGradient(cx, cy - 3, 1, cx, cy, sx * 0.6);
        g.addColorStop(0, '#f2b440'); g.addColorStop(0.7, '#b0721a'); g.addColorStop(1, '#5e3a0c');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(cx, cy - sy / 2); ctx.lineTo(cx + sx / 2, cy); ctx.lineTo(cx, cy + sy / 2); ctx.lineTo(cx - sx / 2, cy); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#4a2c08'; ctx.beginPath(); ctx.arc(cx, cy, 2.2, 0, Math.PI * 2); ctx.fill();
      }
    },
    extras: ['crown'],
  },
  {
    id: 'strawberry', name: '딸기', r: 0.1, scale: [1, 1.1, 1], taper: 0.6, flesh: '#ff7184', juice: '#ff3050', rough: 0.3,
    rind: (ctx, w, h) => {
      vgrad(ctx, w, h, [[0, '#c8102a'], [0.6, '#e3203a'], [1, '#ff4a50']]);
      const nx = 22, ny = 14;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const x = (i + (j % 2) * 0.5) * (w / nx), y = (j + 0.6) * (h / ny);
        ctx.fillStyle = '#8a0a1a'; ctx.beginPath(); ctx.ellipse(x, y, 3.2, 4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffe060'; ctx.beginPath(); ctx.ellipse(x, y, 1.4, 2.4, 0, 0, Math.PI * 2); ctx.fill();
      }
    },
    extras: ['calyx'],
  },
  {
    id: 'pear', name: '배', r: 0.12, scale: [1, 1.2, 1], pear: true, flesh: '#fbffe0', juice: '#f0f5c0', rough: 0.45,
    rind: (ctx, w, h) => { vgrad(ctx, w, h, [[0, '#b8c83a'], [1, '#d8e05a']]); dots(ctx, w, h, 700, '#8a6a2a', 0.6, 1.4, 0.5); patches(ctx, w, h, 6, '#e0a040', 30, 60, 0.3); },
    extras: ['stem'],
  },
  {
    id: 'mango', name: '망고', r: 0.14, scale: [0.82, 1.15, 0.95], flesh: '#ffb31f', juice: '#ffa600', rough: 0.35,
    rind: (ctx, w, h) => { vgrad(ctx, w, h, [[0, '#d8382a'], [0.4, '#f29a20'], [0.75, '#e8d040'], [1, '#6aa830']]); patches(ctx, w, h, 8, '#ff5a2a', 40, 80, 0.3); dots(ctx, w, h, 200, '#fff0a0', 0.5, 1.2, 0.5); },
  },
];

export const BOMB_TYPE = { id: 'bomb', name: '포탄', r: 0.19, flesh: '#333333', juice: '#333333' };

// ---------------------------------------------------------------------
// 절차적 지오메트리
function buildGeometry(type) {
  const r = type.r;
  const g = new THREE.SphereGeometry(r, 48, 32);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const [sx, sy, sz] = type.scale ?? [1, 1, 1];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const ny = THREE.MathUtils.clamp(v.y / r, -1, 1);
    let f = 1;
    if (type.taper) f *= 1 - type.taper * Math.pow((1 - ny) / 2, 1.4);
    if (type.pear) f *= ny > 0 ? 1 - 0.45 * Math.pow(ny, 1.2) : 1;
    const d = Math.hypot(v.x, v.z) / r;
    if (type.dimple) v.y -= Math.sign(v.y) * type.dimple * r * Math.exp(-d * d * 10);
    if (type.tips) v.y += Math.sign(v.y) * type.tips * r * Math.exp(-d * d * 28);
    v.x *= f * sx; v.z *= f * sz; v.y *= sy;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

const SHARED = {
  stem: new THREE.CylinderGeometry(0.006, 0.01, 0.06, 8),
  stemMat: new THREE.MeshStandardMaterial({ color: 0x5a3a1a, roughness: 0.8 }),
  leaf: (() => { const g = new THREE.SphereGeometry(1, 12, 8); g.scale(0.05, 0.006, 0.022); g.translate(0.05, 0, 0); return g; })(),
  leafMat: new THREE.MeshStandardMaterial({ color: 0x3f9a2a, roughness: 0.6 }),
  crownLeaf: (() => { const g = new THREE.ConeGeometry(0.025, 0.24, 5); g.translate(0, 0.12, 0); g.scale(1, 1, 0.35); return g; })(),
  crownMat: new THREE.MeshStandardMaterial({ color: 0x3e8a3a, roughness: 0.6 }),
  calyx: (() => { const g = new THREE.ConeGeometry(0.014, 0.06, 4); g.translate(0, 0.03, 0); g.scale(1, 1, 0.3); return g; })(),
};

function addExtras(group, type, topY) {
  const ex = type.extras ?? [];
  if (ex.includes('stem') || ex.includes('stemSmall')) {
    const s = new THREE.Mesh(SHARED.stem, SHARED.stemMat);
    const small = ex.includes('stemSmall');
    s.scale.setScalar(small ? 0.4 : 1);
    s.position.y = topY + (small ? 0.008 : 0.025);
    s.rotation.z = 0.25;
    group.add(s);
  }
  if (ex.includes('leaf')) {
    const l = new THREE.Mesh(SHARED.leaf, SHARED.leafMat);
    l.position.y = topY + 0.02;
    l.rotation.set(0.2, rnd(0, 6), 0.5);
    group.add(l);
  }
  if (ex.includes('crown')) {
    for (let i = 0; i < 11; i++) {
      const l = new THREE.Mesh(SHARED.crownLeaf, SHARED.crownMat);
      const a = (i / 11) * Math.PI * 2;
      const tilt = i < 4 ? 0.15 : 0.5;
      l.position.y = topY - 0.01;
      l.rotation.set(Math.cos(a) * tilt, a, Math.sin(a) * tilt, 'YXZ');
      l.rotation.order = 'YXZ';
      l.rotation.set(tilt, a, 0);
      l.scale.setScalar(i < 4 ? 1.2 : 0.9);
      group.add(l);
    }
  }
  if (ex.includes('calyx')) {
    for (let i = 0; i < 7; i++) {
      const c = new THREE.Mesh(SHARED.calyx, SHARED.leafMat);
      const a = (i / 7) * Math.PI * 2;
      c.position.y = topY - 0.005;
      c.rotation.order = 'YXZ';
      c.rotation.set(1.25, a, 0);
      group.add(c);
    }
  }
}

export function prepareFruitAssets() {
  for (const t of FRUIT_TYPES) {
    t._geo = buildGeometry(t);
    t._topY = t._geo.attributes.position.getY(0); // 0번 정점 = 북극
    t._mat = new THREE.MeshStandardMaterial({
      map: colorTex(t.rind),
      bumpMap: t.bump ? grayTex(t.bump) : null,
      bumpScale: t.bumpScale ?? 1,
      roughness: t.rough ?? 0.5,
    });
  }
  // 폭탄
  const b = BOMB_TYPE;
  b._geo = new THREE.SphereGeometry(b.r, 32, 24);
  b._mat = new THREE.MeshStandardMaterial({ color: 0x232327, metalness: 0.55, roughness: 0.55, emissive: 0x550000, emissiveIntensity: 0 }); // 주철 포탄
  const sc = document.createElement('canvas'); sc.width = sc.height = 64;
  const ctx = sc.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,220,1)'); g.addColorStop(0.3, 'rgba(255,190,60,0.9)'); g.addColorStop(1, 'rgba(255,80,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  b._sparkTex = new THREE.CanvasTexture(sc);
}

export function makeFruitVisual(type) {
  if (type.model) return type.model.clone(true);
  const g = new THREE.Group();
  const body = new THREE.Mesh(type._geo, type._mat);
  body.userData.body = true;
  g.add(body);
  addExtras(g, type, type._topY);
  return g;
}

export function makeBombVisual() {
  const b = BOMB_TYPE;
  const g = new THREE.Group();
  const mat = b._mat.clone(); // 개별 점멸용
  const body = new THREE.Mesh(b._geo, mat);
  g.add(body);
  // 르네상스식 포탄(그라나타): 띠 없는 주철 구체 + 나무 도화선 마개
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.05, 10), new THREE.MeshStandardMaterial({ color: 0x6b4a2a, roughness: 0.9 }));
  cap.position.y = b.r;
  g.add(cap);
  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.1, 6), new THREE.MeshStandardMaterial({ color: 0xc8b48a }));
  fuse.position.set(0.02, b.r + 0.07, 0);
  fuse.rotation.z = -0.4;
  g.add(fuse);
  const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: b._sparkTex, blending: THREE.AdditiveBlending, depthWrite: false }));
  spark.position.set(0.045, b.r + 0.12, 0);
  spark.scale.setScalar(0.16);
  g.add(spark);
  g.userData.spark = spark;
  g.userData.bodyMat = mat;
  return g;
}

// ---------------------------------------------------------------------
// GLB 교체 (고품질 모델 파이프라인 연결부)
export async function loadFruitModels() {
  const scenes = await loadModelSet('fruits', FRUIT_TYPES.map(t => t.id));
  for (const [id, scene] of scenes) {
    const type = FRUIT_TYPES.find(t => t.id === id);
    type.model = normalizeModel(scene, type.r);
  }
  return scenes.size;
}

// 몸통(잎·꼭지·왕관 제외) 기준으로 중심을 원점에, 최대 지름을 2r 로 맞춘다.
// 바깥 그룹(outer)은 배율 1 → main.js 가 visual.scale 로 크기 보정을 해도 정규화가 유지된다.
// outer.userData.fleshHalf = 몸통 반지름(축별) → 단면 셰이더 정규화에 사용
export function normalizeModel(root, r) {
  root.traverse(o => { if (o.isMesh) o.userData.body = !/leaf|stem|crown/i.test(o.name); });
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  root.traverse(o => { if (o.isMesh && o.userData.body) box.expandByObject(o); });
  if (box.isEmpty()) box.setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  root.position.sub(center);
  const s = (2 * r) / Math.max(size.x, size.y, size.z);
  const wrap = new THREE.Group();
  wrap.add(root);
  wrap.scale.setScalar(s);
  const outer = new THREE.Group();
  outer.add(wrap);
  outer.userData.fleshHalf = size.multiplyScalar(s / 2).toArray();
  return outer;
}

// ---------------------------------------------------------------------
// 절단: 같은 비주얼을 2개 복제 → 각자 반대 방향 클리핑 평면 적용
//       뒷면(BackSide)은 단면 셰이더(src/flesh.js)로 렌더 → 과일별 과육 무늬
function cloneMat(m, plane) {
  const c = m.clone();
  c.clippingPlanes = [plane];
  c.side = THREE.FrontSide;
  return c;
}

export function makeHalves(pr, nWorld) {
  const type = pr.type;
  const invQ = pr.obj.quaternion.clone().invert();
  const nLocal = nWorld.clone().applyQuaternion(invQ).normalize();
  const halves = [];
  for (const sign of [1, -1]) {
    const obj = new THREE.Group();
    obj.position.copy(pr.obj.position);
    obj.quaternion.copy(pr.obj.quaternion);
    const plane = new THREE.Plane();
    const localPlane = new THREE.Plane(nLocal.clone().multiplyScalar(sign), 0);
    const v = pr.visual.clone(true);
    const bodies = [];
    v.traverse(o => {
      if (!o.isMesh) return;
      o.material = Array.isArray(o.material) ? o.material.map(m => cloneMat(m, plane)) : cloneMat(o.material, plane);
      if (o.userData.body) bodies.push(o);
    });
    // 단면 셰이더(src/flesh.js): 평면·역행렬은 updateHalfPlane 이 매 프레임 갱신
    const fleshU = { plane: new THREE.Vector4(), inv: new THREE.Matrix4() };
    const fleshMat = makeFleshMaterial(type, fleshU.plane, fleshU.inv, plane, pr.visual.userData.fleshHalf);
    for (const b of bodies) {
      const back = new THREE.Mesh(b.geometry, fleshMat);
      back.position.copy(b.position);
      back.quaternion.copy(b.quaternion);
      back.scale.copy(b.scale);
      b.parent.add(back);
    }
    obj.add(v);
    halves.push({
      obj, plane, localPlane, r: pr.r, visual: v, fleshU,
      dir: nWorld.clone().multiplyScalar(sign),
      vel: new THREE.Vector3(),
      spinAxis: new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(),
      spinRate: rnd(3, 8),
      life: 2.2,
      counter: null,
      shadow: null,
    });
  }
  return halves;
}

export function updateHalfPlane(h) {
  h.obj.updateMatrixWorld(true);
  h.plane.copy(h.localPlane).applyMatrix4(h.obj.matrixWorld);
  if (!h.fleshU) return; // 뿅망치 튕기기(spawnBouncer)처럼 단면이 없는 조각
  h.fleshU.plane.set(h.plane.normal.x, h.plane.normal.y, h.plane.normal.z, h.plane.constant);
  h.fleshU.inv.copy(h.visual.matrixWorld).invert();
}

export function disposeObject(obj) {
  obj.traverse(o => {
    if (o.isMesh || o.isSprite) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      // 공유 재질(타입별 _mat)은 유지, 복제 재질만 해제
      ms.forEach(m => { if (m.clippingPlanes || m.userData.disposable) m.dispose(); });
    }
  });
  obj.removeFromParent();
}
