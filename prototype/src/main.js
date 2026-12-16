import * as THREE from 'three';
import { CONFIG, MODES, MONSTER_TYPES, PATTERNS, SUPPLY, WEAPONS, waveParams, lineupFor, weaponById } from './config.js';
import { Inventory, drawSupply, legendaryAllowed, SupplyTimer } from './inventory.js';
import { showSupplyCard, showAllOwned, hideSupply } from './supply.js';
import { createBehavior, createShots } from './arsenal/index.js';
import {
  FRUIT_TYPES, BOMB_TYPE, prepareFruitAssets, loadFruitModels, makeFruitVisual, makeBombVisual,
  makeHalves, updateHalfPlane, disposeObject,
} from './fruits.js';
import { Monster } from './monsters.js';
import { WeaponRig, loadWeaponModels } from './weapons.js';
import { Graphics, createSkyEnvironment } from './graphics.js';
import { DIFFICULTY, loadDifficulty, saveDifficulty, nextDifficulty } from './difficulty.js';
import { QUALITY, loadQuality, saveQuality, nextQuality } from './quality.js';
import { loadRobotModels } from './robots/index.js';
import { Effects } from './effects.js';
import { createWorld } from './world.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------------- WebGL 지원 확인
function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}
if (!hasWebGL()) {
  document.body.innerHTML = `
    <div class="overlay">
      <h2>WebGL을 사용할 수 없습니다</h2>
      <p class="sub">이 게임은 3D 그래픽(WebGL)이 필요합니다.<br />
      최신 Chrome 또는 Edge에서 열고, 브라우저 설정의 "하드웨어 가속 사용"이 켜져 있는지 확인해 주세요.</p>
    </div>`;
  throw new Error('WebGL not supported');
}

// ---------------------------------------------------------------- 렌더러
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.localClippingEnabled = true;
renderer.autoClear = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, 1, 0.05, 200);
const camBase = new THREE.Vector3(0, CONFIG.cameraHeight, 0);
camera.position.copy(camBase);
camera.lookAt(0, 1.3, -10);

const envTex = createSkyEnvironment(renderer); // 광장 하늘·바닥 반사 (src/graphics.js)
scene.environment = envTex;
scene.environmentIntensity = 0.55;

const world = createWorld(scene);
const fx = new Effects(scene, $('fx2d'), $('popups'), $('flash'));
fx.ringLead = CONFIG.ringLead;
const rig = new WeaponRig(envTex);
// 화질: 그림자·후처리 (src/quality.js 프리셋, src/graphics.js 적용)
const gfx = new Graphics({ renderer, scene, camera, overlay: rig, sun: world.sun });
let qualityId = loadQuality(window.localStorage);
let difficultyId = loadDifficulty(window.localStorage);
const shots = createShots(scene);
prepareFruitAssets();
loadFruitModels().then(n => { if (n) console.info(`[fruits] GLB ${n}개 적용`); });
// 로봇·무기 GLB (public/models/robots|weapons/manifest.json). 없으면 지금 모델 그대로
loadRobotModels(Object.keys(MONSTER_TYPES)).then(n => { if (n) console.info(`[robots] GLB ${n}개 적용 (다음 등장부터)`); });
loadWeaponModels(WEAPONS.map(w => w.id)).then(n => {
  if (!n) return;
  console.info(`[weapons] GLB ${n}개 적용`);
  if (rig.def) rig.setWeapon(rig.def); // 이미 들고 있는 무기도 바로 교체
});

// ---------------------------------------------------------------- 상태
const G = {
  running: false, paused: false, mode: null,
  score: 0, best: 0, lives: 0, misses: 0, timeLeft: 0,
  wave: 0, wp: null, throwsLeft: 0, throwTimer: 0, waveDelay: -1, bossWave: false, boss: null,
  projectiles: [], halves: [], monsters: [],
  weapon: weaponById('knife'),
  inventory: new Inventory(),
  behaviors: new Map(), // 무기 id → behavior (보유 무기마다 하나, 탄약·재장전 상태 유지)
  supplyCount: 0,
  supplyTimer: new SupplyTimer(),
  time: 0,
};
// rigHold: 누른 채로 무기를 바꾸면 다음 클릭 전까지 새 무기 모델은 휘두르지 않음
const P = { down: false, x: 0, y: 0, px: 0, py: 0, svx: 0, svy: 0, rigHold: false };

