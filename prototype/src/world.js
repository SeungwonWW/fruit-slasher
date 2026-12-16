import * as THREE from 'three';
import { CONFIG } from './config.js';

function canvasTexture(w, h, paint, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

const rand = (a, b) => a + Math.random() * (b - a);
const M = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });

// LG전자 사이언스파크 광장 (docs/superpowers/specs/2026-12-16-lg-robot-theme-design.md §8)
// 보도블록 광장 + 흰 받침대 + 소나무·가로등 + "Life's Good" 조형물 + 유리 외벽 건물
export function createWorld(scene) {
  const fogColor = new THREE.Color(0xd3e6f4);
  scene.background = canvasTexture(16, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#3f7fcf'); g.addColorStop(0.5, '#8cc0ec'); g.addColorStop(0.75, '#cfe5f6'); g.addColorStop(1, '#e4f0f8');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
  scene.fog = new THREE.Fog(fogColor, 32, 110);

  scene.add(new THREE.HemisphereLight(0xe4f1ff, 0x7d7b74, 1.05));
  const sun = new THREE.DirectionalLight(0xfffaf0, 2.0); // 맑은 낮
  sun.position.set(7, 12, 6);
  scene.add(sun);

  // 바닥: 회색 직사각 보도블록 (어긋나게 쌓은 격자)
  const paving = canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#8f908c'; ctx.fillRect(0, 0, w, h); // 줄눈
    const bw = 64, bh = 32;
    for (let y = 0; y < h / bh; y++) for (let x = -1; x < w / bw; x++) {
      const l = rand(60, 71);
      ctx.fillStyle = `hsl(40, 4%, ${l}%)`;
      ctx.fillRect(x * bw + (y % 2) * (bw / 2) + 2, y * bh + 2, bw - 4, bh - 4);
    }
  });
  paving.repeat.set(80, 80);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshStandardMaterial({ map: paving, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2;
  ground.userData.flat = true;
  scene.add(ground);
  // 플레이어 → 로봇 방향 붉은(테라코타) 블록 띠 1줄 (과일 경로 정중앙은 피함)
  const redPave = canvasTexture(128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#7d4a3c'; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < 8; y++) for (let x = -1; x < 2; x++) {
      ctx.fillStyle = `hsl(14, 42%, ${rand(44, 52)}%)`;
      ctx.fillRect(x * 64 + (y % 2) * 32 + 2, y * 32 + 2, 60, 28);
    }
  });
  redPave.repeat.set(1, 18);
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 72), new THREE.MeshStandardMaterial({ map: redPave, roughness: 0.95 }));
  strip.rotation.x = -Math.PI / 2; strip.position.set(-4.4, 0.004, -24);
  strip.userData.flat = true;
  scene.add(strip);

  // 로봇이 서는 흰 받침대 (윗면은 연회색으로 흰 로봇과 구분)
  const plinthWhite = M(0xeeeeea, { roughness: 0.6 });
  const plinthTop = M(0xb7bbbf, { roughness: 0.8 });
  const plat = new THREE.Mesh(new THREE.BoxGeometry(30, CONFIG.platformY, 6),
    [plinthWhite, plinthWhite, plinthTop, plinthWhite, plinthWhite, plinthWhite]);
  plat.position.set(0, CONFIG.platformY / 2, CONFIG.monsterZ);
  scene.add(plat);
  // 앞쪽 낮은 화단 + 관목 (기존 보루 자리)
  const planter = new THREE.Mesh(new THREE.BoxGeometry(28.5, 0.45, 0.9), M(0xcfcfca, { roughness: 0.9 }));
  planter.position.set(0, 0.225, CONFIG.monsterZ + 3.4);
  scene.add(planter);
  const shrubMats = [M(0x2f5a2c), M(0x3b6b34), M(0x284d27)];
  for (let x = -13.8; x <= 13.8; x += 0.55) {
    const sh = new THREE.Mesh(new THREE.IcosahedronGeometry(rand(0.28, 0.4), 0), shrubMats[Math.floor(Math.random() * 3)]);
    sh.position.set(x + rand(-0.1, 0.1), 0.5, CONFIG.monsterZ + 3.4 + rand(-0.15, 0.15));
    sh.scale.y = 0.7; sh.rotation.y = Math.random() * 3;
    scene.add(sh);
  }

  // 소나무: 굽은 줄기 + 납작한 잎 덩어리 + 지지목 3개 (이미지 1)
  const barkMat = M(0x6b4a33);
  const needleMats = [M(0x2c5631), M(0x355f38), M(0x24492a)];
  const stakeMat = M(0xc2ab82);
  const pine = (x, z, k = 1) => {
    const g = new THREE.Group();
    let px = 0, py = 0, lean = rand(-0.25, 0.25);
    for (let i = 0; i < 3; i++) { // 줄기 3마디, 조금씩 휘어짐
      const len = 1.6 * k;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.13 * k * (1 - i * 0.2), 0.16 * k * (1 - i * 0.2), len, 7), barkMat);
      seg.position.set(px + Math.sin(lean) * len / 2, py + Math.cos(lean) * len / 2, 0);
      seg.rotation.z = -lean;
      g.add(seg);
      px += Math.sin(lean) * len; py += Math.cos(lean) * len;
      lean += rand(-0.3, 0.3);
      if (i > 0) for (let j = 0; j < 2; j++) { // 잎 덩어리
        const f = new THREE.Mesh(new THREE.SphereGeometry(rand(0.7, 1.0) * k, 9, 6), needleMats[(i + j) % 3]);
        f.scale.set(1.3, 0.38, 1.1);
        f.position.set(px + rand(-0.9, 0.9) * k, py + rand(-0.3, 0.3) * k, rand(-0.5, 0.5) * k);
        g.add(f);
      }
    }
    const crown = new THREE.Mesh(new THREE.SphereGeometry(1.1 * k, 9, 6), needleMats[0]);
    crown.scale.set(1.4, 0.4, 1.2); crown.position.set(px, py + 0.3 * k, 0);
    g.add(crown);
    for (let i = 0; i < 3; i++) { // 지지목
      const a = (i / 3) * Math.PI * 2 + 0.4;
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.2 * k, 5), stakeMat);
      st.position.set(Math.cos(a) * 0.55 * k, 0.95 * k, Math.sin(a) * 0.55 * k);
      st.rotation.set(Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45);
      g.add(st);
    }
    g.position.set(x, 0, z);
    g.rotation.y = Math.random() * Math.PI * 2;
    scene.add(g);
  };
  // 양옆 깊이감 단서 (x=±9 로봇이 가려지지 않게 z -18 앞쪽과 -28 뒤쪽에만)
  [[-8, -5], [8.5, -6], [-9, -12], [13.5, -21], [-12, -17], [12.5, -10],
   [-11, -30], [11, -31], [-17, -26], [18, -27], [-20, -12], [21, -16]].forEach(([x, z]) => pine(x, z, rand(0.9, 1.2)));

  // 가로등 + LG 레드 세로 배너
  const poleMat = M(0x3a3d42, { metalness: 0.5, roughness: 0.5 });
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4d8, emissiveIntensity: 0.6 });
  const bannerTex = canvasTexture(64, 160, (ctx, w, h) => {
    ctx.fillStyle = '#c8102e'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, h * 0.08, w, 4); ctx.fillRect(0, h * 0.9, w, 4);
  });
  const flags = [];
  for (const side of [-1, 1]) {
    for (const z of side < 0 ? [-6, -14] : [-6]) { // 오른쪽 뒤는 "Life's Good" 자리
      const x = side * 6.4;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4.2, 8), poleMat); pole.position.set(x, 2.1, z);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.05, 0.05), poleMat); arm.position.set(x - side * 0.3, 4.15, z);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.22), lampMat); head.position.set(x - side * 0.55, 4.08, z);
      scene.add(pole, arm, head);
      // 배너는 바깥쪽(과일 경로 반대)으로 매단다
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 1.4, 8, 1),
        new THREE.MeshStandardMaterial({ map: bannerTex, side: THREE.DoubleSide, roughness: 0.85 }));
      banner.geometry.translate(0.275, 0, 0);
      if (side < 0) banner.rotation.y = Math.PI;
      banner.position.set(x + side * 0.06, 3.0, z);
      banner.userData.base = banner.geometry.attributes.position.array.slice();
      scene.add(banner);
      flags.push(banner);
    }
  }

  // "Life's Good" 빨간 입체 글자 (spec §8-1): 캔버스 글자를 여러 장 겹쳐 두께 흉내
  const letterTex = canvasTexture(1024, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.font = 'bold 230px Georgia, "Times New Roman", serif';
    ctx.fillText("Life's", w / 2, 225);
    ctx.fillText('Good', w / 2, 470);
  });
  letterTex.wrapS = letterTex.wrapT = THREE.ClampToEdgeWrapping;
  const sign = new THREE.Group();
  const sw = 3.8, shh = 1.9, layers = 9;
  const signGeo = new THREE.PlaneGeometry(sw, shh);
  for (let i = 0; i < layers; i++) {
    const mat = new THREE.MeshStandardMaterial({ map: letterTex, color: i === 0 ? 0xd3163c : 0x8f0f27, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.45 });
    const p = new THREE.Mesh(signGeo, mat);
    p.position.z = -i * 0.035;
    sign.add(p);
  }
  const signBase = new THREE.Mesh(new THREE.BoxGeometry(sw * 0.95, 0.32, 0.9), M(0xf2f2ef, { roughness: 0.6 }));
  signBase.position.set(0, -shh / 2 - 0.12, -0.15);
  sign.add(signBase);
  sign.position.set(8.4, shh / 2 + 0.3, -15);
  sign.rotation.y = -0.4; // 플레이어 쪽으로 살짝 돌림
  scene.add(sign);

  // 벤치·둥근 바위 (소품)
  const benchMat = M(0x8a6a48);
  [[-5.4, -9, 0], [5.4, -10, 0]].forEach(([x, z]) => {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 1.6), benchMat); seat.position.set(x, 0.45, z);
    const leg1 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.42, 0.08), poleMat); leg1.position.set(x, 0.21, z - 0.65);
    const leg2 = leg1.clone(); leg2.position.z = z + 0.65;
    scene.add(seat, leg1, leg2);
  });
  const rockMat = M(0xb8b2a6, { roughness: 1 });
  [[-7.5, -19, 0.5], [7.8, -4.5, 0.4], [-14, -6, 0.6]].forEach(([x, z, r]) => {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), rockMat);
    rock.position.set(x, r * 0.55, z); rock.scale.y = 0.7;
    scene.add(rock);
  });

  // 원경: 유리 외벽 오피스 동 (청록 유리 격자 + 흰 가로 띠)
  const glassTex = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#28485a'; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        ctx.fillStyle = `hsl(198, ${rand(28, 42)}%, ${rand(30, 46)}%)`;
        ctx.fillRect(x * 32 + 1, y * 32 + 1, 30, 26);
      }
      ctx.fillStyle = '#c9d3d9'; ctx.fillRect(0, y * 32 + 27, w, 5); // 층 띠
    }
  });
  const capMat = M(0xc8ced2, { fog: false });
  const building = (x, z, w, h, d, steps = 0) => {
    const tex = glassTex.clone(); tex.needsUpdate = true;
    tex.repeat.set(w / 14, h / 14);
    // 안개를 받으면 하얗게 날아가 과일·흰 로봇이 묻히므로 fog 제외 (spec §2 실패 조건)
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.25, metalness: 0.35, fog: false });
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    b.position.set(x, h / 2, z);
    scene.add(b);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.8, d + 0.6), capMat);
    cap.position.set(x, h + 0.4, z);
    scene.add(cap);
    for (let i = 1; i <= steps; i++) { // 계단식 꼭대기
      const sw2 = w * (1 - i * 0.22), sh2 = 4;
      const top = new THREE.Mesh(new THREE.BoxGeometry(sw2, sh2, d * 0.8), mat);
      top.position.set(x + (w - sw2) / 2, h + 0.8 + (i - 0.5) * sh2, z);
      scene.add(top);
    }
  };
  building(-34, -78, 34, 26, 16, 0);
  building(2, -96, 40, 20, 16, 0);
  building(36, -80, 26, 30, 16, 2);
  building(-70, -92, 30, 22, 14, 0);
  building(70, -96, 30, 18, 14, 0);

  // 베기 구간 바닥 가이드 (SPEC 7장)
  const zone = new THREE.Group();
  const fillMat = new THREE.MeshBasicMaterial({ color: 0x5ad1ff, transparent: true, opacity: 0.16, depthWrite: false });
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), fillMat);
  fill.rotation.x = -Math.PI / 2;
  zone.add(fill);
  const lineMat = new THREE.MeshBasicMaterial({ color: 0x2fa8ff, transparent: true, opacity: 0.6, depthWrite: false });
  const nearLine = new THREE.Mesh(new THREE.PlaneGeometry(CONFIG.zoneHalfWidth * 2, 0.04), lineMat);
  nearLine.rotation.x = -Math.PI / 2;
  const farLine = nearLine.clone();
  zone.add(nearLine, farLine);
  zone.position.y = 0.012;
  scene.add(zone);


  function setReach(reach) {
    const near = CONFIG.sliceNear, far = CONFIG.sliceFar - reach;
    fill.scale.set(CONFIG.zoneHalfWidth * 2, near - far, 1);
    fill.position.z = (near + far) / 2;
    nearLine.position.z = near;
    farLine.position.z = far;
  }
  setReach(0);


  function update(t) {
    // 배너 펄럭임 (깃대에서 멀수록 크게)
    for (const f of flags) {
      const pos = f.geometry.attributes.position, base = f.userData.base;
      for (let i = 0; i < pos.count; i++) {
        const x = base[i * 3];
        pos.array[i * 3 + 2] = Math.sin(x * 6 - t * 4 + f.position.z) * 0.08 * x;
      }
      pos.needsUpdate = true;
    }
  }

  // 실시간 그림자 대상 (화질 '중간' 이상에서 사용, src/graphics.js)
  //  - 바닥·띠: 받기만 · 원경 건물(fog 제외 재질): 그림자 카메라 밖이라 제외 · 반투명 가이드(MeshBasic): 제외
  scene.traverse(o => {
    if (!o.isMesh || !o.material.isMeshStandardMaterial) return;
    if (o.material.fog === false) return;
    o.receiveShadow = true;
    o.castShadow = !o.userData.flat;
  });

  return { setReach, update, sun };
}
