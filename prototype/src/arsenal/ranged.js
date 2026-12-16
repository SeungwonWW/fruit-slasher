// 원거리 behavior: gun(클릭 즉시 판정)
import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { Cooldown, revolverPick, shotgunHits, resolveSplash } from './logic.js';

// 선분 a→b 와 점 c 사이 최단 거리 (빠른 투사체가 과일을 뚫고 지나가는 것 방지)
const _ab = new THREE.Vector3(), _ac = new THREE.Vector3();
export function segPointDist(a, b, c) {
  _ab.subVectors(b, a); _ac.subVectors(c, a);
  const l2 = _ab.lengthSq();
  const t = l2 ? Math.max(0, Math.min(1, _ac.dot(_ab) / l2)) : 0;
  return _ac.addScaledVector(_ab, -t).length();
}

// 연쇄 폭발 (한 단계): centers 주변 radius 안의 과일은 터뜨리고(같은 콤보 그룹), 포탄은 bombs 에 모아 호출한 쪽이 벌칙 1회
export function splashAround(ctx, centers, radius, exclude, group, def, bombs) {
  if (!centers.length) return;
  const items = ctx.flying().map(pr => ({ id: pr, kind: pr.kind, pos: pr.obj.position, r: pr.r }));
  const res = resolveSplash(centers, radius, items, exclude);
  for (const pr of res.fruits) ctx.hitProjectile(pr, 'blast', { group, def });
  bombs.push(...res.bombs);
}

export function createGun(def, ctx) {
  const cd = new Cooldown({ mag: def.mag, reload: def.reload });
  return {
    def, cursor: 'crosshair',
    onDown(x, y) {
      if (!ctx.playing() || !cd.canFire()) return;
      cd.fire();
      ctx.rig.onFire();
      ctx.fx.shake(def.spreadPx ? 0.06 : 0.03);
      const group = ctx.openGroup(x, y);
      const screens = [];
      for (const pr of ctx.flying()) {
        const s = ctx.project(pr.obj.position, pr.r);
        if (s) screens.push({ id: pr, x: s.x, y: s.y, pr: s.pr, depth: ctx.depthOf(pr.obj.position), inRange: ctx.inRange(pr.obj.position.z), s });
      }
      const hits = def.spreadPx
        ? shotgunHits(screens, x, y, def.spreadPx)
        : [revolverPick(screens, x, y, CONFIG.baseHitMargin)].filter(Boolean);
      const bombs = [];
      // 연쇄 중심 = 직접 맞은 과일 위치 (맞히기 전에 기록)
      const centers = hits.filter(pr => pr.kind === 'fruit').map(pr => pr.obj.position.clone());
      for (const pr of hits) {
        const sc = screens.find(e => e.id === pr).s;
        ctx.hitProjectile(pr, 'shot', { screen: sc, group, def, bombSink: bombs });
      }
      if (def.splash) splashAround(ctx, centers, def.splash, new Set(hits), group, def, bombs);
      ctx.closeGroup(group, def);
      if (bombs.length) ctx.bombPenalty(bombs[0].obj.position.clone(), { x, y }, bombs);
    },
    onMove() {}, onUp() {}, cancel() {},
    update(dt) { cd.update(dt); },
    hud() { return cd.unlimited ? {} : { ammo: cd.ammo, mag: cd.mag, reload01: cd.progress }; },
  };
}
