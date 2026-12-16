import * as THREE from 'three';

const rnd = (a, b) => a + Math.random() * (b - a);

// 조준 링 텍스처 (흰색 → 재질 color 로 착색)
function ringTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  // 밝은 하늘·유리 건물·보도블록 위에서도 보이도록 검은 테두리 + 흰 심(재질 color 로 착색)
  ctx.strokeStyle = 'rgba(0,0,0,0.85)';
  ctx.lineWidth = 18;
  ctx.beginPath(); ctx.arc(64, 64, 46, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 10;
  ctx.beginPath(); ctx.arc(64, 64, 46, 0, Math.PI * 2); ctx.stroke();
  return new THREE.CanvasTexture(c);
}

function radialTexture(inner, outer, blotchy = false) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  if (blotchy) {
    for (let i = 0; i < 14; i++) {
      const x = 64 + rnd(-30, 30), y = 64 + rnd(-30, 30), r = rnd(12, 34);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    }
  } else {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, inner); g.addColorStop(1, outer);
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(c);
}

// 파티클(과즙), 바닥 얼룩, 블롭 그림자, 칼 궤적, 팝업, 플래시/흔들림
export class Effects {
  constructor(scene, trailCanvas, popupLayer, flashEl) {
    this.scene = scene;
    this.trailCanvas = trailCanvas;
    this.tctx = trailCanvas.getContext('2d');
    this.popupLayer = popupLayer;
    this.flashEl = flashEl;
    this.time = 0;

    // 과즙 파티클 (InstancedMesh)
    this.MAX = 900;
    this.inst = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({ roughness: 0.3 }),
      this.MAX,
    );
    this.inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.inst.frustumCulled = false;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color(1, 1, 1);
    for (let i = 0; i < this.MAX; i++) { this.inst.setMatrixAt(i, zero); this.inst.setColorAt(i, white); }
    scene.add(this.inst);
    this.parts = [];
    this.free = Array.from({ length: this.MAX }, (_, i) => i);
    this.dummy = new THREE.Object3D();
    this.zeroM = zero;

    // 바닥 얼룩
    this.splatTex = radialTexture(null, null, true);
    this.splats = [];
    this.splatGeo = new THREE.PlaneGeometry(1, 1);
    this.splatGeo.rotateX(-Math.PI / 2);

    // 블롭 그림자 (SPEC D3)
    this.shadowTex = radialTexture('rgba(255,255,255,0.85)', 'rgba(255,255,255,0)'); // 흰색 → 재질 color 로 착색
    this.ringTex = ringTexture();
    this.shadowGeo = new THREE.PlaneGeometry(1, 1);
    this.shadowGeo.rotateX(-Math.PI / 2);