// ---------------------------------------------------------------- UI
const weaponbar = $('weaponbar');
// 보유 무기만 표시. 단축키 = 얻은 순서 (spec §8)
function renderWeaponbar() {
  weaponbar.innerHTML = '';
  for (const { id, key } of G.inventory.list()) {
    const w = weaponById(id);
    const b = document.createElement('button');
    b.innerHTML = `<span class="k">${key}</span>${w.name}<small>${w.pros}</small><span class="gauge"></span>`;
    b.style.setProperty('--c', w.trail);
    b.dataset.id = id;
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', () => setWeapon(w));
    weaponbar.appendChild(b);
  }
  [...weaponbar.children].forEach(b => b.classList.toggle('active', b.dataset.id === G.weapon.id));
}

// 조준점·재장전 게이지·무기 바 탄약 표시 (spec §9)
const crosshair = $('crosshair');
const gaugeCache = new WeakMap(); // 버튼을 다시 그리면 예전 버튼 항목은 자동으로 사라짐
function updateWeaponHud(b) {
  const aiming = b.cursor === 'crosshair' && G.running;
  crosshair.classList.toggle('hidden', !aiming);
  if (aiming) {
    const h = b.hud();
    crosshair.style.transform = `translate(${P.x}px, ${P.y}px)`;
    crosshair.style.setProperty('--p', h.reload01 ?? 1);
    crosshair.classList.toggle('reloading', (h.reload01 ?? 1) < 1);
  }
  for (const btn of weaponbar.children) {
    const h = G.behaviors.get(btn.dataset.id)?.hud() ?? {};
    let html = '';
    if (h.mag > 1) html += `<i class="dots">${'●'.repeat(h.ammo)}${'○'.repeat(h.mag - h.ammo)}</i>`;
    const v = h.fuel01 ?? h.reload01;
    if (v !== undefined) html += `<i class="bar"><b style="width:${Math.round(v * 100)}%"></b></i>`;
    if (gaugeCache.get(btn) !== html) { gaugeCache.set(btn, html); btn.querySelector('.gauge').innerHTML = html; }
  }
}

function behaviorOf(id) {
  let b = G.behaviors.get(id);
  if (!b) { b = createBehavior(weaponById(id), ctx); G.behaviors.set(id, b); }
  return b;
}
function cur() { return behaviorOf(G.weapon.id); }

function setWeapon(w) {
  if (G.weapon && G.weapon.id !== w.id) G.behaviors.get(G.weapon.id)?.cancel();
  G.weapon = w;
  P.rigHold = P.down;
  rig.setWeapon(w);
  world.setReach(weaponReach(w));
  canvas.classList.toggle('aiming', behaviorOf(w.id).cursor === 'crosshair');
  [...weaponbar.children].forEach(b => b.classList.toggle('active', b.dataset.id === w.id));
}

// 무기 지급 (보급·디버그 공용). 반환: 단축키
function grantWeapon(id) {
  const key = G.inventory.add(id);
  behaviorOf(id);
  renderWeaponbar();
  return key;
}

// 보급 1회 (spec §8). 자동 장착하지 않고 무기 바에서 반짝여 알린다
function giveSupply() {
  if (!G.running) return;
  const ok = legendaryAllowed({ timed: !!G.mode.time, wavesCleared: G.wave, supplyIndex: G.supplyCount });
  const id = drawSupply(G.inventory, ok);
  G.supplyCount++;
  if (!id) {
    G.score += SUPPLY.allOwnedBonus;
    showAllOwned(SUPPLY.allOwnedBonus);
    return;
  }
  const key = grantWeapon(id);
  const btn = weaponbar.querySelector(`[data-id="${id}"]`);
  btn?.classList.add('new');
  setTimeout(() => btn?.classList.remove('new'), 4000);
  showSupplyCard(weaponById(id), key);
}

function resetArsenal() {
  for (const b of G.behaviors.values()) b.cancel();
  G.behaviors.clear();
  G.inventory.reset();
  G.supplyCount = 0;
  G.supplyTimer.reset();
  hideSupply();
  G.weapon = weaponById('knife');
  renderWeaponbar();
  setWeapon(G.weapon);
}

// START → 난이도 선택 화면 → 선택하면 게임 시작
let pendingMode = 'classic';
document.querySelectorAll('#menu [data-mode]').forEach(b => b.addEventListener('click', () => {
  pendingMode = b.dataset.mode;
  $('menu').classList.add('hidden');
  $('difficulty').classList.remove('hidden');
}));
document.querySelectorAll('#difficulty [data-diff]').forEach(b => b.addEventListener('click', () => {
  saveDifficulty(window.localStorage, b.dataset.diff);
  applyDifficulty(b.dataset.diff);
  $('difficulty').classList.add('hidden');
  startGame(pendingMode);
}));
$('diff-back').addEventListener('click', () => {
  $('difficulty').classList.add('hidden');
  $('menu').classList.remove('hidden');
});
$('go-retry').addEventListener('click', () => startGame(G.mode.id));
$('go-menu').addEventListener('click', showMenu);
$('resume').addEventListener('click', () => setPaused(false));
$('pausebtn').addEventListener('click', () => setPaused(true));
$('pause-menu').addEventListener('click', () => { setPaused(false); G.running = false; showMenu(); });

