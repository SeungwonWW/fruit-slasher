import { MONSTER_TYPES } from '../src/config.js';
import { EXPRESSIONS, ROBOT_MODELS, expressionFor } from '../src/robots/expression.js';

test('robot models per role (spec §5)', () => {
  expect(MONSTER_TYPES.boss.look.model).toBe('humanoid');
  expect(MONSTER_TYPES.sprayer.look.model).toBe('cloid');
  expect(MONSTER_TYPES.lobber.look.model).toBe('mini');
  expect(MONSTER_TYPES.sniper.look).toMatchObject({ model: 'mini', variant: 'scout' });
  for (const d of Object.values(MONSTER_TYPES)) expect(ROBOT_MODELS).toContain(d.look.model);
});

test('gameplay values unchanged (spec C3)', () => {
  const pick = (d) => [d.scale, d.windup, d.pattern, !!d.boss];
  expect(pick(MONSTER_TYPES.lobber)).toEqual([1.0, 0.55, 'lob', false]);
  expect(pick(MONSTER_TYPES.sniper)).toEqual([0.95, 0.4, 'snipe', false]);
  expect(pick(MONSTER_TYPES.sprayer)).toEqual([1.05, 0.75, 'spray', false]);
  expect(pick(MONSTER_TYPES.boss)).toEqual([1.45, 0.5, 'mix', true]);
});

test('expression priority', () => {
  const e = (state, hasBomb = false, blinkT = 0) => expressionFor({ state, hasBomb, blinkT });
  expect(e('dying')).toBe('dead');
  expect(e('exit')).toBe('surrender');
  expect(e('stagger', true, 1)).toBe('hit');
  expect(e('windup', true)).toBe('panic'); // windup with bomb is panic
  expect(e('windup')).toBe('aim');
  expect(e('swing')).toBe('aim');
  expect(e('idle', false, 0.2)).toBe('blink');
  expect(e('idle')).toBe('normal');
  expect(e('enter')).toBe('normal');
  expect(e('recover')).toBe('normal');
  for (const s of ['enter', 'idle', 'windup', 'swing', 'recover', 'stagger', 'dying', 'exit']) expect(EXPRESSIONS).toContain(e(s));
});
