// 근접 behavior: slash(그어서 베기), saw(누르고 끌기)
import { CONFIG } from '../config.js';
import { Fuel } from './logic.js';

function distPointSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

// 사정거리 밖을 그었을 때: 헛스윙 피드백으로 사정거리를 학습시킨다
export function warnTooFar(ctx, pr, s) {
  if (pr.warned || pr.obj.position.z >= ctx.sliceFarZ()) return;
  pr.warned = true;
  ctx.fx.popup('아직 멀어요', s.x, s.y - 30, 'miss');
}

// slash: 기존 v0.4 베기. 빠르게 그은 선분과 과일의 화면 원이 겹치면 벤다
export function createSlash(def, ctx) {
  let down = false, px = 0, py = 0, x = 0, y = 0;
  let group = null, lastHit = 0;
  const close = () => { if (group) ctx.closeGroup(group, def); group = null; };
  return {
    def, cursor: 'default',
    onDown(nx, ny) {
      down = true; x = px = nx; y = py = ny;
      ctx.fx.trailReset();
      close();
      group = ctx.openGroup(nx, ny);
    },
    onMove(nx, ny) { x = nx; y = ny; },
    onUp() { down = false; close(); },
    cancel() { down = false; close(); ctx.fx.trailReset(); },
    update(dt, active) {
      if (!active) return;
      if (down) ctx.fx.trailPush(x, y, ctx.rig.trailHand === 1 ? '#ffb3ec' : def.trail);
      const dx = x - px, dy = y - py;
      const len = Math.hypot(dx, dy);
      const speed = len / Math.max(dt, 1e-4);
      if (ctx.playing() && down && speed > CONFIG.minSwipeSpeed && len > 2) {
        for (const pr of ctx.flying()) {
          const s = ctx.project(pr.obj.position, pr.r);
          if (!s) continue;
          const rad = s.pr + CONFIG.baseHitMargin * def.hitScale;
          if (distPointSeg(s.x, s.y, px, py, x, y) >= rad) continue;
          if (ctx.inRange(pr.obj.position.z)) {
            ctx.hitProjectile(pr, def.squash ? 'squash' : 'slice', { dx, dy, screen: s, group, def });
            lastHit = ctx.time();
          } else warnTooFar(ctx, pr, s);
        }
      }
      px = x; py = y;
      // 콤보 마감: 마지막으로 벤 뒤 comboWindow 가 지나면 그룹을 닫고 새로 연다
      if (group && group.count > 0 && ctx.time() - lastHit > CONFIG.comboWindow) {
        close();
        if (down) group = ctx.openGroup(x, y);
      }
    },
    hud() { return {}; },
  };
}

// saw: 누르고 있는 동안 커서 원에 닿은 과일을 속도 상관없이 계속 벤다. 연료 소모
export function createSaw(def, ctx) {
  const fuel = new Fuel({ max: def.fuel, refill: def.refill });
  let down = false, x = 0, y = 0, px = 0, py = 0, using = false;
  let group = null, lastHit = 0;
  const close = () => { if (group) ctx.closeGroup(group, def); group = null; };
  return {
    def, cursor: 'default',
    onDown(nx, ny) { down = true; x = px = nx; y = py = ny; ctx.fx.trailReset(); close(); group = ctx.openGroup(nx, ny); },
    onMove(nx, ny) { x = nx; y = ny; },
    onUp() { down = false; close(); },
    cancel() { down = false; using = false; close(); ctx.fx.trailReset(); },
    update(dt, active) {
      using = active && down && ctx.playing() && fuel.use(dt);
      fuel.update(dt, using);
      if (!using) { px = x; py = y; return; }
      ctx.fx.trailPush(x, y, def.trail);
      const dx = x - px, dy = y - py;
      for (const pr of ctx.flying()) {
        const s = ctx.project(pr.obj.position, pr.r);
        if (!s) continue;
        if (Math.hypot(s.x - x, s.y - y) >= s.pr + CONFIG.baseHitMargin * def.hitScale) continue;
        if (ctx.inRange(pr.obj.position.z)) {
          ctx.hitProjectile(pr, 'slice', { dx: dx || 1, dy, screen: s, group, def });
          lastHit = ctx.time();
        } else warnTooFar(ctx, pr, s);
      }
      px = x; py = y;
      if (group && group.count > 0 && ctx.time() - lastHit > CONFIG.comboWindow) { close(); group = ctx.openGroup(x, y); }
    },
    hud() { return { fuel01: fuel.ratio }; },
  };
}