function banner(text, color = '#fff') {
  const el = $('banner');
  el.textContent = text;
  el.style.color = color;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}

function updateHud() {
  $('score').textContent = G.score;
  $('best').textContent = `BEST ${G.best}`;
  $('wave').textContent = G.bossWave ? `WAVE ${G.wave} · BOSS` : `WAVE ${G.wave}`;
  const lives = $('lives');
  if (G.mode?.lives) {
    lives.innerHTML = [0, 1, 2].map(i => `<span class="x ${i < G.misses ? 'lost' : ''}">✕</span>`).join('');
  } else lives.innerHTML = '';
  const timer = $('timer');
  if (G.mode?.time) {
    timer.textContent = `${Math.ceil(G.timeLeft)}s`;
    timer.classList.toggle('warn', G.timeLeft < 10);
  } else timer.textContent = '';
  const bb = $('bossbar');
  if (G.boss && G.boss.alive) {
    bb.classList.remove('hidden');
    $('bossfill').style.width = `${(G.boss.hp / G.boss.maxHp) * 100}%`;
  } else bb.classList.add('hidden');
}

function bestKey(mode) { return `fs3d-best-${mode}`; }

// ---------------------------------------------------------------- 게임 흐름
function clearEntities() {
  for (const pr of G.projectiles) removeProjectile(pr);
  for (const h of G.halves) removeHalf(h);
  for (const m of G.monsters) { m.cancelThrow(); m.remove(); }
  shots.clear();
  G.projectiles = []; G.halves = []; G.monsters = [];
  G.boss = null;
}

function spawnLineup(n, attract = false) {
  const wp = waveParams(n);
  lineupFor(n).forEach(([type, x], i) => {
    const def = MONSTER_TYPES[type];
    const m = new Monster(scene, type, def, x, { delay: 0.4 + i * 0.15, hp: def.boss ? wp.bossHp : 1 });
    G.monsters.push(m);
    if (def.boss && !attract) G.boss = m;
  });
}

function showMenu() {
  G.running = false;
  clearEntities();
  spawnLineup(1, true);
  $('menu').classList.remove('hidden');
  $('difficulty').classList.add('hidden');
  $('gameover').classList.add('hidden');
  $('hud').classList.add('hidden');
}

function startGame(modeId) {
  G.mode = MODES[modeId];
  G.running = true; G.paused = false;
  G.score = 0; G.misses = 0;
  G.best = +(localStorage.getItem(bestKey(modeId)) ?? 0);
  G.timeLeft = G.mode.time ?? 0;
  clearEntities();
  resetArsenal();
  $('menu').classList.add('hidden');
  $('gameover').classList.add('hidden');
  $('hud').classList.remove('hidden');
  startWave(1);
}

function startWave(n) {
  G.wave = n;
  G.wp = waveParams(n);
  G.bossWave = n % 5 === 0;
  G.throwsLeft = G.bossWave ? Infinity : G.wp.throws;
  G.throwTimer = 1.6;
  G.waveDelay = -1;
  G.boss = null;
  for (const m of G.monsters) m.exit();
  spawnLineup(n);
  banner(G.bossWave ? `WAVE ${n} — BOSS!` : `WAVE ${n}`, G.bossWave ? '#ff6b6b' : '#ffffff');
}

function waveClear(extraText) {
  const bonus = G.wave * 10;
  G.score += bonus;
  banner(`${extraText ?? 'WAVE CLEAR'}  +${bonus}`, '#ffe066');
  G.waveDelay = 2.2;
  if (!G.mode.time) giveSupply(); // Classic: 웨이브 클리어 보급. 시간제는 updateGame 의 타이머
}

function gameOver(reason) {
  if (!G.running) return;
  G.running = false;
  P.down = false;
  cur().cancel();
  if (G.score > G.best) { G.best = G.score; localStorage.setItem(bestKey(G.mode.id), G.best); }
  $('go-title').textContent = G.mode.time && reason === '시간 종료' ? 'TIME UP' : 'GAME OVER';
  $('go-reason').textContent = reason;
  $('go-score').textContent = `${G.score}점 · WAVE ${G.wave}`;
  $('go-best').textContent = `BEST ${G.best}`;
  setTimeout(() => $('gameover').classList.remove('hidden'), 700);
  updateHud();
}

function setPaused(v) {
  if (!G.running) return;
  if (v) cur().cancel(); // 진행 중인 긋기·당기기 취소
  G.paused = v;
  $('pause').classList.toggle('hidden', !v);
}

