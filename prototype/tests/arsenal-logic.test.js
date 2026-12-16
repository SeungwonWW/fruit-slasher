import { Cooldown, Fuel, pickTargets, revolverPick, shotgunHits, resolveBlast } from '../src/arsenal/logic.js';

test('cooldown fires mag then reloads', () => {
  const c = new Cooldown({ mag: 6, reload: 1.5 });
  for (let i = 0; i < 6; i++) { expect(c.canFire()).toBe(true); c.fire(); }
  expect(c.ammo).toBe(0);
  expect(c.reloading).toBe(true);
  expect(c.canFire()).toBe(false);
  c.update(1.4);
  expect(c.canFire()).toBe(false);
  expect(c.progress).toBeCloseTo(1.4 / 1.5);
  c.update(0.2);
  expect(c.ammo).toBe(6);
  expect(c.progress).toBe(1);
});
test('cooldown keeps reloading while holstered', () => {
  // main 은 들고 있지 않은 무기의 update 도 매 프레임 부른다 — update 만으로 재장전이 끝나야 함
  const c = new Cooldown({ mag: 1, reload: 3 });
  c.fire();
  for (let i = 0; i < 31; i++) c.update(0.1);
  expect(c.canFire()).toBe(true);
});
test('cooldown reset refills', () => {
  const c = new Cooldown({ mag: 2, reload: 2 });
  c.fire(); c.fire(); c.reset();
  expect(c.ammo).toBe(2); expect(c.reloading).toBe(false);
});
test('fuel drains and locks until half second refilled', () => {
  const f = new Fuel({ max: 3, refill: 1 });
  expect(f.use(3)).toBe(true);
  expect(f.use(0.1)).toBe(false);
  f.update(0.4, false);
  expect(f.use(0.01)).toBe(false);
  f.update(0.2, false);
  expect(f.use(0.01)).toBe(true);
});
test('fuel does not refill while using', () => {
  const f = new Fuel({ max: 3, refill: 1 });
  f.use(1); f.update(1, true);
  expect(f.ratio).toBeCloseTo(2 / 3);
});
test('pickTargets excludes taken and dead', () => {
  const at = (z) => ({ x: 0, y: 0, z });
  const c = [{ id: 4, pos: at(-4) }, { id: 1, pos: at(-1) }, { id: 2, pos: at(-2), dead: true }, { id: 3, pos: at(-3) }];
  expect(pickTargets(c, at(0), 2, new Set([1]))).toEqual([3, 4]);
  expect(pickTargets(c, at(0), 9)).toEqual([1, 3, 4]);
});
test('revolverPick picks front-most overlapping', () => {
  const s = [{ id: 'far', x: 100, y: 100, pr: 20, depth: 5 }, { id: 'near', x: 110, y: 100, pr: 20, depth: 3 }];
  expect(revolverPick(s, 105, 100, 0)).toBe('near');
  expect(revolverPick(s, 400, 400, 20)).toBeNull();
});
test('shotgunHits ignores out-of-range', () => {
  const s = [{ id: 'a', x: 0, y: 0, pr: 10, inRange: true }, { id: 'b', x: 30, y: 0, pr: 10, inRange: false }, { id: 'c', x: 300, y: 0, pr: 10, inRange: true }];
  expect(shotgunHits(s, 0, 0, 90)).toEqual(['a']);
});
test('resolveBlast reports bombs once', () => {
  const p = (x) => ({ x, y: 0, z: 0 });
  const r = resolveBlast(p(0), 2.5, [
    { id: 'b1', kind: 'bomb', pos: p(1), r: 0.3 }, { id: 'b2', kind: 'bomb', pos: p(-1), r: 0.3 },
    { id: 'f', kind: 'fruit', pos: p(2.6), r: 0.2 }, { id: 'm', kind: 'monster', pos: p(10), r: 0.8 },
  ]);
  expect(r).toEqual({ fruits: ['f'], bombs: ['b1', 'b2'], monsters: [] });
});

import { homingTurnRate } from '../src/arsenal/logic.js';
test('homingTurnRate rises when close so missile cannot orbit', () => {
  // 기본 6 rad/s, 14 m/s 기준. 먼 대상은 기본값, 가까울수록 커져서 선회 반경(speed/rate)이 거리보다 작아야 함
  expect(homingTurnRate(10, 14, 6)).toBe(6);
  for (const d of [2, 1, 0.5]) expect(14 / homingTurnRate(d, 14, 6)).toBeLessThan(d / 2);
});

test('cooldown without reload never blocks', () => {
  const c = new Cooldown({});
  for (let i = 0; i < 100; i++) { expect(c.canFire()).toBe(true); c.fire(); }
  expect(c.unlimited).toBe(true);
  expect(c.reloading).toBe(false);
  expect(c.progress).toBe(1);
});

import { resolveSplash } from '../src/arsenal/logic.js';
test('resolveSplash: one level around each center, excludes direct hits, dedupes', () => {
  const p = (x) => ({ x, y: 0, z: 0 });
  const items = [
    { id: 'hit', kind: 'fruit', pos: p(0), r: 0.2 },
    { id: 'near', kind: 'fruit', pos: p(0.7), r: 0.2 },   // 첫 중심에서 0.7 < 0.8+0.2
    { id: 'both', kind: 'fruit', pos: p(5.5), r: 0.2 },   // 두 번째 중심 근처 (중복 제거)
    { id: 'far', kind: 'fruit', pos: p(2.0), r: 0.2 },    // 'near' 근처지만 연쇄는 한 단계만
    { id: 'bomb', kind: 'bomb', pos: p(5.0 - 0.5), r: 0.3 },
  ];
  const r = resolveSplash([p(0), p(5)], 0.8, items, new Set(['hit']));
  expect(r.fruits.sort()).toEqual(['both', 'near']);
  expect(r.bombs).toEqual(['bomb']);
});