    // 궤적
    this.trail = [];
    this.trailColor = '#ffffff';
    this.shakeAmt = 0;
    this.shakeOffset = new THREE.Vector3();
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio, 2);
    this.dpr = dpr;
    this.trailCanvas.width = innerWidth * dpr;
    this.trailCanvas.height = innerHeight * dpr;
  }

  // ---------- 그림자 ----------
  makeShadow() {
    const m = new THREE.Mesh(this.shadowGeo, new THREE.MeshBasicMaterial({
      map: this.shadowTex, transparent: true, depthWrite: false, opacity: 0.6,
      polygonOffset: true, polygonOffsetFactor: -4,
    }));
    m.renderOrder = 2;
    this.scene.add(m);
    return m;
  }
  updateShadow(shadow, pos, r, live = false) {
    const h = Math.max(0, pos.y);
    shadow.position.set(pos.x, 0.02, pos.z);
    const s = r * 2.4 * (1 + h * 0.22);
    shadow.scale.set(s, 1, s);
    shadow.material.opacity = THREE.MathUtils.clamp(0.75 - h * 0.09, 0.15, 0.75);
    // 사정거리 안이면 그림자가 밝은 하늘색으로 바뀜 (바닥 구간 표시와 같은 색)
    shadow.material.color.setHex(live ? 0x1fbf45 : 0x000000); // 공격 가능: 초록 (조준 링과 같은 색)
    shadow.visible = pos.z > -21 || pos.y < 0.5; // 단상 위에서는 숨김
  }
  // 조준 링: 사정거리에 가까워질수록 과일 쪽으로 좁혀지고, 진입 순간 과일에 딱 맞으며 밝게 고정
  makeRing(bomb) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.ringTex, transparent: true, depthWrite: false, depthTest: false, opacity: 0,
    }));
    sp.renderOrder = 5;
    sp.userData.bomb = bomb;
    sp.visible = false;
    this.scene.add(sp);
    return sp;
  }
  updateRing(ring, pos, r, lead, live, t) {
    if (!ring) return;
    const LEAD = this.ringLead;
    const mat = ring.material;
    ring.position.copy(pos);
    // 멀리서도 보이도록 화면상 최소 크기 보장 (거리에 비례한 월드 크기)
    const base = Math.max(r * 2.7, Math.max(1, -pos.z) * 0.085);
    if (live) {
      ring.visible = true;
      const pulse = 1 + Math.sin(t * 16) * 0.06;
      ring.scale.setScalar(base * pulse);
      mat.color.setHex(ring.userData.bomb ? 0xff3030 : 0x3dff5a); // 공격 가능: 형광 초록
      mat.opacity = 0.95;
    } else if (lead > 0 && lead < LEAD) {
      // 접근 중: 링이 크게 시작해서 진입 시점에 과일 크기(r*2.7)로 수렴
      const k = lead / LEAD;
      ring.visible = true;
      ring.scale.setScalar(base * (1 + k * 2.2));
      mat.color.setHex(ring.userData.bomb ? 0xff8080 : 0xffd23a); // 접근 중: 노랑
      mat.opacity = 0.35 + (1 - k) * 0.45;
    } else {
      ring.visible = false; // 아직 멀거나, 이미 지나침
    }
  }
  removeRing(ring) {
    if (!ring) return;
    this.scene.remove(ring);
    ring.material.dispose();
  }
  removeShadow(shadow) {
    if (!shadow) return;
    this.scene.remove(shadow);
    shadow.material.dispose();
  }

  // ---------- 파티클 ----------
  burst(pos, color, n = 16, speed = 3, dir = null, sizeMin = 0.012, sizeMax = 0.035) {
    const c = new THREE.Color(color);
    for (let i = 0; i < n && this.free.length; i++) {
      const idx = this.free.pop();
      const v = new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(speed * rnd(0.3, 1));
      if (dir) v.addScaledVector(dir, rnd(-1, 1) * speed * 0.7);
      v.y += speed * 0.35;
      const life = rnd(0.45, 0.9);
      this.parts.push({ idx, pos: pos.clone(), vel: v, life, max: life, size: rnd(sizeMin, sizeMax) });
      this.inst.setColorAt(idx, c);
    }
    this.inst.instanceColor.needsUpdate = true;
  }

  splat(x, z, color, size) {
    let s = this.splats.find(sp => sp.life <= 0);
    if (!s) {
      if (this.splats.length >= 40) s = this.splats.reduce((a, b) => (a.life < b.life ? a : b));
      else {
        const mesh = new THREE.Mesh(this.splatGeo, new THREE.MeshBasicMaterial({
          map: this.splatTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
        }));
        mesh.renderOrder = 1;
        this.scene.add(mesh);
        s = { mesh, life: 0 };
        this.splats.push(s);
      }
    }
    s.mesh.material.color.set(color);
    s.mesh.position.set(x, 0.015, z);
    s.mesh.rotation.y = Math.random() * Math.PI * 2;
    s.mesh.scale.set(size, 1, size);
    s.life = 4;
    s.mesh.visible = true;
  }

  // 원거리 무기로 과일이 터질 때: 과육 덩어리 + 과즙 분사 + 퍼지는 과즙 안개 (베기의 두 조각과 구분)
  pop(pos, juice, flesh, r) {
    this.burst(pos, flesh, 14, 5, null, 0.04, 0.09);
    this.burst(pos, juice, 36, 6.5, null, 0.015, 0.04);
    this.burst(pos, 0xffffff, 8, 3, null, 0.01, 0.02);
    if (!this.pops) this.pops = [];
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.shadowTex, color: juice, transparent: true, depthWrite: false }));
    sp.position.copy(pos);
    sp.scale.setScalar(r);
    this.scene.add(sp);
    this.pops.push({ sp, t: 0, r });
    this.shake(0.12);
  }

  explosion(pos) {
    this.burst(pos, 0xffb030, 45, 7);
    this.burst(pos, 0xfff1a0, 25, 9);
    this.burst(pos, 0x2a2a2a, 30, 4);
    this.flash('rgba(255,255,255,0.9)');
    this.shake(1.2);
  }

  // ---------- 화면 효과 ----------
  flash(color) {
    const el = this.flashEl;
    el.style.background = color;
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
  }
  shake(a) { this.shakeAmt = Math.max(this.shakeAmt, a); }

  popup(text, x, y, cls = 'score') {
    const el = document.createElement('div');
    el.className = `popup ${cls}`;
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    this.popupLayer.appendChild(el);
    setTimeout(() => el.remove(), 1000);
  }

  // ---------- 칼 궤적 ----------
  trailPush(x, y, color) { this.trail.push({ x, y, t: this.time }); this.trailColor = color; }
  trailReset() { this.trail.length = 0; }

  drawTrail() {
    const ctx = this.tctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    const now = this.time;
    while (this.trail.length && now - this.trail[0].t > 0.16) this.trail.shift();
    const p = this.trail;
    const n = p.length;
    if (n < 2) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = this.trailColor;
    ctx.shadowBlur = 18;
    for (let i = 1; i < n; i++) {
      const k = i / (n - 1);
      ctx.globalAlpha = 0.25 + 0.75 * k;
      ctx.strokeStyle = this.trailColor;
      ctx.lineWidth = 2 + 16 * k;
      ctx.beginPath(); ctx.moveTo(p[i - 1].x, p[i - 1].y); ctx.lineTo(p[i].x, p[i].y); ctx.stroke();
    }
    ctx.shadowBlur = 0;
    for (let i = 1; i < n; i++) {
      const k = i / (n - 1);
      ctx.globalAlpha = k;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1 + 5 * k;
      ctx.beginPath(); ctx.moveTo(p[i - 1].x, p[i - 1].y); ctx.lineTo(p[i].x, p[i].y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  update(dt) {
    this.time += dt;
    // 파티클
    const d = this.dummy;
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.inst.setMatrixAt(p.idx, this.zeroM);
        this.free.push(p.idx);
        this.parts.splice(i, 1);
        continue;
      }
      p.vel.y -= 9.8 * dt;
      p.pos.addScaledVector(p.vel, dt);
      if (p.pos.y < 0.02) { p.pos.y = 0.02; p.vel.set(0, 0, 0); }
      d.position.copy(p.pos);
      d.scale.setScalar(p.size * Math.min(1, p.life / p.max * 1.5));
      d.updateMatrix();
      this.inst.setMatrixAt(p.idx, d.matrix);
    }
    this.inst.instanceMatrix.needsUpdate = true;
    // 과즙 안개: 0.3초 동안 커지며 사라짐
    if (this.pops) for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i];
      p.t += dt;
      const k = Math.min(1, p.t / 0.3);
      p.sp.scale.setScalar(p.r * (1 + 6 * k));
      p.sp.material.opacity = 0.9 * (1 - k);
      if (k >= 1) { this.scene.remove(p.sp); p.sp.material.dispose(); this.pops.splice(i, 1); }
    }
    // 얼룩
    for (const s of this.splats) {
      if (s.life <= 0) continue;
      s.life -= dt;
      s.mesh.material.opacity = Math.min(0.85, s.life / 1.5);
      if (s.life <= 0) s.mesh.visible = false;
    }
    // 흔들림
    this.shakeAmt *= Math.exp(-6 * dt);
    if (this.shakeAmt < 0.01) this.shakeAmt = 0;
    const a = this.shakeAmt * 0.12;
    this.shakeOffset.set(rnd(-a, a), rnd(-a, a), 0);
    this.drawTrail();
  }
}