// ---------------------------------------------------------------- 발사체
function createProjectile(isBomb) {
  const type = isBomb ? BOMB_TYPE : pick(FRUIT_TYPES);
  const visual = isBomb ? makeBombVisual() : makeFruitVisual(type);
  // 게임용 크기 보정: 작은 과일이 화면에서 너무 작아 베기 어려움 → 전체 확대 + 최소/최대 반지름
  const r = isBomb ? type.r * CONFIG.bombScale
    : THREE.MathUtils.clamp(type.r * CONFIG.fruitScale, CONFIG.fruitMinR, CONFIG.fruitMaxR);
  visual.scale.setScalar(r / type.r);
  const obj = new THREE.Group();
  obj.add(visual);
  obj.rotation.set(rnd(0, 6), rnd(0, 6), rnd(0, 6));
  return {
    kind: isBomb ? 'bomb' : 'fruit', type, obj, visual, r,
    vel: new THREE.Vector3(),
    spinAxis: new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(),
    spinRate: rnd(1.5, 4.5),
    state: 'held', thrower: null, shadow: null, ring: null, warned: false, dead: false,
  };
}

function removeProjectile(pr) {
  pr.dead = true;
  fx.removeShadow(pr.shadow);
  fx.removeRing(pr.ring);
  pr.shadow = null; pr.ring = null;
  disposeObject(pr.obj);
}

function orderThrow() {
  const avail = G.monsters.filter(m => m.canThrow);
  if (!avail.length) return false;
  const weighted = avail.flatMap(m => (m.def.boss ? [m, m, m] : [m]));
  const m = pick(weighted);
  const pattern = m.def.pattern === 'mix' ? pick(['lob', 'snipe', 'spray']) : m.def.pattern;
  const count = PATTERNS[pattern].count;
  let bombUsed = false;
  const items = [];
  for (let i = 0; i < count; i++) {
    const bomb = G.mode.bombs !== 'none' && !bombUsed && Math.random() < G.wp.bombChance * (count > 1 ? 0.6 : 1);
    if (bomb) bombUsed = true;
    items.push(createProjectile(bomb));
  }
  m.startThrow(items, (its) => launch(its, m, pattern), (its) => its.forEach(removeProjectile));
  return true;
}

function launch(items, m, pattern) {
  const pat = PATTERNS[pattern];
  const g = CONFIG.throwGravity;
  items.forEach((pr, i) => {
    pr.thrower = m;
    const p0 = pr.obj.position;
    let tx = rnd(-1.0, 1.0);
    if (items.length > 1) tx = (i - (items.length - 1) / 2) * 0.95 + rnd(-0.15, 0.15);
    // 조준점: 눈높이 근처. 이 점을 시각 T 에 통과하도록 초기 속도를 역산 (순수 탄도)
    const aim = new THREE.Vector3(tx, rnd(1.35, 1.95), CONFIG.aimZ + rnd(-0.4, 0.4));
    const T = pat.flight * DIFFICULTY[difficultyId].flight * G.wp.speed * rnd(0.94, 1.06) * (m.def.boss ? 0.92 : 1);
    pr.vel.set(
      (aim.x - p0.x) / T,
      (aim.y - p0.y + 0.5 * g * T * T) / T,
      (aim.z - p0.z) / T,
    );
    pr.state = 'flying';
    pr.shadow = fx.makeShadow();
    pr.ring = fx.makeRing(pr.kind === 'bomb');
    pr.warned = false;
    G.projectiles.push(pr);
  });
}

// 사정거리 판정 (베기 판정·조준 링·그림자가 모두 같은 함수를 쓴다)
function weaponReach(w) { return (w.reach ?? 0) + DIFFICULTY[difficultyId].reachBonus; }
function sliceFarZ() { return CONFIG.sliceFar - weaponReach(G.weapon); }
function inRange(z) { return z <= CONFIG.sliceNear && z >= sliceFarZ(); }

