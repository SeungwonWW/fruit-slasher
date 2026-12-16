import { DIFFICULTY, loadDifficulty, nextDifficulty } from '../src/difficulty.js';

test('hard is the baseline, medium keeps hard speed with easy reach', () => {
  expect(DIFFICULTY.hard).toMatchObject({ flight: 1, reachBonus: 0 });
  expect(DIFFICULTY.medium.flight).toBe(DIFFICULTY.hard.flight);
  expect(DIFFICULTY.medium.reachBonus).toBe(DIFFICULTY.easy.reachBonus);
  expect(DIFFICULTY.easy.flight).toBeGreaterThan(DIFFICULTY.hard.flight);
  expect(DIFFICULTY.easy.reachBonus).toBeGreaterThan(0);
});

test('defaults to hard and cycles easy -> medium -> hard', () => {
  expect(loadDifficulty(null)).toBe('hard');
  expect(loadDifficulty({ getItem: () => 'bogus' })).toBe('hard');
  expect(loadDifficulty({ getItem: () => 'easy' })).toBe('easy');
  expect(nextDifficulty('easy')).toBe('medium');
  expect(nextDifficulty('hard')).toBe('easy');
});
