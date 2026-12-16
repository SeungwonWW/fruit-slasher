// 폭발 behavior: launcher(바주카, 범위 폭발), homing(유도 미사일 4발)
import * as THREE from 'three';
import { Cooldown, pickTargets, resolveBlast, homingTurnRate } from './logic.js';
import { segPointDist, splashAround } from './ranged.js';

const UP = new THREE.Vector3(0, 1, 0);
const _d = new THREE.Vector3();

function rocketMesh(scale = 1, color = 0x5b6b3a) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * scale, 0.05 * scale, 0.35 * scale, 10), new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05 * scale, 0.12 * scale, 10), new THREE.MeshStandardMaterial({ color: 0xe8323a, roughness: 0.5 }));
  nose.position.y = 0.235 * scale;
  const fire = new THREE.Mesh(new THREE.SphereGeometry(0.06 * scale, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffb347 }));
  fire.position.y = -0.2 * scale; fire.scale.y = 1.8;
  g.add(body, nose, fire);
  return g;
}

function muzzleStart(ctx, dir) {
  return ctx.camera.position.clone().addScaledVector(dir, 0.8).add(new THREE.Vector3(0.18, -0.2, 0));
}

export function createLauncher(def, ctx) {
  const cd = new Cooldown({ mag: def.mag, reload: def.reload });

  function explode(center) {
    ctx.fx.explosion(center);
    ctx.fx.shake(0.45);
    const items = [];
    for (const pr of ctx.flying()) items.push({ id: pr, kind: pr.kind, pos: pr.obj.position, r: pr.r });
    for (const m of ctx.monsters()) items.push({ id: m, kind: 'monster', pos: m.bodyWorldPos(), r: 0.8 * (m.def.scale ?? 1) });
    const res = resolveBlast(center, def.radius, items);
    const s = ctx.project(center) ?? { x: innerWidth / 2, y: innerHeight / 2, pr: 0 };
    const group = ctx.openGroup(s.x, s.y);
    for (const pr of res.fruits) ctx.hitProjectile(pr, 'blast', { group, def });
    ctx.closeGroup(group, def);
    for (const m of res.monsters) ctx.hitMonster(m, def.bossDmg, m.bodyWorldPos());
    // 포탄이 휘말리면 벌칙은 한 번만 (Classic 은 게임 오버)
    if (res.bombs.length) ctx.bombPenalty(center, s, res.bombs);
  }

  return {
    def, cursor: 'crosshair',
    onDown(x, y) {
      if (!ctx.playing() || !cd.canFire()) return;
      cd.fire();
      ctx.rig.onFire();
      ctx.fx.shake(0.12);
      const dir = ctx.rayDir(x, y);
      const obj = rocketMesh(1.2);
      obj.position.copy(muzzleStart(ctx, dir));
      obj.quaternion.setFromUnitVectors(UP, dir);
      const vel = dir.clone().multiplyScalar(def.speed);
      const prev = new THREE.Vector3();
      ctx.addShot({
        obj, vel, life: def.fuse, // fuse 가 지나면 공중 폭발
        step(dt) {
          prev.copy(obj.position);
          obj.position.addScaledVector(vel, dt);
          // 과일·포탄·로봇·바닥에 닿으면 즉시 폭발
          const hitFruit = ctx.flying().some(pr => segPointDist(prev, obj.position, pr.obj.position) < pr.r + 0.15);
          const hitMon = ctx.monsters().some(m => segPointDist(prev, obj.position, m.bodyWorldPos()) < 0.8 * (m.def.scale ?? 1));
          if (hitFruit || hitMon || obj.position.y < 0.05) this.life = 0;
        },
        onEnd() { explode(obj.position.clone()); },
      });
    },
    onMove() {}, onUp() {}, cancel() {},
    update(dt) { cd.update(dt); },
    hud() { return cd.unlimited ? {} : { ammo: cd.ammo, mag: cd.mag, reload01: cd.progress }; },
  };
}

const TURN = 6; // rad/s 최대 선회 속도

