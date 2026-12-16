// 무기 순수 로직 (three 미사용). 3D 좌표는 {x, y, z} 평범한 객체.

// 탄창 + 재장전. 탄이 0이 되면 자동으로 재장전 시작
// reload 가 없거나 0이면 무제한 (v0.6: 원거리 무기 재사용 시간 제거)
export class Cooldown {
  constructor({ mag = 1, reload = 0 } = {}) { this.mag = mag; this.reload = reload; this.unlimited = !reload; this.reset(); }
  reset() { this.ammo = this.mag; this.t = 0; }
  get reloading() { return !this.unlimited && this.ammo === 0; }
  get progress() { return this.reloading ? Math.min(1, this.t / this.reload) : 1; }
  canFire() { return this.unlimited || this.ammo > 0; }
  fire() {
    if (this.unlimited || !this.canFire()) return;
    this.ammo--;
    if (this.ammo === 0) this.t = 0;
  }
  update(dt) {
    if (!this.reloading) return;
    this.t += dt;
    if (this.t >= this.reload) { this.ammo = this.mag; this.t = 0; }
  }
}

// 연료: 쓰지 않을 때만 충전. 바닥나면 0.5초 분량이 다시 찰 때까지 잠금 (깜빡임 방지)
const FUEL_UNLOCK = 0.5;
export class Fuel {
  constructor({ max, refill }) { this.max = max; this.refill = refill; this.reset(); }
  reset() { this.v = this.max; this.locked = false; }
  get ratio() { return this.v / this.max; }
  use(dt) {
    if (this.locked || this.v <= 0) return false;
    this.v = Math.max(0, this.v - dt);
    if (this.v <= 1e-9) { this.v = 0; this.locked = true; }
    return true;
  }
  update(dt, using) {
    if (using) return;
    this.v = Math.min(this.max, this.v + this.refill * dt);
    if (this.locked && this.v >= FUEL_UNLOCK - 1e-9) this.locked = false;
  }
}

const dist3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// 3D 거리 오름차순으로 n개. dead 와 exclude 는 제외
export function pickTargets(cands, from, n, exclude = new Set()) {
  return cands
    .filter(c => !c.dead && !exclude.has(c.id))
    .map(c => ({ id: c.id, d: dist3(c.pos, from) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, n)
    .map(c => c.id);
}

// 클릭 지점과 겹치는 화면 원 중 가장 앞(depth 최소)
export function revolverPick(screens, cx, cy, margin) {
  let best = null;
  for (const s of screens) {
    if (Math.hypot(s.x - cx, s.y - cy) >= s.pr + margin) continue;
    if (!best || s.depth < best.depth) best = s;
  }
  return best ? best.id : null;
}

export function shotgunHits(screens, cx, cy, spreadPx) {
  return screens.filter(s => s.inRange && Math.hypot(s.x - cx, s.y - cy) < spreadPx + s.pr).map(s => s.id);
}

// 연쇄 폭발 (한 단계): 각 중심에서 radius(+대상 반지름) 안의 과일·포탄. exclude(직접 맞은 것) 제외, 중복 제거
export function resolveSplash(centers, radius, items, exclude = new Set()) {
  const out = { fruits: [], bombs: [] };
  const seen = new Set(exclude);
  for (const it of items) {
    if (seen.has(it.id) || it.kind === 'monster') continue;
    if (!centers.some(c => dist3(it.pos, c) < radius + it.r)) continue;
    seen.add(it.id);
    out[it.kind === 'fruit' ? 'fruits' : 'bombs'].push(it.id);
  }
  return out;
}

export function resolveBlast(center, radius, items) {
  const out = { fruits: [], bombs: [], monsters: [] };
  for (const it of items) {
    if (dist3(it.pos, center) >= radius + it.r) continue;
    out[it.kind === 'fruit' ? 'fruits' : it.kind === 'bomb' ? 'bombs' : 'monsters'].push(it.id);
  }
  return out;
}

// 유도 미사일 선회 속도(rad/s). 가까울수록 높여서 선회 반경(speed/rate)이 거리의 절반보다 작게 → 목표 주위를 맴돌지 않음
export function homingTurnRate(dist, speed, base) {
  return Math.max(base, (speed * 2.5) / Math.max(dist, 0.05));
}
