import * as THREE from 'three';
import { RMAT, shellMat, accentMat, mesh, rbox, sphere, capsule, cyl, makeArm, grilleTex } from './materials.js';
import { createFace } from './face.js';

// 대장 휴머노이드 (이미지 2): 전신 2족, 마디 팔다리, 가로 캡슐 헬멧 화면 — spec §6-1
export function buildHumanoid(s, look) {
  const shell = shellMat();
  const accent = accentMat(look.accent);
  const grille = new THREE.MeshStandardMaterial({ map: grilleTex(), roughness: 0.6 });
  const root = new THREE.Group();
  const rig = new THREE.Group(); rig.scale.setScalar(s); root.add(rig);
  const lower = new THREE.Group(); rig.add(lower); // 골반 아래
  const upper = new THREE.Group(); rig.add(upper); // 골반 위 (격파 때 분리)

  // --- 다리
  const legs = [];
  for (const sd of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(sd * 0.16, 1.08, 0);
    const hip = mesh(sphere(0.11), RMAT.joint);
    const thigh = mesh(capsule(0.1, 0.32), shell); thigh.position.y = -0.24;
    const knee = mesh(sphere(0.1), shell); knee.position.y = -0.48;
    const shin = mesh(capsule(0.085, 0.32), shell); shin.position.y = -0.72;
    const strut = mesh(rbox(0.05, 0.36, 0.05, 0.02), RMAT.black); strut.position.set(0, -0.74, -0.09);
    const ankle = mesh(sphere(0.07, 12, 10), RMAT.joint); ankle.position.y = -0.94;
    const shoe = mesh(rbox(0.16, 0.1, 0.28, 0.04), shell); shoe.position.set(0, -1.03, 0.04);
    const sole = mesh(rbox(0.16, 0.025, 0.28, 0.01), RMAT.joint); sole.position.set(0, -1.075, 0.04);
    leg.add(hip, thigh, knee, shin, strut, ankle, shoe, sole);
    lower.add(leg);
    legs.push(leg);
  }
  const pelvis = mesh(rbox(0.38, 0.18, 0.24, 0.06), RMAT.joint); pelvis.position.y = 1.16;
  lower.add(pelvis);
  for (const sd of [-1, 1]) {
    const cover = mesh(cyl(0.1, 0.1, 0.06, 20), shell); cover.rotation.z = Math.PI / 2; cover.position.set(sd * 0.21, 1.16, 0);
    const lens = mesh(cyl(0.04, 0.04, 0.065, 12), RMAT.black); lens.rotation.z = Math.PI / 2; lens.position.copy(cover.position);
    lower.add(cover, lens);
  }

  // --- 상체
  const waist = mesh(cyl(0.13, 0.15, 0.16, 16), RMAT.joint); waist.position.y = 1.3;
  upper.add(waist);
  const body = new THREE.Group(); body.position.y = 1.64; upper.add(body);
  const torso = mesh(rbox(0.6, 0.58, 0.38, 0.16), shell);
  const cam = mesh(sphere(0.07, 16, 12), RMAT.glass); cam.scale.set(0.75, 1, 0.5); cam.position.set(0, 0.08, 0.19);
  const ring = mesh(new THREE.TorusGeometry(0.075, 0.016, 8, 24), accent); ring.position.set(0, 0.08, 0.195); ring.scale.set(0.8, 1.05, 1);
  body.add(torso, cam, ring);
  for (const sd of [-1, 1]) { // 옆구리 세로 통풍 그릴
    const g = mesh(rbox(0.04, 0.4, 0.26, 0.015), grille); g.position.set(sd * 0.3, -0.02, 0);
    body.add(g);
  }
  const neck = mesh(cyl(0.06, 0.08, 0.14, 12), RMAT.joint); neck.position.y = 2.0;
  upper.add(neck);

  const head = new THREE.Group(); head.position.y = 2.2; upper.add(head);
  const helmet = new THREE.Group(); head.add(helmet);
  const skull = mesh(capsule(0.16, 0.2, 16), shell); skull.rotation.z = Math.PI / 2;
  const visor = mesh(rbox(0.42, 0.22, 0.08, 0.08), RMAT.glass); visor.position.z = 0.15;
  const face = createFace({ model: 'humanoid', eyeColor: look.eyeColor, w: 0.36, h: 0.17 });
  face.mesh.position.z = 0.2;
  const tag = mesh(rbox(0.03, 0.08, 0.1, 0.01), accent); tag.position.set(0.34, 0, 0);
  helmet.add(skull, visor, face.mesh, tag);

  // --- 팔
  const armOpts = { y: 1.86, s, shell, upper: 0.3, fore: 0.28, r: 0.08, hand: 'fingers', handMat: shell };
  const armR = makeArm({ ...armOpts, x: 0.42, side: 1 });
  const armL = makeArm({ ...armOpts, x: -0.42, side: -1 });
  upper.add(armR.pivot, armL.pivot);

  return {
    root, body, head, helmet, armR, armL, face,
    flashMats: [shell, accent],
    topY: 2.42 * s,
    idle(time, phase) {
      // 좌우 무게 이동
      const w = Math.sin(time * 1.6 + phase);
      upper.rotation.z = w * 0.035;
      upper.position.x = w * 0.03;
      legs[0].rotation.z = w * 0.04; legs[1].rotation.z = w * 0.04;
    },
    dying(dt) {
      // 상체는 위·뒤로 튀고 하체는 주저앉음
      upper.position.y += dt * 1.2;
      upper.rotation.x = Math.max(-0.9, upper.rotation.x - dt * 1.5);
      lower.scale.y = Math.max(0.4, lower.scale.y - dt * 0.8);
    },
  };
}