export function createHoming(def, ctx) {
  const cd = new Cooldown({ mag: def.mag, reload: def.reload });
  const taken = new Set(); // 이미 다른 미사일이 쫓는 대상
  let queue = []; // 발사 대기 { t, target, dir }
  const candidates = () => ctx.flying().map(pr => ({ id: pr, pos: pr.obj.position, dead: pr.dead }));
  const alive = (pr) => pr && !pr.dead && pr.state === 'flying';

  function launchMissile(target, aimDir) {
    const obj = rocketMesh(0.7, 0x23233a);
    const dir = aimDir.clone().add(new THREE.Vector3(0, 0.35, 0)).normalize(); // 살짝 위로 쏘아 올림
    obj.position.copy(muzzleStart(ctx, aimDir));
    const vel = dir.multiplyScalar(def.speed);
    if (target) taken.add(target);
    let idle = 0, frame = 0;
    const prev = new THREE.Vector3();
    ctx.addShot({
      obj, vel, life: 6,
      step(dt) {
        if (!alive(target)) {
          taken.delete(target);
          target = pickTargets(candidates(), ctx.camera.position, 1, taken)[0] ?? null;
          if (target) taken.add(target);
        }
        if (target) {
          idle = 0;
          _d.subVectors(target.obj.position, obj.position);
          const dist = _d.length();
          _d.normalize();
          const cur = vel.clone().normalize();
          const ang = cur.angleTo(_d);
          if (ang > 1e-4) cur.lerp(_d, Math.min(1, (homingTurnRate(dist, def.speed, TURN) * dt) / ang)).normalize();
          vel.copy(cur).multiplyScalar(def.speed);
          // 이번 프레임 이동 선분으로 명중 판정 (큰 dt 에서 통과 방지)
          prev.copy(obj.position);
          const next = prev.clone().addScaledVector(vel, dt);
          if (segPointDist(prev, next, target.obj.position) < target.r + 0.25) {
            const s = ctx.project(target.obj.position, target.r);
            ctx.fx.burst(obj.position, 0xffb347, 10, 3);
            if (target.kind === 'bomb') ctx.bombPenalty(target.obj.position.clone(), s, [target]);
            else {
              const group = ctx.openGroup(s?.x ?? 0, s?.y ?? 0);
              const center = target.obj.position.clone();
              ctx.hitProjectile(target, 'blast', { screen: s ?? undefined, group, def });
              // 명중 지점 주변 연쇄 (한 단계). 휘말린 포탄은 벌칙 1회
              const bombs = [];
              if (def.splash) splashAround(ctx, [center], def.splash, new Set([target]), group, def, bombs);
              ctx.closeGroup(group, def);
              if (bombs.length) ctx.bombPenalty(center, s, bombs);
            }
            this.life = 0;
          }
        } else if ((idle += dt) >= def.idleLife) this.life = 0; // 대상 없음: 직진 후 소멸
        obj.position.addScaledVector(vel, dt);
        obj.quaternion.setFromUnitVectors(UP, _d.copy(vel).normalize());
        if (++frame % 3 === 0) ctx.fx.burst(obj.position, 0xdddddd, 1, 0.3);
        if (obj.position.y < 0) this.life = 0;
      },
      onEnd() { taken.delete(target); },
    });
  }

  return {
    def, cursor: 'crosshair',
    onDown(x, y) {
      if (!ctx.playing() || !cd.canFire()) return;
      cd.fire();
      ctx.rig.onFire();
      const aimDir = ctx.rayDir(x, y);
      // 발사 순간 플레이어와 가까운 순서로 대상 배정 (과일·포탄 구분 없음)
      const targets = pickTargets(candidates(), ctx.camera.position, def.count, taken);
      for (const t of targets) taken.add(t); // 발사 대기 중인 미사일 몫도 미리 예약 (중복 추적 방지)
      // 연타해도 앞선 일제 사격을 덮어쓰지 않고 뒤에 이어 붙인다
      for (let i = 0; i < def.count; i++) queue.push({ t: i * 0.08, target: targets[i] ?? null, aimDir });
    },
    onMove() {}, onUp() {},
    cancel() {},
    update(dt) {
      cd.update(dt);
      if (!queue.length || dt <= 0) return;
      for (const q of queue) q.t -= dt;
      const ready = queue.filter(q => q.t <= 0);
      queue = queue.filter(q => q.t > 0);
      for (const q of ready) {
        if (!alive(q.target)) { taken.delete(q.target); q.target = null; }
        if (ctx.playing()) launchMissile(q.target, q.aimDir);
        else taken.delete(q.target);
      }
    },
    hud() { return cd.unlimited ? {} : { ammo: cd.ammo, mag: cd.mag, reload01: cd.progress }; },
  };
}
