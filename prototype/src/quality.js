// =====================================================================
// 화질 프리셋 (순수 로직). 실제 적용은 src/graphics.js
//  low    = v1.0 이전과 같음 (그림자·후처리 없음) — 사양이 낮은 PC용
//  medium = 실시간 그림자 + 블룸 + MSAA (기본값)
//  high   = medium + 앰비언트 오클루전(GTAO) + 고해상도 그림자
// =====================================================================

export const QUALITY_ORDER = ['low', 'medium', 'high'];

export const QUALITY = {
  low: { label: '낮음', pixelRatio: 2, shadows: false, shadowSize: 0, post: false, msaa: 0, bloom: false, ao: false },
  medium: { label: '중간', pixelRatio: 1.5, shadows: true, shadowSize: 1024, post: true, msaa: 4, bloom: true, ao: false },
  high: { label: '높음', pixelRatio: 2, shadows: true, shadowSize: 2048, post: true, msaa: 4, bloom: true, ao: true },
};

const KEY = 'fs3d.quality';

export function loadQuality(storage) {
  try {
    const v = storage?.getItem(KEY);
    return QUALITY[v] ? v : 'medium';
  } catch { return 'medium'; }
}

export function saveQuality(storage, id) {
  try { storage?.setItem(KEY, id); } catch { /* 저장 불가(사생활 모드 등) → 이번 실행에만 적용 */ }
}

export function nextQuality(id) {
  const i = QUALITY_ORDER.indexOf(id);
  return QUALITY_ORDER[(i + 1) % QUALITY_ORDER.length];
}
