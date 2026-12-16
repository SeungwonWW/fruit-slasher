import * as THREE from 'three';
import { CONFIG } from './config.js';
import { buildRobot } from './robots/index.js';
import { expressionFor } from './robots/expression.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];

// ---------------------------------------------------------------------
// 스프라이트 텍스처 (캐시)
const texCache = new Map();
function cachedTex(key, w, h, paint) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}
const alertTex = () => cachedTex('!', 128, 128, (ctx) => {
  ctx.fillStyle = '#ff2a2a'; ctx.beginPath(); ctx.arc(64, 64, 58, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 8; ctx.strokeStyle = '#fff'; ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 96px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('!', 64, 70);
});
const starTex = () => cachedTex('star', 64, 64, (ctx) => {
  ctx.fillStyle = '#ffe14a'; ctx.strokeStyle = '#a8700a'; ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 12 : 28, a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
});
// 말풍선
function bubbleTex(text) {
  return cachedTex('b:' + text, 256, 128, (ctx, w) => {
    ctx.font = 'bold 40px "Segoe UI", sans-serif';
    const tw = Math.min(w - 20, ctx.measureText(text).width + 36);
    const x0 = (w - tw) / 2;
    ctx.fillStyle = '#fffdf3'; ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.roundRect(x0, 8, tw, 76, 30); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w / 2 - 14, 82); ctx.lineTo(w / 2, 112); ctx.lineTo(w / 2 + 12, 82); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fffdf3'; ctx.fillRect(w / 2 - 12, 76, 22, 9);
    ctx.fillStyle = '#3a2a1a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, 47, tw - 20);
  });
}

// 로봇 대사 (spec §6-7)
const LINES = {
  throw: ['과일 배송 시작!', '받아요~', "Life's Good!", '신선도 100%!', '삐빅, 투척!'],
  bomb: ['이거 과열됐는데?!', '경고! 경고!', '난 몰라요!'],
  hit: ['삐빅! 오류!', '아야!', '재부팅 중...', '반칙이에요!'],
  exit: ['충전하러 갑니다~', '퇴근!', '로그아웃!'],
  boss: ['전원 출동!', '대장 등장!'],
};

const WOOD = new THREE.MeshStandardMaterial({ color: 0x9a7b55, roughness: 0.8 });
WOOD.userData.shared = true;

// 로봇: 외형은 src/robots/ 빌더가 만들고(Parts 계약), 여기서는 상태 머신과 공통 리액션만 다룬다
// 상태: enter → idle ⇄ windup → swing → recover / stagger / dying / exit
export class Monster {
  constructor(scene, typeId, def, x, opts = {}) {
    this.scene = scene;
    this.typeId = typeId;
    this.def = def;
    this.s = def.scale;
    this.alive = true;
    this.removed = false;
    this.state = 'enter';
    this.delay = opts.delay ?? 0;
    this.phase = Math.random() * 10;
    this.hp = opts.hp ?? 1;
    this.maxHp = this.hp;
    this.items = null;
    this.hasBomb = false;
    this.flash = 0;
    this.blinkT = 0;
    this.baseX = x;
    this.baseY = CONFIG.platformY;
    this.bubbleT = 0;
    this.build(x);
    if (def.boss) this.say(pick(LINES.boss), 1.6);
  }

