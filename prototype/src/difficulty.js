// =====================================================================
// 난이도 프리셋 (순수 로직). 실제 적용은 src/main.js
//  hard   = 기존 밸런스 (기본값)
//  medium = 던지는 속도는 높음과 같고, 사정거리만 낮음과 같이 늘림
//  easy   = 던지는 속도가 더 느리고(flight 배율↑), 사정거리도 늘림
// flight = 비행시간 배율 (클수록 과일이 느리게 날아옴)
// reachBonus = 모든 무기의 사정거리에 더하는 값(m)
// =====================================================================

export const DIFFICULTY_ORDER = ['easy', 'medium', 'hard'];

export const DIFFICULTY = {
  easy: { label: '낮음', flight: 1.3, reachBonus: 1.5 },
  medium: { label: '중간', flight: 1.0, reachBonus: 1.5 },
  hard: { label: '높음', flight: 1.0, reachBonus: 0 },
};

const KEY = 'fs3d.difficulty';

export function loadDifficulty(storage) {
  try {
    const v = storage?.getItem(KEY);
    return DIFFICULTY[v] ? v : 'hard';
  } catch { return 'hard'; }
}

export function saveDifficulty(storage, id) {
  try { storage?.setItem(KEY, id); } catch { /* 저장 불가 → 이번 실행에만 적용 */ }
}

export function nextDifficulty(id) {
  const i = DIFFICULTY_ORDER.indexOf(id);
  return DIFFICULTY_ORDER[(i + 1) % DIFFICULTY_ORDER.length];
}