// 순수 탄도: x,z 등속 + y 일정 중력. 놓치면 그대로 플레이어 옆/뒤로 지나감
function stepProjectile(pr, dt) {
  const pos = pr.obj.position;
  pr.vel.y -= CONFIG.throwGravity * dt;
  pos.addScaledVector(pr.vel, dt);
  pr.obj.rotateOnAxis(pr.spinAxis, pr.spinRate * dt);
  if (pr.kind === 'bomb') {
    pr.visual.userData.spark.scale.setScalar(rnd(0.12, 0.22));
    pr.visual.userData.bodyMat.emissiveIntensity = (Math.sin(G.time * 18) + 1) * 0.6;
  }
  const lead = sliceFarZ() - pos.z; // >0: 아직 사정거리 밖(먼 쪽), 남은 거리(m)
  const live = inRange(pos.z);
  fx.updateShadow(pr.shadow, pos, pr.r, live);
  fx.updateRing(pr.ring, pos, pr.r, lead, live, G.time);

  // 놓침 판정: 바닥에 닿거나 플레이어 뒤로 지나감
  if (pos.y < pr.r * 0.6 || pos.z > 0.3) {
    if (pr.kind === 'fruit') {
      fx.splat(pos.x, pos.z, pr.type.juice, pr.r * 3);
      fx.burst(pos, pr.type.juice, 8, 1.5);
      onMiss(pos);
    } else {
      fx.burst(pos, 0x555555, 10, 1.5);
    }
    removeProjectile(pr);
  }
}

function onMiss(pos) {
  if (!G.running || !G.mode.lives) return;
  G.misses++;
  const s = project(pos);
  if (s) fx.popup('✕', s.x, Math.min(s.y, innerHeight - 80), 'miss');
  if (G.misses >= G.mode.lives) gameOver('과일을 3개 놓쳤습니다');
}

// ---------------------------------------------------------------- 베기
const _v = new THREE.Vector3();
const camForward = new THREE.Vector3();
function project(pos, r = 0) {
  _v.copy(pos).project(camera);
  if (_v.z > 1) return null;
  const x = (_v.x + 1) / 2 * innerWidth, y = (1 - _v.y) / 2 * innerHeight;
  camera.getWorldDirection(camForward);
  const depth = _v.copy(pos).sub(camera.position).dot(camForward);
  const pr = depth > 0.01 ? (r * innerHeight / 2) / (depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) : 9999;
  return { x, y, pr };
}