  build(x) {
    const s = this.s;
    const parts = buildRobot(this.def.look.model, s, this.def.look, this.typeId);
    this.parts = parts;
    ({ root: this.root, body: this.body, head: this.head, helmet: this.helmet,
      armR: this.armR, armL: this.armL, face: this.face, flashMats: this.flashMats } = parts);
    this.panOffset = parts.panOffset;
    const root = this.root;
    root.traverse(o => { if (o.isMesh) o.castShadow = true; }); // 실시간 그림자 (화질 '중간' 이상)
    root.position.set(x, this.baseY - 6 * s, CONFIG.monsterZ);

    // 항복용 백기 (퇴장 때만 보임). anchor 는 월드 크기 단위
    const flag = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.02 * s, 0.02 * s, 1.0 * s, 6), WOOD); stick.position.y = -0.45 * s;
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.5 * s, 0.35 * s), new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.9 }));
    cloth.position.set(0.25 * s, -0.8 * s, 0);
    flag.add(stick, cloth);
    flag.visible = false;
    this.armL.anchor.add(flag);
    this.whiteFlag = flag;

    const topY = parts.topY;
    // 폭탄 예고 "!" 표시 (SPEC 6-2)
    this.alert = new THREE.Sprite(new THREE.SpriteMaterial({ map: alertTex(), depthTest: false }));
    this.alert.position.y = topY + 0.4 * s;
    this.alert.scale.setScalar(0.9 * Math.sqrt(s));
    this.alert.visible = false;
    root.add(this.alert);

    // 말풍선
    this.bubble = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, transparent: true }));
    this.bubble.position.set(0.9 * s, topY, 0);
    this.bubble.scale.set(2.2, 1.1, 1);
    this.bubble.visible = false;
    this.bubble.renderOrder = 10;
    root.add(this.bubble);

    // 기절 별
    this.stars = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const st = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex(), depthTest: false }));
      st.scale.setScalar(0.32 * Math.sqrt(s));
      this.stars.add(st);
    }
    this.stars.position.y = topY - 0.1 * s;
    this.stars.visible = false;
    root.add(this.stars);

    this.scene.add(root);
  }

  get canThrow() { return this.alive && this.state === 'idle'; }
  get busy() { return this.state === 'windup' || this.state === 'swing'; }

  bodyWorldPos(target = new THREE.Vector3()) { return this.body.getWorldPosition(target); }

  say(text, dur = 1.2) {
    this.bubble.material.map = bubbleTex(text);
    this.bubble.material.needsUpdate = true;
    this.bubble.visible = true;
    this.bubbleT = dur;
  }

  setEmissive(r, g, b) {
    for (const m of this.flashMats) {
      m.emissive.setRGB(r, g, b);
      if (m.userData.baseEmissive) m.emissive.add(m.userData.baseEmissive); // GLB 로봇의 원래 발광(LED)
    }
  }

  // items: 발사체 배열. onRelease(items) 호출 시 이미 scene 에 붙어 있음
  startThrow(items, onRelease, onCancel) {
    this.items = items;
    this.onRelease = onRelease;
    this.onCancel = onCancel;
    this.hasBomb = items.some(it => it.kind === 'bomb');
    const n = items.length;
    items.forEach((it, i) => {
      it.obj.position.set(n > 1 ? (i - (n - 1) / 2) * 0.22 * this.s : 0, 0, this.panOffset ?? 0);
      this.armR.anchor.add(it.obj);
    });
    this.windup = this.def.windup + (this.hasBomb ? 0.5 : 0);
    this.t = 0;
    this.released = false;
    this.state = 'windup';
    this.alert.visible = this.hasBomb;
    if (this.hasBomb) this.say(pick(LINES.bomb), this.windup + 0.3);
    else if (Math.random() < 0.3) this.say(pick(LINES.throw), 1.0);
  }

  release() {
    this.released = true;
    for (const it of this.items) this.scene.attach(it.obj);
    this.onRelease?.(this.items);
    this.items = null;
  }

  cancelThrow() {
    if (this.items) { this.onCancel?.(this.items); this.items = null; }
    if (this.hasBomb) this.setEmissive(0, 0, 0); // 폭탄 windup 의 빨간 점멸이 퇴장 중에 남지 않게
    this.hasBomb = false;
    this.alert.visible = false;
  }

  // 반격 명중
  hit(dmg) {
    if (!this.alive) return;
    this.cancelThrow();
    this.flash = 1;
    this.say(pick(LINES.hit), 1.1);
    if (this.def.boss) {
      this.hp -= dmg;
      if (this.hp <= 0) { this.die(); return; }
    }
    this.state = 'stagger';
    this.t = 0;
  }

  die() {
    this.alive = false;
    this.cancelThrow();
    this.state = 'dying';
    this.t = 0;
  }

  exit() {
    if (this.state === 'dying') return;
    this.alive = false;
    this.cancelThrow();
    this.state = 'exit';
    this.t = 0;
    this.whiteFlag.visible = true;
    this.say(pick(LINES.exit), 1.2);
  }

  update(dt, time) {
    const s = this.s, R = this.armR.pivot, L = this.armL.pivot, root = this.root;
    this.t = (this.t ?? 0) + dt;
    const bob = Math.sin(time * 2.2 + this.phase);
    const k = 1 - Math.exp(-10 * dt);
    root.position.x = this.baseX;
    if (this.blinkT > 0) this.blinkT -= dt;

    switch (this.state) {
      case 'enter':
        if (this.delay > 0) { this.delay -= dt; break; }
        root.position.y += (this.baseY - root.position.y) * (1 - Math.exp(-6 * dt));
        if (Math.abs(root.position.y - this.baseY) < 0.02) { root.position.y = this.baseY; this.state = 'idle'; }
        break;
      case 'idle':
        root.position.y = this.baseY + Math.abs(bob) * 0.06 * s;
        R.rotation.x += (bob * 0.15 - R.rotation.x) * k;
        L.rotation.x += (-bob * 0.15 - L.rotation.x) * k;
        root.rotation.x += (0 - root.rotation.x) * k;
        break;
      case 'windup': {
        R.rotation.x += (2.4 - R.rotation.x) * (1 - Math.exp(-8 * dt));
        L.rotation.x += (-0.6 - L.rotation.x) * k;
        root.rotation.x += (-0.12 - root.rotation.x) * k;
        if (this.hasBomb) {
          this.setEmissive(Math.sin(this.t * 25) > 0 ? 0.7 : 0.1, 0, 0);
          root.position.x = this.baseX + Math.sin(this.t * 70) * 0.04 * s; // 덜덜 떨기
        }
        if (this.t >= this.windup) { this.state = 'swing'; this.t = 0; this.setEmissive(0, 0, 0); }
        break;
      }
      case 'swing': {
        const u = Math.min(1, this.t / 0.16);
        R.rotation.x = 2.4 + (4.4 - 2.4) * u;
        root.rotation.x = -0.12 + 0.3 * u;
        if (!this.released && R.rotation.x >= 3.6) { this.release(); this.alert.visible = false; }
        if (u >= 1) { this.state = 'recover'; this.t = 0; this.hasBomb = false; }
        break;
      }
      case 'recover':
        R.rotation.x += (Math.PI * 2 - R.rotation.x) * (1 - Math.exp(-7 * dt));
        root.rotation.x += (0 - root.rotation.x) * k;
        if (R.rotation.x > Math.PI * 2 - 0.08) {
          R.rotation.x = 0; this.state = 'idle';
          if (this.def.look.blinkOnThrow) this.blinkT = 0.35; // 막내: 던지고 나면 화면이 꺼졌다 켜짐
        }
        break;
      case 'stagger': {
        const d = Math.max(0, 1 - this.t / 1.2);
        root.rotation.x = -0.35 * d;
        R.rotation.x = Math.sin(this.t * 20) * 0.8 * d;
        L.rotation.x = -Math.sin(this.t * 20) * 0.8 * d;
        if (this.t >= 1.2) { this.state = 'idle'; R.rotation.x = 0; L.rotation.x = 0; }
        break;
      }
      case 'dying':
        root.rotation.z += dt * 3;
        root.position.y -= dt * 2.5 * s;
        root.scale.multiplyScalar(Math.exp(-1.5 * dt));
        this.setEmissive(1, 1, 1);
        this.parts.dying(dt, this.t);
        if (this.t > 1.6) this.remove();
        break;
      case 'exit':
        // 백기 흔들며 잠시 버티다가 퇴장
        L.rotation.x += (Math.PI - L.rotation.x) * k;
        L.rotation.z = -0.15 + Math.sin(this.t * 12) * 0.3;
        this.parts.exiting?.(dt, this.t);
        if (this.t > 0.8) root.position.y -= dt * 8;
        if (this.t > 1.8) this.remove();
        break;
    }
    if (this.removed) return;

    // 얼굴 화면 표정
    this.face.set(expressionFor({ state: this.state, hasBomb: this.hasBomb, blinkT: this.blinkT }));
    this.face.update(dt, time);
    // helmet(머리·손잡이·안테나): 반격 맞으면 튀어 올랐다 떨어짐. rig 안이라 scale 1 단위
    if (this.state === 'stagger' && this.t < 0.9) {
      const tt = this.t;
      this.helmet.position.y = Math.max(0, 2.6 * tt - 3 * tt * tt) * 0.6;
      this.helmet.rotation.z = tt * 9;
    } else {
      this.helmet.position.y *= 0.8;
      this.helmet.rotation.z = 0;
    }
    // 기절 별
    this.stars.visible = this.state === 'stagger';
    if (this.stars.visible) {
      this.stars.children.forEach((st, i) => {
        const a = time * 6 + (i / 3) * Math.PI * 2;
        st.position.set(Math.cos(a) * 0.4 * s, Math.sin(a * 2) * 0.05 * s, Math.sin(a) * 0.4 * s);
      });
    }
    // 모델별 상시 동작
    if (this.state !== 'dying') this.parts.idle(time, this.phase, this.state);
    // 말풍선
    if (this.bubbleT > 0) { this.bubbleT -= dt; if (this.bubbleT <= 0) this.bubble.visible = false; }
    // 피격 플래시
    if (this.flash > 0 && this.state !== 'dying') {
      this.flash = Math.max(0, this.flash - dt * 4);
      this.setEmissive(this.flash * 0.9, this.flash * 0.9, this.flash * 0.9);
    }
  }

  // 장면에서 빼고 이 로봇만 쓰는 지오메트리·재질을 해제한다 (공유 재질·캐시 텍스처는 유지)
  remove() {
    if (this.removed) return;
    this.cancelThrow();
    this.removed = true;
    this.scene.remove(this.root);
    this.root.traverse((o) => {
      if (o.isMesh && !o.geometry.userData.shared) o.geometry.dispose(); // Sprite·GLB 템플릿 지오메트리는 공용이라 건드리지 않음
      if ((o.isMesh || o.isSprite) && !o.material.userData.shared) o.material.dispose();
    });
  }
}
