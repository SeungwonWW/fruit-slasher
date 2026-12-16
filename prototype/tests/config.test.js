import { WEAPONS, RARITY, SUPPLY, weaponById } from '../src/config.js';
test('eight weapons with unique ids', () => {
  expect(WEAPONS.map(w => w.id)).toEqual(['knife','katana','hammer','chainsaw','revolver','shotgun','bazooka','homing']);
});
test('every weapon has a known behavior and rarity', () => {
  for (const w of WEAPONS) {
    expect(['slash','saw','gun','launcher','homing']).toContain(w.behavior);
    expect(RARITY[w.rarity]).toBeDefined();
    expect(w.pros && w.cons).toBeTruthy();
  }
});
test('spec values', () => {
  expect(weaponById('revolver')).toMatchObject({ crit: 0.3 });
  expect(weaponById('bazooka')).toMatchObject({ radius: 2.5, bossDmg: 2 });
  expect(SUPPLY.timedInterval).toBe(15);
});

test('ranged weapons have no reload or cooldown (v0.6)', () => {
  for (const id of ['revolver', 'shotgun', 'bazooka']) {
    expect(weaponById(id).reload ?? 0).toBe(0);
    expect(weaponById(id).mag).toBeUndefined();
  }
});

test('homing keeps a short 0.5s fire interval and splash radii', () => {
  expect(weaponById('homing')).toMatchObject({ mag: 1, reload: 0.5, splash: 1.2 });
  expect(weaponById('shotgun').splash).toBe(0.8);
  expect(weaponById('bazooka').splash).toBeUndefined();
});

test('ranged weapons reach farther than every melee weapon', () => {
  const melee = WEAPONS.filter(w => ['slash', 'saw'].includes(w.behavior));
  const ranged = WEAPONS.filter(w => !['slash', 'saw'].includes(w.behavior));
  const maxMelee = Math.max(...melee.map(w => w.reach ?? 0));
  for (const w of ranged) expect(w.reach ?? 0).toBeGreaterThan(maxMelee);
  expect(weaponById('shotgun').reach).toBe(4);
  for (const id of ['revolver', 'bazooka', 'homing']) expect(weaponById(id).reach).toBe(13);
});
