import { Inventory, drawSupply, legendaryAllowed, SupplyTimer } from '../src/inventory.js';
import { WEAPONS } from '../src/config.js';

const seq = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };

test('reset leaves only knife', () => {
  const inv = new Inventory();
  inv.add('revolver');
  inv.reset();
  expect(inv.list()).toEqual([{ id: 'knife', key: 1 }]);
});
test('keys follow acquisition order', () => {
  const inv = new Inventory();
  expect(inv.add('bazooka')).toBe(2);
  expect(inv.add('hammer')).toBe(3);
  expect(inv.idForKey(3)).toBe('hammer');
});
test('keyFor unknown returns null', () => {
  const inv = new Inventory();
  expect(inv.keyFor('katana')).toBeNull();
  expect(inv.idForKey(7)).toBeNull();
});
test('draw never returns owned or base', () => {
  const inv = new Inventory();
  inv.add('revolver'); inv.add('katana');
  for (let i = 0; i < 500; i++) {
    const id = drawSupply(inv, true);
    expect(['knife', 'revolver', 'katana']).not.toContain(id);
  }
});
test('legendary gated', () => {
  const inv = new Inventory();
  expect(drawSupply(inv, false, () => 0.9999)).not.toBe('homing');
  for (const w of WEAPONS) if (w.id !== 'homing' && !inv.has(w.id)) inv.add(w.id);
  expect(drawSupply(inv, false)).toBeNull();
  expect(drawSupply(inv, true)).toBe('homing');
});
test('all owned returns null', () => {
  const inv = new Inventory();
  for (const w of WEAPONS) if (!inv.has(w.id)) inv.add(w.id);
  expect(inv.allOwned).toBe(true);
  expect(drawSupply(inv, true)).toBeNull();
});
test('legendaryAllowed', () => {
  expect(legendaryAllowed({ timed: false, wavesCleared: 3 })).toBe(false);
  expect(legendaryAllowed({ timed: false, wavesCleared: 4 })).toBe(true);
  expect(legendaryAllowed({ timed: true, supplyIndex: 1 })).toBe(false);
  expect(legendaryAllowed({ timed: true, supplyIndex: 2 })).toBe(true);
});
test('SupplyTimer counts elapsed intervals', () => {
  const t = new SupplyTimer(15);
  expect(t.update(14.9)).toBe(0);
  expect(t.update(0.2)).toBe(1);
  expect(t.update(30)).toBe(2);
});
test('supply sequence fills inventory then stops', () => {
  const inv = new Inventory();
  const rng = seq([0.1, 0.5, 0.9, 0.3, 0.7]);
  for (let i = 0; i < 8; i++) inv.add(drawSupply(inv, true, rng));
  expect(inv.allOwned).toBe(true);
  expect(drawSupply(inv, true, rng)).toBeNull();
});