// 화면 좌표 → 카메라에서 나가는 광선 방향
function rayDir(x, y) {
  return new THREE.Vector3((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1, 0.5).unproject(camera).sub(camera.position).normalize();
}

function depthOf(pos) {
  camera.getWorldDirection(camForward);
  return _v.copy(pos).sub(camera.position).dot(camForward);
}

// ---------------------------------------------------------------- 맞힌 결과 (spec §7)
// 콤보 그룹: 한 번의 스트로크(근접) / 한 발(산탄·화살) / 한 번의 폭발. 3개 이상이면 콤보 점수
function openGroup(x = 0, y = 0) { return { count: 0, lx: x, ly: y }; }
function closeGroup(group, def = G.weapon) {
  if (!group) return;
  if (group.count >= 3 && G.running) {
    const bonus = Math.round(group.count * (def.comboMult ?? 1));
    G.score += bonus;
    fx.popup(`${group.count} 콤보! +${bonus}`, group.lx, group.ly - 40, 'combo');
  }
  group.count = 0;
}

// 포탄 벌칙: 한 번의 공격(폭발·산탄 한 발·화살 한 발)에 포탄이 몇 개 휘말려도 한 번만
// apply = false: 이미 벌칙을 받은 공격이 추가로 맞힌 포탄 — 터뜨리기만 한다
function bombPenalty(pos, s, bombs = [], apply = true) {
  if (!G.running) return;
  for (const b of bombs) { if (!b.dead) { b.state = 'sliced'; fx.explosion(b.obj.position.clone()); removeProjectile(b); } }
  if (!bombs.length) fx.explosion(pos);
  if (!apply) return;
  if (G.mode.bombs === 'gameover') { gameOver('포탄을 터뜨렸습니다! 쾅!'); return; }
  G.score = Math.max(0, G.score - 10);
  if (s) fx.popup('−10', s.x, s.y, 'bad');
  // 원작처럼 화면 위 과일 소멸
  for (const o of G.projectiles) if (!o.dead && o.state === 'flying' && o.kind === 'fruit') { fx.burst(o.obj.position, 0x666666, 6, 1.5); removeProjectile(o); }
}

function scoreFruit(pos, s, def, group) {
  G.score += 1;
  fx.popup('+1', s.x, s.y - 20, 'score');
  if (group) { group.count++; group.lx = s.x; group.ly = s.y; }
  if (Math.random() < (def.crit ?? 0.1)) {
    const bonus = def.critBonus ?? 10;
    G.score += bonus;
    fx.popup(`CRITICAL! +${bonus}`, s.x, s.y + 30, 'crit');
    fx.burst(pos, 0xffffff, 12, 4);
  }
}

// 두 조각으로 갈라 날리기. counterTo = 반격 대상 로봇(있으면 조각이 그쪽으로 날아감)
function spawnHalves(pr, nWorld, counterTo) {
  const halves = makeHalves(pr, nWorld);
  const once = { done: false };
  const toCam = new THREE.Vector3(0, 0, 1);
  for (const h of halves) {
    scene.add(h.obj);
    // 단면이 카메라를 향하도록 책 펼치듯 회전 (단면 법선 = -dir → +z 방향으로)
    h.spinAxis.crossVectors(h.dir.clone().negate(), toCam).normalize();
    h.spinRate = 5.5;
    if (counterTo) {
      sendToward(h, counterTo, once);
      h.vel.addScaledVector(h.dir, 0.6);
    } else {
      h.vel.copy(pr.vel).multiplyScalar(0.4).addScaledVector(h.dir, 1.8);
      h.vel.y += 1.2;
      h.shadow = fx.makeShadow();
    }
    G.halves.push(h);
  }
}

// 반격 탄도: 던진 로봇에게 0.55초 만에 도달 (SPEC 6-3)
function sendToward(h, monster, once) {
  const target = monster.bodyWorldPos().add(new THREE.Vector3(rnd(-0.3, 0.3), rnd(-0.2, 0.3), 0));
  const t = 0.55;
  h.vel.copy(target).sub(h.obj.position).divideScalar(t);
  h.vel.y += 0.5 * CONFIG.gravity * t;
  h.counter = { monster, t, once };
  h.life = 1.5;
}

// 뿅망치 튕기기: 과일을 통째로(자르지 않고) 던진 로봇에게 날린다
function spawnBouncer(pr) {
  const obj = new THREE.Group();
  obj.position.copy(pr.obj.position);
  obj.quaternion.copy(pr.obj.quaternion);
  obj.add(pr.visual.clone(true));
  scene.add(obj);
  const h = {
    obj, r: pr.r, vel: new THREE.Vector3(), dir: new THREE.Vector3(0, 1, 0),
    spinAxis: new THREE.Vector3(1, 0, 0), spinRate: 9, life: 1.5,
    plane: new THREE.Plane(), localPlane: new THREE.Plane(new THREE.Vector3(1, 0, 0), 99),
  };
  sendToward(h, pr.thrower, { done: false });
  G.halves.push(h);
}

// how: 'slice' (slash·saw) | 'shot' (gun) | 'blast' (launcher·homing) | 'squash' (뿅망치)
// info: { dx?, dy?, screen?, group?, def? }
function hitProjectile(pr, how, info = {}) {
  if (pr.dead || pr.state !== 'flying' || !G.running) return;
  const def = info.def ?? G.weapon;
  const pos = pr.obj.position.clone();
  const s = info.screen ?? project(pos, pr.r) ?? { x: innerWidth / 2, y: innerHeight / 2, pr: 0 };
  pr.state = 'sliced';
  if (how === 'slice' || how === 'squash') rig.onSlice();

  if (pr.kind === 'bomb') {
    // info.bombSink 가 있으면 호출한 쪽이 모아서 벌칙을 한 번만 적용한다
    if (info.bombSink) { pr.state = 'flying'; info.bombSink.push(pr); return; }
    bombPenalty(pos, s, [pr]);
    return;
  }

  const juice = pr.type.juice;
  if (how === 'squash') {
    const bounce = pr.thrower && pr.thrower.alive && Math.random() < (def.bounceChance ?? 0);
    fx.burst(pos, juice, 14, 2.2);
    fx.splat(pos.x, pos.z, juice, pr.r * 3);
    fx.popup(bounce ? '뿅! 튕겼다!' : '뿅!', s.x, s.y - 20, bounce ? 'counter' : 'miss');
    if (bounce) spawnBouncer(pr);
    removeProjectile(pr);
    return;
  }

  // 원거리 무기(shot·blast): 베기처럼 두 조각이 아니라 터진다
  if (how === 'shot' || how === 'blast') {
    fx.pop(pos, juice, pr.type.flesh ?? juice, pr.r);
    fx.splat(pos.x + rnd(-0.3, 0.3), pos.z + rnd(-0.3, 0.3), juice, pr.r * 5);
    removeProjectile(pr);
    scoreFruit(pos, s, def, info.group);
    return;
  }

  // slice: 두 조각
  let dx = info.dx ?? 0, dy = info.dy ?? 0;
  if (!dx && !dy) { const a = rnd(0, Math.PI * 2); dx = Math.cos(a); dy = Math.sin(a); }
  const nWorld = new THREE.Vector3(dy, dx, 0).normalize();
  if (!isFinite(nWorld.x)) nWorld.set(1, 0, 0);
  // 반격(위로 베기)은 slash 계열(식칼·장검)만 (spec §6)
  const counter = how === 'slice' && def.behavior === 'slash' && !def.squash
    && dy < 0 && Math.abs(dy) > Math.abs(dx) * 0.7 && pr.thrower && pr.thrower.alive;
  spawnHalves(pr, nWorld, counter ? pr.thrower : null);
  fx.burst(pos, juice, 22, 3.2, nWorld);
  fx.splat(pos.x + rnd(-0.3, 0.3), pos.z + rnd(-0.3, 0.3), juice, pr.r * 4);
  removeProjectile(pr);
  scoreFruit(pos, s, def, info.group);
  if (counter) fx.popup('반격!', s.x, s.y - 60, 'counter');
}

// 무기로 로봇을 맞혔을 때 (U6): 일반 로봇은 비틀거리기만(점수 없음), 보스만 피해 + 5점
function hitMonster(m, dmg, pos) {
  if (!m.alive || !G.running) return;
  fx.burst(pos ?? m.bodyWorldPos(), 0xffffff, 14, 3.5);
  m.hit(dmg);
  if (!m.def.boss) return;
  G.score += 5;
  const s = project(m.bodyWorldPos());
  if (s) fx.popup(`-${dmg} HP  +5`, s.x, s.y - 60, 'counter');
  if (!m.alive) waveClear('BOSS 격파!');
}

function removeHalf(h) {
  fx.removeShadow(h.shadow);
  disposeObject(h.obj);
}

function stepHalves(dt) {
  for (const h of G.halves) {
    const pos = h.obj.position;
    h.vel.y -= CONFIG.gravity * dt;
    pos.addScaledVector(h.vel, dt);
    h.obj.rotateOnWorldAxis(h.spinAxis, h.spinRate * dt);
    h.spinRate = Math.max(0.8, h.spinRate * Math.exp(-2.2 * dt));
    h.life -= dt;
    if (h.counter) {
      h.counter.t -= dt;
      if (h.counter.t <= 0) {
        if (!h.counter.once.done) { h.counter.once.done = true; counterHit(h.counter.monster, pos); }
        h.life = 0;
      }
    } else if (pos.y < h.r * 0.5) {
      pos.y = h.r * 0.5;
      if (h.vel.y < 0) h.vel.y *= -0.25;
      h.vel.x *= 0.85; h.vel.z *= 0.85; h.spinRate *= 0.85;
    }
    if (h.life < 0.4) h.obj.scale.setScalar(Math.max(0.001, h.life / 0.4));
    if (h.shadow) fx.updateShadow(h.shadow, pos, h.r * 0.7);
    updateHalfPlane(h);
  }
  G.halves = G.halves.filter(h => {
    if (h.life > 0) return true;
    removeHalf(h);
    return false;
  });
}

function counterHit(m, pos) {
  fx.burst(pos, 0xffffff, 18, 4);
  if (!m.alive || !G.running) return;
  const dmg = 1;
  m.hit(dmg);
  G.score += 5;
  const s = project(m.bodyWorldPos());
  if (s) fx.popup(m.def.boss ? `-${dmg} HP  +5` : '명중! +5', s.x, s.y - 60, 'counter');
  if (m.def.boss && !m.alive) waveClear('BOSS 격파!');
}

// ---------------------------------------------------------------- 입력
canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  P.down = true;
  P.rigHold = false;
  canvas.setPointerCapture(e.pointerId);
  P.x = P.px = e.clientX; P.y = P.py = e.clientY;
  rig.onStrokeStart();
  if (!G.paused) cur().onDown(P.x, P.y);
});
canvas.addEventListener('pointermove', (e) => {
  P.x = e.clientX; P.y = e.clientY;
  if (!G.paused) cur().onMove(P.x, P.y);
});
// 뗌은 일시정지·게임 오버와 상관없이 항상 전달 (눌린 채로 남는 것 방지)
const up = () => {
  P.down = false;
  cur().onUp(P.x, P.y);
};
canvas.addEventListener('pointerup', up);
canvas.addEventListener('pointercancel', up);
canvas.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('keydown', (e) => {
  const id = /^[1-9]$/.test(e.key) ? G.inventory.idForKey(+e.key) : null;
  if (id) setWeapon(weaponById(id));
  if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') setPaused(!G.paused);
});

