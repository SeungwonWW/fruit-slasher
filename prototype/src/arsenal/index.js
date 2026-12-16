// 무기 behavior 레지스트리. behavior = 조작 방식 (spec §6)
// Behavior = { def, onDown(x,y), onMove(x,y), onUp(x,y), cancel(), update(dt, active), hud(), cursor }
import { createSlash, createSaw } from './melee.js';
import { createGun } from './ranged.js';
import { createLauncher, createHoming } from './explosive.js';

const FACTORIES = {
  slash: createSlash,
  saw: createSaw,
  gun: createGun,
  launcher: createLauncher,
  homing: createHoming,
};

function createStub(def) {
  return {
    def, cursor: 'crosshair',
    onDown() {}, onMove() {}, onUp() {}, cancel() {}, update() {}, hud() { return {}; },
  };
}

export function createBehavior(def, ctx) {
  const f = FACTORIES[def.behavior];
  return f ? f(def, ctx) : createStub(def);
}

export function registerBehavior(name, factory) { FACTORIES[name] = factory; }

// ---- 플레이어 투사체 (화살·바주카 포탄·미사일)
// Shot = { obj, vel, life, step(dt), onEnd?() } — step 에서 life 를 0 으로 만들면 소멸
export function createShots(scene) {
  const list = [];
  const end = (sh, silent = false) => {
    sh.dead = true;
    if (!silent) sh.onEnd?.();
    scene.remove(sh.obj);
    sh.obj.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  };
  return {
    list,
    add(sh) { sh.dead = false; scene.add(sh.obj); list.push(sh); return sh; },
    step(dt) {
      if (dt <= 0) return;
      for (const sh of list) {
        if (sh.dead) continue;
        sh.life -= dt;
        sh.step(dt);
        if (sh.life <= 0) end(sh);
      }
      for (let i = list.length - 1; i >= 0; i--) if (list[i].dead) list.splice(i, 1);
    },
    // 게임 재시작·메뉴: 폭발 등 onEnd 효과 없이 조용히 제거
    clear() { for (const sh of list) if (!sh.dead) end(sh, true); list.length = 0; },
  };
}
