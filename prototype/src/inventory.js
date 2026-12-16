// 보유 무기 목록과 보급 추첨 (순수 로직, three 미사용). spec §8
import { WEAPONS, RARITY, SUPPLY } from './config.js';

const START = 'knife';

export class Inventory {
  constructor() { this.reset(); }
  reset() { this.ids = [START]; }
  has(id) { return this.ids.includes(id); }
  // 얻은 순서대로 단축키 1~8. 이미 있으면 기존 키
  add(id) {
    if (!this.has(id)) this.ids.push(id);
    return this.keyFor(id);
  }
  list() { return this.ids.map((id, i) => ({ id, key: i + 1 })); }
  keyFor(id) { const i = this.ids.indexOf(id); return i < 0 ? null : i + 1; }
  idForKey(key) { return this.ids[key - 1] ?? null; }
  get allOwned() { return WEAPONS.every(w => this.has(w.id)); }
}

// 갖지 않은 무기 중 희귀도 가중치(무기 1개당)로 1개. 후보 없으면 null
export function drawSupply(inv, legendaryOk, rng = Math.random) {
  const pool = WEAPONS.filter(w => !inv.has(w.id) && RARITY[w.rarity].weight > 0
    && (legendaryOk || w.rarity !== 'legendary'));
  if (!pool.length) return null;
  const total = pool.reduce((s, w) => s + RARITY[w.rarity].weight, 0);
  let r = rng() * total;
  for (const w of pool) {
    r -= RARITY[w.rarity].weight;
    if (r < 0) return w.id;
  }
  return pool[pool.length - 1].id;
}

// Classic: 웨이브 legendaryWave 클리어 보급부터. 시간제: legendaryTimedIndex 번째(0부터) 보급부터
export function legendaryAllowed({ timed, wavesCleared = 0, supplyIndex = 0 }) {
  return timed ? supplyIndex >= SUPPLY.legendaryTimedIndex : wavesCleared >= SUPPLY.legendaryWave;
}

export class SupplyTimer {
  constructor(interval = SUPPLY.timedInterval) { this.interval = interval; this.reset(); }
  reset() { this.t = 0; }
  update(dt) {
    this.t += dt;
    let n = 0;
    while (this.t >= this.interval) { this.t -= this.interval; n++; }
    return n;
  }
}