function resize() {
  gfx.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  // 세로 화면(모바일): 가로 시야가 너무 좁아 과일이 화면 밖으로 나가므로 세로 fov 를 키워 가로 시야를 확보 (최대 100°)
  camera.fov = camera.aspect < 1.2
    ? Math.min(100, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(35)) / camera.aspect)))
    : 65;
  camera.updateProjectionMatrix();
  rig.resize(camera.aspect);
  fx.resize();
}
window.addEventListener('resize', resize);
resize();

// 화질 버튼 (메뉴·일시정지 화면). 누를 때마다 낮음 → 중간 → 높음 순환, 다음 실행에도 기억
function applyQuality(id) {
  qualityId = id;
  gfx.apply(id);
  for (const b of document.querySelectorAll('.qbtn')) b.textContent = `화질: ${QUALITY[id].label}`;
}
for (const b of document.querySelectorAll('.qbtn')) {
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    const id = nextQuality(qualityId);
    saveQuality(window.localStorage, id);
    applyQuality(id);
  });
}
applyQuality(qualityId);

// 난이도 적용 (선택 화면에서 호출, 다음 실행에도 기억)
function applyDifficulty(id) {
  difficultyId = id;
  if (G.weapon) world.setReach(weaponReach(G.weapon));
}

// ---------------------------------------------------------------- 루프
function updateGame(dt) {
  G.time += dt;
  if (G.mode.time) {
    G.timeLeft -= dt;
    if (G.timeLeft <= 0) { G.timeLeft = 0; gameOver('시간 종료'); return; }
    for (let n = G.supplyTimer.update(dt); n > 0; n--) giveSupply();
  }
  // 웨이브 진행
  if (G.waveDelay > 0) {
    G.waveDelay -= dt;
    if (G.waveDelay <= 0) startWave(G.wave + 1);
  } else if (G.throwsLeft > 0) {
    G.throwTimer -= dt;
    if (G.throwTimer <= 0 && orderThrow()) {
      G.throwsLeft--;
      G.throwTimer = G.wp.interval * rnd(0.7, 1.3) * (G.bossWave ? 0.75 : 1);
    }
  } else if (!G.bossWave && G.projectiles.length === 0 && G.monsters.every(m => !m.busy)) {
    waveClear();
  }

  for (const pr of G.projectiles) if (!pr.dead && pr.state === 'flying') stepProjectile(pr, dt);
  G.projectiles = G.projectiles.filter(p => !p.dead);
}

