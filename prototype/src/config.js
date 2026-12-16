// 게임 전역 설정값. 튜닝은 대부분 여기서 한다.
export const CONFIG = {
  cameraHeight: 1.6,
  gravity: 9.8,          // 잘린 조각·파티클 중력
  throwGravity: 3.6,     // 날아오는 과일 중력. 비행 전체에 일정하게 적용 (순수 탄도, 중간 감속 없음)
  aimZ: -2.5,            // 과일이 눈높이 조준점을 통과하는 z. 이후에도 같은 궤적으로 계속 날아와 플레이어를 지나침
  sliceNear: -0.35,      // 베기 가능 구간: 가까운 쪽 끝 z (카메라 z=0, -z 방향을 바라봄)
  sliceFar: -5.0,       // 베기 가능 구간: 먼 쪽 끝 z (무기 reach 만큼 더 멀어짐)
  ringLead: 6.0,         // 사정거리 진입 몇 m 전부터 조준 링을 보여줄지
  zoneHalfWidth: 1.7,
  minSwipeSpeed: 450,    // px/s 이상일 때만 베기 판정
  baseHitMargin: 20,     // px, 무기 hitScale 곱해짐 (과일 실제 크기보다 넉넉하게)
  fruitScale: 1.4,       // 과일 크기 배율 (작은 과일도 잘 보이고 베기 쉽게)
  fruitMinR: 0.15,       // 과일 최소 반지름(m)
  fruitMaxR: 0.35,       // 과일 최대 반지름(m) — 수박이 너무 커지지 않게
  bombScale: 1.3,
  monsterZ: -22,
  platformY: 0.6,
  comboWindow: 0.38,     // 초, 연속 베기 콤보 인정 간격
};

export const MODES = {
  classic: { id: 'classic', name: 'Classic', lives: 3, time: null, bombs: 'gameover' },
};

// 무기 스펙 (docs/superpowers/specs/2026-12-16-weapon-overhaul-design.md §5)
// behavior = 조작 방식(src/arsenal), pose = 뷰모델 자세('stroke' 커서 추종 / 'aim' 조준), rarity = 보급 희귀도
// 근접: hitScale(판정 폭 배율), reach(베기 구간 확장 m), swingDur(무게감)
// 원거리: reach = 사거리(공격 가능 구간 확장 m). 근접보다 길게 — 샷건 4(중거리), 나머지 13(로봇 손을 떠난 직후부터)
export const WEAPONS = [
  { id: 'knife', name: '식칼', rarity: 'base', behavior: 'slash', pose: 'stroke', pros: '제한 없음 · 가벼움', cons: '판정 폭이 좁고 사거리가 짧음',
    hitScale: 0.8, reach: -0.5, crit: 0.10, critBonus: 10, comboMult: 1, swingDur: 0.16, trail: '#e8f4ff', viewScale: 0.9, rest: [0.31, -0.27] },
  { id: 'katana', name: '장검', rarity: 'normal', behavior: 'slash', pose: 'stroke', pros: '판정 폭 넓음 · 콤보 ×1.5 · 사거리 김', cons: '원거리 공격 불가',
    hitScale: 1.4, reach: 1.0, crit: 0.10, critBonus: 10, comboMult: 1.5, swingDur: 0.22, trail: '#ff7ad9', viewScale: 0.62, rest: [0.36, -0.34] },
  { id: 'hammer', name: '뿅망치', rarity: 'common', behavior: 'slash', pose: 'stroke', pros: '15% 확률로 과일이 로봇에게 튕겨 감', cons: '과일을 못 벰 · 과일 점수 0',
    hitScale: 1.6, reach: 0, squash: true, bounceChance: 0.15, comboMult: 1, swingDur: 0.24, trail: '#ff5a5a', viewScale: 0.7, rest: [0.36, -0.34] },
  { id: 'chainsaw', name: '전기톱', rarity: 'rare', behavior: 'saw', pose: 'stroke', pros: '누르고 있으면 닿는 과일을 계속 갈아버림', cons: '연료 3초 · 사거리 짧음',
    hitScale: 2.0, reach: -1.0, fuel: 3, refill: 1, crit: 0.05, critBonus: 10, comboMult: 1, swingDur: 0.3, trail: '#ffb347', viewScale: 0.6, rest: [0.36, -0.34] },
  { id: 'revolver', name: '권총', rarity: 'normal', behavior: 'gun', pose: 'aim', pros: '클릭한 곳에 즉시 명중 · 크리티컬 30%', cons: '한 발에 과일 1개',
    reach: 13, crit: 0.3, critBonus: 10, comboMult: 1, trail: '#ffe46b', viewScale: 0.9, rest: [0.3, -0.28] },
  { id: 'shotgun', name: '샷건', rarity: 'rare', behavior: 'gun', pose: 'aim', pros: '조준점 주변 과일 + 맞은 과일 옆 0.8m까지 연쇄', cons: '중거리까지만 · 주변 포탄도 터짐',
    reach: 4, spreadPx: 90, splash: 0.8, crit: 0.10, critBonus: 10, comboMult: 1, trail: '#ff9447', viewScale: 0.8, rest: [0.32, -0.3] },
  { id: 'bazooka', name: '바주카', rarity: 'rare', behavior: 'launcher', pose: 'aim', pros: '범위 폭발 · 보스 피해 2', cons: '포탄까지 휘말리면 벌칙',
    reach: 13, radius: 2.5, fuse: 0.35, speed: 70, bossDmg: 2, comboMult: 1, trail: '#9fdcff', viewScale: 0.75, rest: [0.33, -0.3] },
  { id: 'homing', name: '유도 미사일', rarity: 'legendary', behavior: 'homing', pose: 'aim', pros: '미사일 4발 자동 추적 · 명중 지점 1.2m 연쇄', cons: '0.5초 간격 · 가까운 포탄도 노림',
    reach: 13, count: 4, mag: 1, reload: 0.5, splash: 1.2, speed: 14, idleLife: 1.5, comboMult: 1, trail: '#b98cff', viewScale: 0.75, rest: [0.33, -0.3] },
];

