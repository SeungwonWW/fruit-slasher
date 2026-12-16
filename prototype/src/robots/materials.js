import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// 공유 재질: 해제하지 않음 (userData.shared)
const shared = (m) => { m.userData.shared = true; return m; };
export const RMAT = {
  joint: shared(new THREE.MeshStandardMaterial({ color: 0x2b2d31, roughness: 0.5, metalness: 0.3 })),
  glass: shared(new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.1, metalness: 0.2 })),
  black: shared(new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.4 })),
  sensor: shared(new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.2, metalness: 0.5 })),
};

// 인스턴스 재질: 피격 플래시(emissive)를 받으므로 로봇마다 새로 만든다
export const shellMat = () => new THREE.MeshStandardMaterial({ color: 0xf2efea, roughness: 0.35, metalness: 0.05 });
export const accentMat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.4 });
// 스스로 빛나는 LED (flashMats 에 넣지 않음)
export const glowMat = (color) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.2, roughness: 0.3 });

// ---- 빌더 공용 도구 (단위: m, scale 1 기준. 빌더가 rig 그룹 전체에 scale 적용)
export const mesh = (g, m) => new THREE.Mesh(g, m);
export const rbox = (w, h, d, r = 0.06) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2) * 0.999);
export const sphere = (r, ws = 16, hs = 12) => new THREE.SphereGeometry(r, ws, hs);
export const capsule = (r, len, seg = 10) => new THREE.CapsuleGeometry(r, len, 4, seg);
export const cyl = (rt, rb, h, seg = 16) => new THREE.CylinderGeometry(rt, rb, h, seg);

const grilleCache = new Map();
// 세로 통풍 그릴 텍스처 (대장 옆구리)
export function grilleTex() {
  if (grilleCache.has('g')) return grilleCache.get('g');
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#3a3c40'; ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#16171a';
  for (let x = 4; x < 64; x += 8) ctx.fillRect(x, 0, 4, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  grilleCache.set('g', t);
  return t;
}

/**
 * 어깨 피벗 팔. pivot.rotation.x: 0 아래, 2.4 뒤, 4.4 앞(던짐), π 위.
 * anchor 는 rig 의 scale 을 상쇄(1/s)해서 손에 붙는 과일·백기가 월드 크기 그대로 보이게 한다.
 */
export function makeArm({ x, y, side, s, shell, upper = 0.3, fore = 0.28, r = 0.07, hand = 'ball', handMat = RMAT.joint }) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, 0);
  pivot.rotation.z = side * 0.12;
  pivot.add(mesh(sphere(r * 1.45), shell));
  const up = mesh(capsule(r, upper), shell); up.position.y = -upper / 2 - r * 0.6;
  const elbowY = -upper - r * 1.2;
  const elbow = mesh(sphere(r * 1.1, 12, 10), RMAT.joint); elbow.position.y = elbowY;
  const fa = mesh(capsule(r * 0.92, fore), shell); fa.position.y = elbowY - fore / 2 - r * 0.6;
  const handY = elbowY - fore - r * 1.3;
  pivot.add(up, elbow, fa);
  if (hand === 'fingers') {
    const palm = mesh(rbox(r * 1.6, r * 1.8, r * 0.8, 0.02), handMat); palm.position.y = handY;
    pivot.add(palm);
    for (let i = -1; i <= 1; i++) {
      const f = mesh(capsule(r * 0.22, r * 0.9, 6), handMat);
      f.position.set(i * r * 0.5, handY - r * 1.4, 0);
      pivot.add(f);
    }
  } else {
    const h = mesh(sphere(r * 1.15, 12, 10), handMat); h.position.y = handY;
    pivot.add(h);
  }
  const anchor = new THREE.Group();
  anchor.position.set(0, handY - r * 1.2, r * 0.6);
  anchor.scale.setScalar(1 / s);
  pivot.add(anchor);
  return { pivot, anchor };
}
