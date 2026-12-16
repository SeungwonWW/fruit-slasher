import * as THREE from 'three';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { createFace as defaultCreateFace } from './face.js';

// =====================================================================
// GLB 로봇 → Parts 계약 (src/robots/index.js 의 빌더와 같은 객체를 돌려준다)
// 모델 규칙 (README "로봇·무기 GLB로 교체하기"):
//  - 단위 m, 크기 1 기준, 발바닥 = 원점(y=0), 정면 = +Z
//  - 노드 이름: body · head · helmet(선택, 없으면 head) · armR · armL · handR/handL(선택) · face(선택)
//  - armR/armL 는 어깨 위치의 피벗. 팔은 아래(-Y)로 늘어뜨린 상태가 회전 0
//    (게임이 rotation.x 를 0 아래 · 2.4 뒤 · 4.4 앞으로 던짐 · π 위 로 직접 설정)
//  - face: 얼굴 화면 위치. 평면 메시면 그 크기에 맞춰 표정 화면을 붙이고 원래 메시는 숨김
// =====================================================================

const v3 = new THREE.Vector3();

// 게임이 직접 위치·회전을 덮어쓰는 노드(helmet, 팔 피벗)는 감싸서 원래 배치를 지킨다:
// parent > holder(원래 변환) > ctrl(항등, 게임이 조작) > node(항등)
function controlled(node) {
  const holder = new THREE.Group();
  holder.position.copy(node.position); holder.quaternion.copy(node.quaternion); holder.scale.copy(node.scale);
  const parent = node.parent;
  const i = parent.children.indexOf(node);
  parent.remove(node);
  parent.children.splice(i, 0, holder); holder.parent = parent;
  const ctrl = new THREE.Group();
  holder.add(ctrl);
  ctrl.add(node);
  node.position.set(0, 0, 0); node.quaternion.identity(); node.scale.set(1, 1, 1);
  return ctrl;
}

function makeAnchor(parent, pos) {
  const anchor = new THREE.Group();
  if (pos) anchor.position.copy(pos);
  parent.add(anchor);
  return anchor;
}

export function buildRobotFromGLB(template, s, look, createFace = defaultCreateFace) {
  const model = skeletonClone(template);
  const root = new THREE.Group();
  const rig = new THREE.Group(); rig.scale.setScalar(s); root.add(rig);
  const tip = new THREE.Group(); rig.add(tip); // 격파 때 뒤로 넘어지는 그룹
  tip.add(model);

  // 재질은 로봇마다 복제(피격 점멸), 지오메트리는 템플릿과 공유 → 해제하지 않도록 표시
  const flashMats = [];
  model.traverse(o => {
    if (!o.isMesh) return;
    o.geometry.userData.shared = true;
    const clone = (m) => {
      const c = m.clone();
      if (c.isMeshStandardMaterial) { c.userData.baseEmissive = c.emissive.clone(); flashMats.push(c); } // 점멸 후 원래 발광색으로 복귀
      return c;
    };
    o.material = Array.isArray(o.material) ? o.material.map(clone) : clone(o.material);
  });

  const node = (n) => model.getObjectByName(n);
  const body = node('body') ?? model;
  const head = node('head') ?? body;
  const helmet = controlled(node('helmet') ?? head);

  // 크기 기준값 (root 가 원점·배율 1일 때 계산)
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3()).divideScalar(s);

  const arm = (side) => {
    const key = side > 0 ? 'R' : 'L';
    const armNode = node(`arm${key}`);
    let pivot;
    if (armNode) pivot = controlled(armNode);
    else { // 팔이 없는 모델: 보이지 않는 빈 팔 (던지기 동작은 과일 위치만 움직임)
      pivot = new THREE.Group();
      pivot.position.set(side * size.x * 0.5, size.y * 0.6, 0);
      model.add(pivot);
    }
    const hand = node(`hand${key}`);
    const anchor = hand ? makeAnchor(hand) : makeAnchor(pivot, new THREE.Vector3(0, -size.y * 0.3, size.z * 0.15));
    return { pivot, anchor };
  };
  const armR = arm(1), armL = arm(-1);

  // 얼굴 화면
  const faceNode = node('face');
  let fw = size.x * 0.4, fh = size.x * 0.22;
  let facePos = null, faceRot = new THREE.Euler();
  if (faceNode?.isMesh) {
    // 부모 공간 경계 상자에서 가장 얇은 축 = 화면 법선 (Blender 평면은 XZ로 내보내지는 경우가 많음)
    faceNode.geometry.computeBoundingBox();
    faceNode.updateMatrix();
    const fbox = faceNode.geometry.boundingBox.clone().applyMatrix4(faceNode.matrix);
    const sz = fbox.getSize(new THREE.Vector3());
    const c = fbox.getCenter(new THREE.Vector3());
    const n = new THREE.Vector3();
    if (sz.z <= sz.x && sz.z <= sz.y) { fw = sz.x; fh = sz.y; n.set(0, 0, 1); }
    else if (sz.y <= sz.x) { fw = sz.x; fh = sz.z; n.set(0, 1, 0); faceRot.set(-Math.PI / 2, 0, 0); }
    else { fw = sz.z; fh = sz.y; n.set(1, 0, 0); faceRot.set(0, Math.PI / 2, 0); }
    facePos = c.addScaledVector(n, 0.005);
    faceNode.visible = false;
  } else if (faceNode) {
    facePos = faceNode.position.clone().add(new THREE.Vector3(0, 0, 0.005));
  }
  const face = createFace({ model: look.model, eyeColor: look.eyeColor, w: fw, h: fh });
  if (faceNode) {
    face.mesh.position.copy(facePos);
    face.mesh.rotation.copy(faceRot);
    faceNode.parent.add(face.mesh);
  } else {
    face.mesh.position.set(0, 0, size.z * 0.5 + 0.01);
    head.add(face.mesh);
  }

  // anchor 는 로봇 크기를 상쇄해 손에 붙는 과일·백기가 월드 크기 그대로 보이게 한다
  root.updateMatrixWorld(true);
  for (const a of [armR, armL]) { a.anchor.parent.getWorldScale(v3); a.anchor.scale.set(1 / v3.x, 1 / v3.y, 1 / v3.z); }

  root.updateMatrixWorld(true);
  const topY = new THREE.Box3().setFromObject(model).max.y;
  const baseRotZ = body.rotation.z;

  return {
    root, body, head, helmet, armR, armL, face, flashMats, topY,
    idle(time, phase) { body.rotation.z = baseRotZ + Math.sin(time * 2.2 + phase) * 0.035; },
    dying(dt) { tip.rotation.x = Math.max(-1.4, tip.rotation.x - dt * 2.4); },
  };
}