export function weaponById(id) { return WEAPONS.find(w => w.id === id); }

// 희귀도: weight = 무기 1개당 보급 가중치 (base 는 보급 안 됨)
export const RARITY = {
  base: { name: '기본', weight: 0, color: '#ffffff' },
  common: { name: '흔함', weight: 40, color: '#9aa0a6' },
  normal: { name: '보통', weight: 35, color: '#4fc3f7' },
  rare: { name: '희귀', weight: 20, color: '#ba68c8' },
  legendary: { name: '전설', weight: 5, color: '#ffb300' },
};

// 보급 (spec §8): Classic = 웨이브 클리어마다, 시간제 모드 = timedInterval 초마다
export const SUPPLY = { timedInterval: 15, legendaryWave: 4, legendaryTimedIndex: 2, allOwnedBonus: 50, cardSec: 1.5 };

// 로봇 타입 (SPEC.md 6-1, docs/superpowers/specs/2026-12-16-lg-robot-theme-design.md)
// scale·windup·pattern 은 게임 밸런스 값이라 테마와 무관하게 유지 (spec C3)
export const MONSTER_TYPES = {
  // look = 외형 옵션 (src/robots/). model: 'mini' | 'cloid' | 'humanoid'
  lobber: { name: '막내 홈봇', color: 0x3f8a3a, scale: 1.0, windup: 0.55, pattern: 'lob',
    look: { model: 'mini', eyeColor: '#ffffff', accent: 0x3f8a3a, blinkOnThrow: true } },
  sniper: { name: '정찰 막내', color: 0x8a4fd0, scale: 0.95, windup: 0.4, pattern: 'snipe',
    look: { model: 'mini', variant: 'scout', eyeColor: '#ff7ac8', accent: 0x8a4fd0 } },
  sprayer: { name: '클로이 선배', color: 0x46c3f0, scale: 1.05, windup: 0.75, pattern: 'spray',
    look: { model: 'cloid', eyeColor: '#7fe3ff', accent: 0x46c3f0 } },
  boss: { name: '대장 휴머노이드', color: 0xd0202e, scale: 1.45, windup: 0.5, pattern: 'mix', boss: true,
    look: { model: 'humanoid', eyeColor: '#ff4a4a', accent: 0xd0202e } },
};

// 투척 패턴: count = 동시 투척 수
export const PATTERNS = {
// flight = 괴물 → 조준점(aimZ) 도달 시간(초). 길수록 느리고 높은 포물선 (중력이 일정하므로)
  lob: { flight: 2.5, count: 1 },
  snipe: { flight: 1.85, count: 1 },
  spray: { flight: 2.1, count: 3 },
};

export function waveParams(n) {
  return {
    throws: 5 + n * 2,
    interval: Math.max(0.45, 1.6 - n * 0.09),
    bombChance: Math.min(0.32, 0.06 + n * 0.025),
    speed: Math.max(0.78, 1 - (n - 1) * 0.025), // 비행시간 배율 (작을수록 빠름)
    bossHp: 6 + n,
  };
}

export function lineupFor(n) {
  if (n % 5 === 0) return [['lobber', -7], ['boss', 0], ['sniper', 7]];
  if (n === 1) return [['lobber', -6], ['lobber', 0], ['lobber', 6]];
  if (n === 2) return [['lobber', -6], ['sniper', 0], ['lobber', 6]];
  const pool = ['lobber', 'sniper', 'sprayer'];
  const xs = n >= 7 ? [-9, -3, 3, 9] : [-7, 0, 7];
  return xs.map((x, i) => [i === 1 ? 'sprayer' : pool[Math.floor(Math.random() * pool.length)], x]);
}
