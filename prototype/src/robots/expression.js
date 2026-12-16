// 로봇 얼굴 화면 표정 선택 (순수 로직, three 미사용) — spec §6-5
export const EXPRESSIONS = ['normal', 'aim', 'panic', 'hit', 'blink', 'surrender', 'dead'];
export const ROBOT_MODELS = ['humanoid', 'cloid', 'mini'];

export function expressionFor({ state, hasBomb = false, blinkT = 0 }) {
  if (state === 'dying') return 'dead';
  if (state === 'exit') return 'surrender';
  if (state === 'stagger') return 'hit';
  if (state === 'windup' && hasBomb) return 'panic';
  if (state === 'windup' || state === 'swing') return 'aim';
  if (blinkT > 0) return 'blink';
  return 'normal';
}
