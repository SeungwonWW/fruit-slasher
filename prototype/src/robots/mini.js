import * as THREE from 'three';
import { RMAT, shellMat, accentMat, glowMat, mesh, rbox, sphere, capsule, cyl, makeArm } from './materials.js';
import { createFace } from './face.js';

// 막내 홈봇 (이미지 4) / 정찰 막내 (variant 'scout') — spec §6-3, §6-4
// 치수는 scale 1 기준(m). rig 그룹에 scale s 를 적용한다.
export function buildMini(s, look) {
  const scout = look.variant === 'scout';
  const shell = shellMat();
  const accent = accentMat(look.accent);
  const root = new THREE.Group();
  const rig = new THREE.Group(); rig.scale.setScalar(s); root.add(rig);
  const tip = new THREE.Group(); rig.add(tip); // 격파 때 뒤로 넘어지는 그룹

  // 막내 = 네모 땅딸이, 정찰 = 길쭉이
  const bw = scout ? 0.54 : 0.8, bh = scout ? 0.66 : 0.6, bd = scout ? 0.42 : 0.5;
  const legH = scout ? 0.62 : 0.34;
  const footR = scout ? 0.09 : 0.11;
  const bodyY = footR * 2 + legH + bh / 2 - 0.02;

  // --- 다리 + 바퀴발
  const legs = [];
  for (const sd of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(sd * bw * 0.27, footR * 2 + legH, 0);
    const shin = mesh(cyl(0.06, scout ? 0.08 : 0.11, legH, 14), scout ? accent : shell); shin.position.y = -legH / 2;
    const foot = mesh(cyl(footR, footR, 0.12, 16), RMAT.joint); foot.rotation.z = Math.PI / 2; foot.position.y = -legH - footR + 0.02;
    const hub = mesh(cyl(footR * 0.5, footR * 0.5, 0.13, 12), accent); hub.rotation.z = Math.PI / 2; hub.position.y = foot.position.y;
    leg.add(shin, foot, hub);
    tip.add(leg);
    legs.push(leg);
  }

  // --- 몸통 = 머리 (화면이 몸 앞면 대부분)
  const body = new THREE.Group(); body.position.y = bodyY; tip.add(body);
  const head = new THREE.Group(); body.add(head);
  head.add(mesh(rbox(bw, bh, bd, 0.14), shell));
  const bezel = mesh(rbox(bw * 0.86, bh * 0.66, 0.04, 0.05), RMAT.glass); bezel.position.set(0, bh * 0.08, bd / 2 - 0.005);
  const face = createFace({ model: 'mini', eyeColor: look.eyeColor, w: bw * 0.78, h: bh * 0.56 });
  face.mesh.position.set(0, bh * 0.08, bd / 2 + 0.018);
  head.add(bezel, face.mesh);
  for (let i = -1; i <= 1; i++) { // 화면 아래 센서 3개
    const sn = mesh(cyl(0.028, 0.028, 0.02, 12), RMAT.sensor); sn.rotation.x = Math.PI / 2;
    sn.position.set(i * 0.08, -bh * 0.36, bd / 2 + 0.005);
    head.add(sn);
  }
  if (scout) { // 옆면 포인트 색 패널
    for (const sd of [-1, 1]) {
      const p = mesh(rbox(0.03, bh * 0.8, bd * 0.8, 0.012), accent); p.position.x = sd * (bw / 2 + 0.008);
      head.add(p);
    }
  }

  // --- helmet: 막내 = 헤드폰 같은 손잡이 아치, 정찰 = 긴 안테나 (반격 맞으면 튐)
  const helmet = new THREE.Group(); head.add(helmet);
  let antennaTip = null, antenna = null, topUnit;
  if (!scout) {
    const ar = bw * 0.46;
    const arch = mesh(new THREE.TorusGeometry(ar, 0.045, 10, 24, Math.PI), shell); arch.position.y = bh * 0.18;
    helmet.add(arch);
    for (const sd of [-1, 1]) {
      const cup = mesh(cyl(0.09, 0.09, 0.07, 16), accent); cup.rotation.z = Math.PI / 2;
      cup.position.set(sd * (bw / 2 + 0.02), bh * 0.18, 0);
      helmet.add(cup);
    }
    topUnit = bodyY + bh * 0.18 + ar + 0.05;
  } else {
    antenna = new THREE.Group(); antenna.position.y = bh / 2; helmet.add(antenna);
    const rod = mesh(cyl(0.012, 0.018, 0.5, 8), RMAT.joint); rod.position.y = 0.25;
    antennaTip = glowMat(new THREE.Color(look.eyeColor).getHex());
    const ball = mesh(sphere(0.05, 12, 10), antennaTip); ball.position.y = 0.52;
    antenna.add(rod, ball);
    topUnit = bodyY + bh / 2 + 0.57;
  }

  // --- 팔 (원래 이미지엔 없음. 던지는 동작을 보이기 위해 추가, U3)
  const shoulderY = bodyY + bh * 0.05;
  const armOpts = { y: shoulderY, s, shell, upper: 0.16, fore: 0.14, r: 0.05 };
  const armR = makeArm({ ...armOpts, x: bw / 2 + 0.06, side: 1 });
  const armL = makeArm({ ...armOpts, x: -(bw / 2 + 0.06), side: -1 });
  tip.add(armR.pivot, armL.pivot);
  if (scout) { // 왼팔 발사관 (장식)
    const tube = mesh(cyl(0.05, 0.05, 0.26, 12), RMAT.joint); tube.position.set(-0.07, -0.25, 0.04);
    const ring = mesh(cyl(0.056, 0.056, 0.04, 12), accent); ring.position.set(-0.07, -0.37, 0.04);
    armL.pivot.add(tube, ring);
  }

  return {
    root, body, head, helmet, armR, armL, face,
    flashMats: [shell, accent],
    topY: topUnit * s,
    idle(time, phase) {
      // 바퀴발로 통통: 다리가 번갈아 살짝 흔들리고 몸이 기우뚱
      legs.forEach((l, i) => { l.rotation.z = Math.sin(time * 5 + phase + i * Math.PI) * 0.06; });
      body.rotation.z = Math.sin(time * 2.5 + phase) * 0.04;
      if (antenna) antenna.rotation.z = Math.sin(time * 3 + phase) * 0.2;
      if (antennaTip) antennaTip.emissiveIntensity = Math.sin(time * 6 + phase) > 0 ? 1.6 : 0.3;
    },
    dying(dt) { tip.rotation.x = Math.max(-1.4, tip.rotation.x - dt * 2.4); },
  };
}
