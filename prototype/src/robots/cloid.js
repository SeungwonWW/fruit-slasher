import * as THREE from 'three';
import { RMAT, shellMat, glowMat, mesh, rbox, sphere, capsule, cyl, makeArm } from './materials.js';
import { createFace } from './face.js';

// 클로이 선배 (이미지 3): 바퀴 베이스 + 무릎 꿇은 듯 접힌 하체 + 상체 휴머노이드 — spec §6-2
export function buildCloid(s, look) {
  const shell = shellMat();
  const root = new THREE.Group();
  const rig = new THREE.Group(); rig.scale.setScalar(s); root.add(rig);
  const roller = new THREE.Group(); rig.add(roller); // 좌우로 굴러다니는 전체
  const lower = new THREE.Group(); roller.add(lower); // 베이스 + 하체
  const upper = new THREE.Group(); roller.add(upper); // 골반 위

  // --- 바퀴 베이스
  const skirt = mesh(cyl(0.44, 0.46, 0.06, 28), RMAT.joint); skirt.position.y = 0.03;
  const base = mesh(cyl(0.4, 0.43, 0.3, 28), shell); base.position.y = 0.21;
  const top = mesh(cyl(0.36, 0.4, 0.04, 28), shell); top.position.y = 0.38;
  const led = mesh(new THREE.TorusGeometry(0.415, 0.015, 6, 36), glowMat(look.accent)); led.rotation.x = Math.PI / 2; led.position.y = 0.3;
  const panel = mesh(rbox(0.22, 0.1, 0.04, 0.02), RMAT.glass); panel.position.set(0, 0.2, 0.42);
  lower.add(skirt, base, top, led, panel);
  // 접힌 하체: 베이스 위에서 앞으로 → 무릎 → 뒤로 골반까지
  for (const sd of [-1, 1]) {
    const shin = mesh(capsule(0.09, 0.28), shell); shin.position.set(sd * 0.11, 0.56, 0.06); shin.rotation.x = 0.55;
    const knee = mesh(sphere(0.1), shell); knee.position.set(sd * 0.11, 0.72, 0.15);
    const thigh = mesh(capsule(0.1, 0.22), shell); thigh.position.set(sd * 0.11, 0.86, 0.06); thigh.rotation.x = -0.75;
    lower.add(shin, knee, thigh);
  }

  // --- 상체
  const pelvis = mesh(cyl(0.18, 0.2, 0.14, 20), RMAT.joint); pelvis.position.y = 1.0;
  upper.add(pelvis);
  const body = new THREE.Group(); body.position.y = 1.27; upper.add(body);
  const torso = mesh(rbox(0.5, 0.48, 0.34, 0.14), shell);
  const chest = mesh(sphere(0.1, 16, 12), RMAT.glass); chest.scale.set(0.7, 1.1, 0.35); chest.position.set(0, 0.04, 0.17);
  body.add(torso, chest);

  const neck = mesh(cyl(0.06, 0.07, 0.12, 12), RMAT.joint); neck.position.y = 1.56;
  upper.add(neck);
  const head = new THREE.Group(); head.position.y = 1.72; upper.add(head);
  const helmet = new THREE.Group(); head.add(helmet); // 머리 전체가 튐
  const skull = mesh(sphere(0.2, 24, 18), shell); skull.scale.set(1.05, 0.95, 0.95);
  const visor = mesh(rbox(0.32, 0.19, 0.08, 0.06), RMAT.glass); visor.position.z = 0.17;
  const face = createFace({ model: 'cloid', eyeColor: look.eyeColor, w: 0.27, h: 0.15 });
  face.mesh.position.z = 0.22;
  const ear = (sd) => { const e = mesh(cyl(0.05, 0.05, 0.04, 14), RMAT.joint); e.rotation.z = Math.PI / 2; e.position.x = sd * 0.205; return e; };
  helmet.add(skull, visor, face.mesh, ear(-1), ear(1));

  // --- 팔 (두 손 위에 과일 3개를 얹어 퍼 올림)
  const armOpts = { y: 1.44, s, shell, upper: 0.26, fore: 0.24, r: 0.055, hand: 'fingers' };
  const armR = makeArm({ ...armOpts, x: 0.33, side: 1 });
  const armL = makeArm({ ...armOpts, x: -0.33, side: -1 });
  upper.add(armR.pivot, armL.pivot);

  return {
    root, body, head, helmet, armR, armL, face,
    flashMats: [shell],
    topY: 1.92 * s,
    panOffset: 0.15 * s,
    idle(time, phase, state) {
      // 베이스가 좌우로 천천히 굴러다님 (root.x 는 Monster 가 덮어쓰므로 내부 그룹)
      if (state !== 'exit') roller.position.x = Math.sin(time * 0.7 + phase) * 0.08;
      upper.rotation.z = Math.sin(time * 1.4 + phase) * 0.03;
    },
    dying(dt) {
      upper.rotation.x = Math.min(1.1, upper.rotation.x + dt * 2.2); // 상체가 앞으로 꺾이고
      lower.position.x -= dt * 0.9; // 베이스는 반대로 굴러감
    },
    exiting(dt) { roller.position.z -= dt * 1.5; },
  };
}