const clock = new THREE.Clock();
function frame() {
  requestAnimationFrame(frame);
  tick(Math.min(clock.getDelta(), 0.05));
}
// 디버그: __game.step(n) 은 고정 dt 로 tick 을 직접 진행 (백그라운드 탭 테스트용)
function tick(dt) {
  const playing = G.running && !G.paused;
  const simDt = G.paused ? 0 : dt;

  if (playing) updateGame(dt);
  else if (!G.paused) G.time += dt;
  // 포인터 속도 평활화 (뷰모델 칼 움직임용)
  const a = 1 - Math.exp(-30 * dt);
  P.svx += ((P.down ? (P.x - P.px) / Math.max(dt, 1e-4) : 0) - P.svx) * a;
  P.svy += ((P.down ? (P.y - P.py) / Math.max(dt, 1e-4) : 0) - P.svy) * a;
  P.px = P.x; P.py = P.y;
  // 모든 보유 무기의 재장전·연료는 계속 진행, 입력 처리는 현재 무기만
  for (const [id, b] of G.behaviors) b.update(simDt, id === G.weapon.id);
  shots.step(simDt);
  const hud = cur();
  updateWeaponHud(hud);
  stepHalves(simDt);
  for (const m of G.monsters) m.update(simDt, G.time);
  G.monsters = G.monsters.filter(m => !m.removed);
  fx.update(simDt);
  world.update(G.time);
  rig.update(dt, {
    ndcX: (P.x / innerWidth) * 2 - 1,
    ndcY: -(P.y / innerHeight) * 2 + 1,
    down: P.down && !G.paused && !P.rigHold,
    vx: P.svx, vy: P.svy,
    minSpeed: CONFIG.minSwipeSpeed,
    force: G.weapon.behavior === 'saw',
    reload01: hud.hud().reload01 ?? 1,
  });
  if (G.running) updateHud();

  camera.position.copy(camBase).add(fx.shakeOffset);
  gfx.render();
}

// behavior 에 넘기는 게임 기능 (src/arsenal)
const ctx = {
  G, scene, camera, fx, rig, pointer: P,
  project, depthOf, inRange, sliceFarZ, rayDir,
  addShot: (sh) => shots.add(sh),
  flying: () => G.projectiles.filter(p => !p.dead && p.state === 'flying'),
  monsters: () => G.monsters.filter(m => m.alive),
  hitProjectile, hitMonster, bombPenalty, openGroup, closeGroup,
  playing: () => G.running && !G.paused,
  time: () => G.time,
};

resetArsenal();
showMenu();
frame();

// 디버그용 (콘솔에서 상태 확인) — 개발 서버(npm run dev)에서만 노출, 배포 빌드에서는 제거됨
if (import.meta.env.DEV) {
  window.__game = {
    G, P, scene, camera, rig, renderer, startWave, inventory: G.inventory,
    grant: (id) => grantWeapon(id),
    step: (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) tick(dt); },
  };
}
