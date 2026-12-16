// 보급 연출 (DOM). 입력을 막지 않는다 (pointer-events: none). spec §8
import { RARITY, SUPPLY } from './config.js';

const el = document.getElementById('supply');
let timer = 0;

function show(html, rarityColor) {
  el.innerHTML = `<div class="crate"></div><div class="card">${html}</div>`;
  el.style.setProperty('--rc', rarityColor);
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(timer);
  // 상자 낙하 0.4초 + 카드 cardSec
  timer = setTimeout(() => el.classList.remove('show'), (0.4 + SUPPLY.cardSec) * 1000);
}

export function showSupplyCard(def, key) {
  const r = RARITY[def.rarity];
  show(`
    <div class="tag">새 무기!</div>
    <div class="name">${def.name}</div>
    <div class="rarity">${r.name}</div>
    <div class="pro">＋ ${def.pros}</div>
    <div class="con">－ ${def.cons}</div>
    <div class="key">[${key}] 키로 장착</div>`, r.color);
}

export function showAllOwned(bonus) {
  show(`<div class="tag">무기 전부 보유!</div><div class="name">+${bonus}</div>`, '#ffe066');
}

export function hideSupply() { clearTimeout(timer); el.classList.remove('show'); }
