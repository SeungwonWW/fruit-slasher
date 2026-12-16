import { QUALITY, QUALITY_ORDER, loadQuality, saveQuality, nextQuality } from '../src/quality.js';

const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

test('화질은 낮음·중간·높음 3단계', () => {
  expect(QUALITY_ORDER).toEqual(['low', 'medium', 'high']);
  for (const id of QUALITY_ORDER) expect(QUALITY[id].label).toBeTruthy();
});

test('낮음 = 지금과 같음 (그림자·후처리 없음)', () => {
  expect(QUALITY.low.shadows).toBe(false);
  expect(QUALITY.low.post).toBe(false);
});

test('높음만 AO, 그림자 해상도는 중간 < 높음', () => {
  expect(QUALITY.low.ao || QUALITY.medium.ao).toBeFalsy();
  expect(QUALITY.high.ao).toBe(true);
  expect(QUALITY.medium.shadowSize).toBeLessThan(QUALITY.high.shadowSize);
  expect(QUALITY.medium.bloom && QUALITY.high.bloom).toBe(true);
});

test('저장값이 없거나 이상하면 중간', () => {
  expect(loadQuality(mem())).toBe('medium');
  const s = mem(); s.setItem('fs3d.quality', 'ultra');
  expect(loadQuality(s)).toBe('medium');
  expect(loadQuality(null)).toBe('medium');
});

test('저장한 화질을 다시 읽는다', () => {
  const s = mem(); saveQuality(s, 'high');
  expect(loadQuality(s)).toBe('high');
});

test('다음 화질로 순환', () => {
  expect(nextQuality('low')).toBe('medium');
  expect(nextQuality('medium')).toBe('high');
  expect(nextQuality('high')).toBe('low');
});
