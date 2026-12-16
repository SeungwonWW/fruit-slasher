# 무기 개편 + 랜덤 보급 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 르네상스 근접 무기 5종을 조작 방식이 서로 다른 무기 9종으로 교체하고, 식칼 하나로 시작해서 랜덤 보급으로 무기를 모으게 한다.

**Architecture:** 순수 로직(탄약·연료·추첨·대상 선택·폭발 판정)은 three.js에 의존하지 않는 모듈로 만들고 vitest로 테스트한다. 조작 방식 6종은 `src/arsenal/`의 behavior로 만들고, `main.js`는 포인터 입력을 현재 무기의 behavior에 넘긴다. 맞힌 결과는 `main.js`의 공용 `hitProjectile()` / `hitMonster()`가 처리한다. 화면 확인은 dev 서버와 `window.__game` 디버그 훅으로 한다.

**Tech Stack:** JavaScript(ES 모듈), three ^0.187, Vite ^8, vitest(개발 의존성으로 추가)

**Spec:** `docs/superpowers/specs/2026-12-16-weapon-overhaul-design.md` (§ 번호는 이 문서 기준)

## Global Constraints
- 모든 경로는 `prototype/` 기준이다. 명령도 `prototype/`에서 실행한다.
- TypeScript는 쓰지 않는다. 런타임 의존성은 추가하지 않는다(vitest는 devDependency).
- 튜닝 수치는 모두 `src/config.js`에 둔다. spec §5의 시작값을 그대로 옮긴다.
- 화면 문구는 한국어로 쓴다.
- 순수 로직 모듈(`src/inventory.js`, `src/arsenal/logic.js`)은 `three`를 import하지 않는다. 3D 좌표는 `{x, y, z}` 평범한 객체로 받는다.
- 이 폴더는 git 저장소가 아니다. 각 Task의 마지막 단계는 커밋 대신 **체크포인트**(`npm test`와 `npm run build` 통과)로 한다.

## Review Focus
1. **무기 교체를 입력 도중에 할 때**(드래그 중, 활시위를 당기는 중, 재장전 중): 이전 무기의 입력은 취소된다. 재장전과 연료 충전은 들고 있지 않은 무기도 계속 진행된다. → Task 3 테스트 `cooldown keeps reloading while holstered`, Task 4 브라우저 확인.
2. **일시정지 중**: 재장전·연료·보급 타이머·플레이어 투사체가 모두 멈춘다. → Task 4·8의 브라우저 확인(`__game.step`에 dt 0).
3. **게임 오버·재시작 시 화살·포탄·미사일이 날아가는 중일 때**: 모두 제거되고, 보유 무기는 식칼만 남는다. → Task 7 확인 단계, Task 8 테스트 `reset leaves only knife`.
4. **폭발 범위에 포탄이 여러 개일 때**: 폭탄 벌칙은 한 번만 적용된다. → Task 3 테스트 `resolveBlast reports bombs once`.
5. **유도 미사일의 대상이 다른 방법으로 먼저 사라졌을 때**: 다음으로 가까운 대상을 다시 고르고, 대상이 없으면 직진하다가 1.5초 뒤 사라진다. 갖지 않은 무기의 숫자 키를 눌러도 아무 일이 없다. → Task 3 테스트 `pickTargets excludes taken and dead`, Task 8 테스트 `keyFor unknown returns null`.

---

## 파일 구조
| 파일 | 책임 |
|---|---|
| `src/config.js` (수정) | `WEAPONS` 9종, `RARITY`, `SUPPLY` |
| `src/inventory.js` (신규, 순수) | 보유 목록, 단축키, 보급 추첨, 전설 조건, 시간 보급 타이머 |
| `src/arsenal/logic.js` (신규, 순수) | `Cooldown`, `Fuel`, `bowPower`, `pickTargets`, `revolverPick`, `shotgunHits`, `resolveBlast` |
| `src/arsenal/index.js` (신규) | `createBehavior(def, ctx)` 레지스트리, 플레이어 투사체 목록 관리 |
| `src/arsenal/melee.js` (신규) | `slash`, `saw` |
| `src/arsenal/ranged.js` (신규) | `gun`, `bow` |
| `src/arsenal/explosive.js` (신규) | `launcher`, `homing` |
| `src/supply.js` (신규) | 보급 상자·무기 카드 연출(DOM) |
| `src/weapons.js` (수정) | 뷰모델 9종, 조준 자세 |
| `src/main.js` (수정) | `ctx`, `hitProjectile`, `hitMonster`, 입력 위임, 무기 바, 보급 연결 |
| `index.html`, `src/style.css` (수정) | 조준점, 보급 카드, 무기 바 게이지, 도움말 문구 |
| `tests/*.test.js` (신규) | vitest |
| `../SPEC.md`, `README.md` (수정) | 문서 갱신 |

---

### Task 1: 테스트 환경 + 무기 설정 9종

**Files:**
- Modify: `package.json`, `src/config.js`
- Create: `tests/config.test.js`

**Interfaces:**
- Produces: `WEAPONS: WeaponDef[]`, `RARITY: Record<'base'|'common'|'normal'|'rare'|'legendary', {name: string, weight: number, color: string}>`, `SUPPLY: {timedInterval: 15, legendaryWave: 4, legendaryTimedIndex: 2, allOwnedBonus: 50, cardSec: 1.5}`, `weaponById(id: string) => WeaponDef | undefined`
- `WeaponDef` 필드: `id, name, rarity, behavior ('slash'|'saw'|'bow'|'gun'|'launcher'|'homing'), pros, cons, trail, viewScale, rest: [x, y], pose ('stroke'|'aim')`, 그리고 behavior별 수치:
  - 공통 근접: `hitScale, reach, crit, critBonus, comboMult, swingDur`
  - `knife` hitScale 0.8, reach −0.5 · `katana` hitScale 1.4, reach 1.0, comboMult 1.5 · `hammer` hitScale 1.6, reach 0, `squash: true`, bounceChance 0.15
  - `chainsaw` hitScale 2.0, reach −1.0, fuel 3, refill 1
  - `longbow` drawTime 0.6, mag 1, reload 0.4, minPower 0.25, speedMin 18, speedMax 40, fullDrawPx 150, bossDmg 1
  - `revolver` mag 6, reload 1.5, crit 0.3 · `shotgun` mag 2, reload 2.0, spreadPx 90
  - `bazooka` mag 1, reload 3.0, radius 2.5, fuse 0.35, speed 70, bossDmg 2
  - `homing` count 4, mag 1, reload 8, speed 14, idleLife 1.5
  - 희귀도: knife `base`, hammer `common`, katana·longbow·revolver `normal`, chainsaw·shotgun·bazooka `rare`, homing `legendary`
  - `RARITY` weight: base 0, common 40, normal 35, rare 20, legendary 5 *(가중치는 무기 1개당 값으로 적용한다)*. color: common `#9aa0a6`, normal `#4fc3f7`, rare `#ba68c8`, legendary `#ffb300`.

- [ ] **Step 1:** `npm i -D vitest`를 실행하고 `package.json`의 scripts에 `"test": "vitest run"`을 추가한다.
- [ ] **Step 2: 실패하는 테스트 작성** — `tests/config.test.js`

```js
import { WEAPONS, RARITY, SUPPLY, weaponById } from '../src/config.js';
test('nine weapons with unique ids', () => {
  expect(WEAPONS.map(w => w.id)).toEqual(['knife','katana','hammer','chainsaw','longbow','revolver','shotgun','bazooka','homing']);
});
test('every weapon has a known behavior and rarity', () => {
  for (const w of WEAPONS) {
    expect(['slash','saw','bow','gun','launcher','homing']).toContain(w.behavior);
    expect(RARITY[w.rarity]).toBeDefined();
    expect(w.pros && w.cons).toBeTruthy();
  }
});
test('spec values', () => {
  expect(weaponById('revolver')).toMatchObject({ mag: 6, reload: 1.5, crit: 0.3 });
  expect(weaponById('bazooka')).toMatchObject({ radius: 2.5, reload: 3.0, bossDmg: 2 });
  expect(SUPPLY.timedInterval).toBe(15);
});
```
- [ ] **Step 3:** `npm test` → FAIL (`weaponById` 없음, id 목록 불일치)
- [ ] **Step 4:** `src/config.js`의 `WEAPONS`를 위 수치로 교체하고, `RARITY`, `SUPPLY`, `weaponById`를 추가한다. 기존 `key` 필드는 없앤다(단축키는 Task 2의 Inventory가 정한다).
- [ ] **Step 5:** `npm test` → PASS. 이 시점에는 `main.js`와 `weapons.js`가 옛 id를 참조하므로 화면이 깨질 수 있다. Task 4에서 고친다.

---

### Task 2: 보유 목록과 보급 추첨 (순수 로직)

**Files:**
- Create: `src/inventory.js`, `tests/inventory.test.js`

**Interfaces:**
- Consumes: `WEAPONS`, `RARITY`, `SUPPLY` (Task 1)
- Produces:
  - `class Inventory { constructor(); reset(): void; has(id): boolean; add(id): number /* 부여된 단축키 1~9 */; list(): {id, key}[]; keyFor(id): number|null; idForKey(key: number): string|null; get allOwned(): boolean }` — 생성·`reset()` 직후 `[{id:'knife', key:1}]`
  - `drawSupply(inv: Inventory, legendaryOk: boolean, rng = Math.random): string|null` — 갖지 않은 무기 중 `RARITY[w.rarity].weight` 가중치 추첨. `base`는 제외하고, `legendaryOk`가 false면 legendary도 제외한다. 후보가 없으면 null.
  - `legendaryAllowed({ timed: boolean, wavesCleared: number, supplyIndex: number }): boolean` — Classic: `wavesCleared >= SUPPLY.legendaryWave`. 시간제: `supplyIndex >= SUPPLY.legendaryTimedIndex` (0부터 셈, 즉 세 번째 보급부터)
  - `class SupplyTimer { constructor(interval = SUPPLY.timedInterval); reset(): void; update(dt): number /* 이번에 지난 구간 수 */ }`

- [ ] **Step 1: 실패하는 테스트 작성** — `tests/inventory.test.js`
  - `reset leaves only knife`: `add('revolver')` 후 `reset()` → `list()`가 `[{id:'knife',key:1}]`
  - `keys follow acquisition order`: `add('bazooka')` → 2, `add('hammer')` → 3, `idForKey(3) === 'hammer'`
  - `keyFor unknown returns null`: `keyFor('katana') === null`, `idForKey(7) === null`
  - `draw never returns owned or base`: 무작위 rng로 500번 추첨해서 `knife`와 이미 가진 무기가 나오지 않음
  - `legendary gated`: `drawSupply(inv, false, () => 0.9999)`가 `'homing'`이 아님. 나머지를 모두 가진 상태에서 `legendaryOk=false`면 null, true면 `'homing'`
  - `all owned returns null`: 9종을 모두 가지면 `allOwned === true`, `drawSupply(...) === null`
  - `legendaryAllowed`: `{timed:false, wavesCleared:3}` → false, `4` → true. `{timed:true, supplyIndex:1}` → false, `2` → true
  - `SupplyTimer`: `update(14.9)` → 0, `update(0.2)` → 1, `update(30)` → 2
- [ ] **Step 2:** `npm test` → FAIL (모듈 없음)
- [ ] **Step 3:** `src/inventory.js` 구현
- [ ] **Step 4:** `npm test` → PASS

---

### Task 3: 무기 순수 로직

**Files:**
- Create: `src/arsenal/logic.js`, `tests/arsenal-logic.test.js`

**Interfaces:**
- Produces:
  - `class Cooldown { constructor({ mag, reload }); canFire(): boolean; fire(): void /* 탄 1 소모, 0이 되면 자동 재장전 시작 */; update(dt): void; get ammo(): number; get reloading(): boolean; get progress(): number /* 재장전 진행 0~1, 재장전 중이 아니면 1 */; reset(): void }`
  - `class Fuel { constructor({ max, refill }); use(dt): boolean /* 쓸 수 있으면 dt만큼 소모하고 true */; update(dt, using: boolean): void /* 쓰지 않을 때만 충전 */; get ratio(): number; reset(): void }` — 연료가 0이 되면 0.5초 분량 이상 다시 찰 때까지 `use()`가 false *(작성자 판단: 0 근처에서 켜졌다 꺼지는 깜빡임 방지)*
  - `bowPower(dragPx: number, heldSec: number, def): number` → `min(1, dragPx / def.fullDrawPx, heldSec / def.drawTime)`. `bowSpeed(power, def)` → `def.speedMin + (def.speedMax - def.speedMin) * power`
  - `pickTargets(cands: {id, pos:{x,y,z}, dead?: boolean}[], from: {x,y,z}, n: number, exclude = new Set()): id[]` — 3D 거리 오름차순, dead와 exclude 제외
  - `revolverPick(screens: {id, x, y, pr, depth}[], cx, cy, margin): id|null` — `hypot(x-cx, y-cy) < pr + margin`인 것 중 depth가 가장 작은 것
  - `shotgunHits(screens: {id, x, y, pr, inRange: boolean}[], cx, cy, spreadPx): id[]` — inRange이고 `hypot(...) < spreadPx + pr`
  - `resolveBlast(center: {x,y,z}, radius, items: {id, kind: 'fruit'|'bomb'|'monster', pos, r}[]): { fruits: id[], bombs: id[], monsters: id[] }` — 중심 거리 `< radius + r`

- [ ] **Step 1: 실패하는 테스트 작성** — `tests/arsenal-logic.test.js`
  - `cooldown fires mag then reloads`: `{mag:6, reload:1.5}`로 6번 fire → `ammo 0`, `reloading`, `canFire()` false. `update(1.4)` → 아직 false. `update(0.2)` → `ammo 6`
  - `cooldown keeps reloading while holstered`: 이 클래스는 들고 있는지 모른다. 이 테스트는 `update`만 호출해도 재장전이 끝남을 확인한다 (main이 모든 보유 무기의 update를 매 프레임 부른다는 계약)
  - `fuel drains and locks until half second refilled`: `{max:3, refill:1}`, `use(3)` → true, `use(0.1)` → false, `update(0.4,false)` 후 `use(0.01)` false, `update(0.2,false)` 후 true
  - `bowPower`: def `{fullDrawPx:150, drawTime:0.6}`에서 `(300, 1)` → 1, `(75, 1)` → 0.5, `(300, 0.3)` → 0.5
  - `pickTargets excludes taken and dead`: 거리 1·2·3·4인 대상 중 2는 dead, 1은 exclude → n=2 결과 `[3, 4]`
  - `revolverPick picks front-most overlapping`: 겹치는 두 원의 depth 5와 3 → depth 3인 id. 아무것도 안 겹치면 null
  - `shotgunHits ignores out-of-range`: 원 안 2개 중 하나는 `inRange:false` → 1개만
  - `resolveBlast reports bombs once`: 반경 안에 bomb 2개, fruit 1개, monster 1개(반경 밖) → `bombs.length === 2`, `monsters` 빈 배열. *(벌칙을 한 번만 적용하는 것은 Task 7에서 `bombs.length > 0` 한 번 검사로 처리)*
- [ ] **Step 2:** `npm test` → FAIL
- [ ] **Step 3:** `src/arsenal/logic.js` 구현
- [ ] **Step 4:** `npm test` → PASS

---

### Task 4: behavior 구조 + 근접 무기(slash) + 뷰모델 9종

이 Task가 끝나면 게임이 다시 실행되어야 한다. 식칼, 카타나, 뿅망치는 기존처럼 그어서 쓰고, 나머지 무기는 모델만 보이면 된다.

**Files:**
- Create: `src/arsenal/index.js`, `src/arsenal/melee.js`
- Modify: `src/main.js`, `src/weapons.js`

**Interfaces:**
- Consumes: `Inventory`(Task 2), `weaponById`(Task 1)
- Produces:
  - `main.js`가 만드는 `ctx`: `{ G, scene, camera, fx, rig, project(pos, r?) => {x, y, pr} | null, depthOf(pos) => number, inRange(z) => boolean, sliceFarZ() => number, flying() => Projectile[] /* state==='flying' && !dead */, monsters() => Monster[], hitProjectile(pr, how, info) => void, hitMonster(m, dmg, pos) => void, openGroup(x, y) => Group, closeGroup(group) => void }`
  - `hitProjectile(pr, how: 'slice'|'shot'|'blast'|'squash', info: { dx?, dy?, screen: {x, y, pr}, group?: Group, def: WeaponDef })` — spec §7 표 그대로. 포탄이면 모든 how에서 기존 폭탄 벌칙. `slice`는 기존 `slice()` 동작(반격 포함, 단 반격은 `def.behavior === 'slash' && !def.squash`일 때만). `shot`은 무작위 절단면 + 1점 + 크리티컬. `blast`는 조각 없이 `fx.burst` + 1점. `squash`는 0점, 과일을 납작하게(y 스케일 0.3) 한 뒤 과즙, `def.bounceChance` 확률로 과일 전체를 던진 기사에게 날려 기존 `counterHit` 처리.
  - `Group = { count: number, lx, ly }`. `closeGroup`은 `count >= 3`이면 콤보 점수 `Math.round(count * (def.comboMult ?? 1))`. 크리티컬도 `def.crit ?? 0.1`, `def.critBonus ?? 10`을 기본값으로 쓴다를 준다. 기존 `stroke`/`finishCombo`를 Group으로 바꾼다.
  - `hitMonster(m, dmg, pos)`: `m.hit(dmg)`. 보스일 때만 +5점과 팝업, 쓰러지면 `waveClear('BOSS 격파!')`. 일반 기사는 점수 없음 (U6).
  - `createBehavior(def, ctx) => Behavior`. `Behavior = { def, onDown(x, y), onMove(x, y), onUp(x, y), cancel(), update(dt, active: boolean), hud(): { ammo?: number, mag?: number, reload01?: number, fuel01?: number }, cursor: 'default'|'crosshair', drawAmount?: () => number }`
  - `main.js`는 `Map<id, Behavior>`를 보유 무기마다 하나씩 만들고, 매 프레임 **모든** behavior의 `update(simDt, id === 현재 무기)`를 부른다. 무기를 바꿀 때 이전 behavior의 `cancel()`을 부른다.
  - `rig.setWeapon(def)`: `BUILDERS`에 9종 추가. `rig.update(dt, inp)`의 inp에 `pose: 'stroke'|'aim'`, `force: boolean`(전기톱: 속도 조건 없이 커서 추종), `draw: number`(활 0~1), `reload01: number`를 추가한다. `rig.onFire()`는 반동을 준다.

- [ ] **Step 1:** `src/weapons.js`: 르네상스 빌더 5종을 지우고 9종의 절차적 메시 빌더를 만든다(식칼, 카타나, 뿅망치, 전기톱, 장궁, 리볼버, 샷건, 바주카, 미사일 발사기). `pose: 'aim'`일 때 손은 화면 오른쪽 아래에 고정하고 총구 방향만 커서 광선을 향하게 한다. `onFire()`는 뒤로 밀리는 반동과 총구 섬광(0.06초), `reload01 < 1`이면 무기를 내렸다가 올린다. `draw`는 활시위 위치에 반영한다. 쌍수(`dual`) 코드는 남겨 둔다.
- [ ] **Step 2:** `src/arsenal/melee.js`에 `slash`를 구현한다. 기존 `processSlicing`의 선분-원 판정, `minSwipeSpeed` 조건, "아직 멀어요" 피드백, 칼 궤적을 옮기고, 맞히면 `ctx.hitProjectile(pr, def.squash ? 'squash' : 'slice', ...)`. Group은 누를 때 열고, 뗄 때나 `comboWindow`가 지나면 닫는다.
- [ ] **Step 3:** `src/arsenal/index.js`에 `createBehavior`를 만든다. 아직 없는 behavior는 아무것도 하지 않는 stub으로 둔다.
- [ ] **Step 4:** `src/main.js`: `ctx`, `hitProjectile`, `hitMonster`를 만들고, 포인터 이벤트는 현재 behavior로 넘긴다. `G.inventory = new Inventory()`를 만든다. 무기 바는 `inventory.list()`로 다시 그리는 `renderWeaponbar()`로 바꾼다. 숫자 키는 `inventory.idForKey(+e.key)`가 있을 때만 무기를 바꾼다. 원거리 무기(`reach` 필드 없음)일 때는 `world.setReach(0)`으로 둔다. 디버그 훅에 `grant(id)`(인벤토리 추가 + 무기 바 갱신)와 `inventory`를 추가한다.
- [ ] **Step 5: 브라우저 확인** — `preview_start`로 dev 서버를 열고 Classic을 시작한다. 콘솔 에러가 없어야 한다. 식칼로 과일을 베면 +1점, 위로 베기 반격이 동작해야 한다. `__game.grant('katana')`, `__game.grant('hammer')` 후 무기 바에 `2 카타나`, `3 뿅망치`가 나타나야 한다. 뿅망치로 친 과일은 0점이어야 한다. `__game.grant('revolver')`를 하고 `4`를 누르면 리볼버 모델이 조준 자세로 보여야 한다. 드래그 중에 무기를 바꿔도 칼 궤적이 남지 않아야 한다.
- [ ] **Step 6:** 체크포인트 — `npm test`, `npm run build` 통과

---

### Task 5: 전기톱(saw)

**Files:**
- Modify: `src/arsenal/melee.js`, `src/arsenal/index.js`

**Interfaces:**
- Consumes: `Fuel`(Task 3), `ctx`(Task 4)

- [ ] **Step 1:** `saw` 구현. 누르고 있고 `fuel.use(dt)`가 true인 동안, 매 프레임 커서 원(반지름 `CONFIG.baseHitMargin * def.hitScale`)과 과일의 화면 원이 겹치고 `inRange`이면 `hitProjectile(pr, 'slice', {dx: 이번 프레임 이동량 또는 (1,0)})`. 속도 조건은 없다. 사정거리 밖이면 "아직 멀어요". `update(dt, active)`는 `fuel.update(dt, using)`. `hud()`는 `{ fuel01: fuel.ratio }`. rig에 `force: true`를 넘겨서 손이 커서를 따라가게 한다.
- [ ] **Step 2: 브라우저 확인** — `grant('chainsaw')` 후 전기톱으로 바꾸고 누른 채 가만히 과일에 대고 있으면 베여야 한다. 3초 이상 누르면 멈추고 무기 바의 연료 게이지가 0이 된 뒤 다시 차야 한다.
- [ ] **Step 3:** 체크포인트

---

### Task 6: 총(gun)과 활(bow) + 조준점 + 탄약 표시

**Files:**
- Create: `src/arsenal/ranged.js`
- Modify: `src/arsenal/index.js`, `src/main.js`, `index.html`, `src/style.css`

**Interfaces:**
- Consumes: `Cooldown`, `bowPower`, `bowSpeed`, `revolverPick`, `shotgunHits`(Task 3), `ctx`(Task 4)
- Produces: 플레이어 투사체 공용 목록 `ctx.shots: Shot[]`과 `stepShots(dt)`(index.js). `Shot = { kind: 'arrow'|'rocket'|'missile', obj: THREE.Object3D, vel: THREE.Vector3, life: number, dead: boolean, ... }`. main은 `clearEntities()`에서 이 목록을 비운다.

- [ ] **Step 1:** `gun` 구현. `onDown`에서 `cooldown.canFire()`일 때만 발사한다. 리볼버(`spreadPx` 없음)는 `revolverPick(..., CONFIG.baseHitMargin)` → `hitProjectile(pr, 'shot')`. 샷건은 `shotgunHits` → 맞은 것 모두 `'shot'`, 같은 Group. 발사 뒤 `closeGroup`. `rig.onFire()`. 비행 중인 과일만 대상이다(기사 손에 든 과일은 `flying()`에 없으므로 자동 제외). 기사는 맞히지 않는다.
- [ ] **Step 2:** `bow` 구현. `onDown`으로 시작 좌표를 기록하고, `onMove`로 당긴 거리(아래 방향 성분 + 전체 거리 중 큰 값)를 기록한다. `onUp`에서 `bowPower`를 계산하고, `minPower` 미만이면 헛발("힘이 부족해요" 팝업)로 처리한다. 그 이상이면 **누른 시작 지점** 방향의 카메라 광선으로 화살을 발사한다 *(spec §6은 "커서 방향"이라고 썼지만, 아래로 당기면 놓는 순간의 커서가 조준점보다 아래에 있게 되므로 새총처럼 시작 지점을 조준점으로 삼는다)*. 화살은 `bowSpeed`로 날아가고, 중력은 `CONFIG.throwGravity`를 쓴다. 매 프레임 과일과 포탄은 구 충돌(거리 < r + 0.1)로 판정하고, 맞으면 `'shot'`을 주고 **관통**해서 계속 날아간다. 기사는 `bodyWorldPos()` 기준 거리 < `0.8 * def.scale`이면 `hitMonster(m, def.bossDmg)` 후 화살이 사라진다. 바닥에 닿거나 z < `CONFIG.monsterZ - 5`이면 사라진다. 화살 하나가 하나의 Group이다. `drawAmount()`를 rig와 HUD에 넘긴다.
- [ ] **Step 3:** HUD: `#crosshair` 요소를 추가하고, 현재 behavior의 `cursor === 'crosshair'`일 때 커서 위치에 표시하면서 캔버스의 기본 커서를 숨긴다. `reload01 < 1`이면 조준점 둘레에 원형 게이지(`conic-gradient`)를 그린다. 무기 바 버튼에는 `hud()`를 매 프레임 반영해서 탄을 점으로(●○), 재장전·대기·연료는 막대로 표시한다. 활을 당기는 동안에는 `fx2d` 캔버스에 시작점에서 커서까지 선을 그린다.
- [ ] **Step 4: 브라우저 확인** — 리볼버 6발을 쏘면 재장전 게이지가 돌고 1.5초 뒤 다시 쏠 수 있어야 한다. 겹친 과일 두 개 중 앞쪽 것만 맞아야 한다. 샷건은 베기 구간 밖 과일을 맞히지 못해야 한다. 활은 짧게 당기면 헛발, 끝까지 당기면 일직선 과일 여러 개를 관통해야 한다. 일반 기사를 맞히면 비틀거리기만 하고 점수가 오르지 않아야 한다. `__game.startWave(5)`로 보스를 불러서 맞히면 보스 체력이 1 줄고 +5점이어야 한다. 재장전 중에 무기를 바꿨다가 돌아와도 재장전이 끝나 있어야 한다. 일시정지 중에는 재장전 게이지가 멈춰야 한다.
- [ ] **Step 5:** 체크포인트

---

### Task 7: 바주카(launcher)와 유도 미사일(homing)

**Files:**
- Create: `src/arsenal/explosive.js`
- Modify: `src/arsenal/index.js`, `src/main.js`(폭탄 벌칙을 `bombPenalty(pos, screen)` 함수로 분리)

**Interfaces:**
- Consumes: `Cooldown`, `resolveBlast`, `pickTargets`(Task 3), `ctx.shots`(Task 6)
- Produces: `ctx.bombPenalty(pos, screen)` — 기존 `slice()`의 폭탄 분기를 그대로 옮긴 함수. 폭발에 포탄이 몇 개 있든 **한 번만** 부른다. 휘말린 포탄은 모두 제거한다.

- [ ] **Step 1:** `launcher` 구현. 클릭 지점의 카메라 광선 방향으로 `def.speed`(70m/s) 포탄을 발사한다. 과일, 포탄, 기사와 닿거나 바닥에 닿거나 `def.fuse`(0.35초)가 지나면 폭발한다. 폭발은 `resolveBlast(center, def.radius, items)`로 판정한다. 과일은 `'blast'`(같은 Group), 포탄이 1개 이상이면 `bombPenalty` 1회, 기사는 `hitMonster(m, def.bossDmg)`. 연출은 `fx.explosion(center)`와 화면 흔들림을 쓴다.
- [ ] **Step 2:** `homing` 구현. 클릭하면 `def.count`(4)발을 0.08초 간격으로 발사한다. 발사 순간 `pickTargets(flying(), camera.position, 4)`로 대상을 하나씩 배정하고, 이미 배정된 대상은 exclude한다. 매 프레임 대상 쪽으로 방향을 회전(초당 최대 6rad)하며 `def.speed`로 비행한다. 대상이 dead가 되면 즉시 다시 고른다(다른 미사일이 맡은 대상은 exclude). 고를 대상이 없으면 직진하다가 `def.idleLife`(1.5초) 뒤 사라진다. 닿으면 과일은 `'blast'`(미사일마다 Group), 포탄은 `bombPenalty`. 기사는 대상에 넣지 않는다.
- [ ] **Step 3: 브라우저 확인** — Arcade에서 `grant('bazooka')` 후 과일 무리 사이에 쏘면 여러 개가 터지고 콤보가 떠야 한다. 포탄 두 개를 함께 터뜨려도 −10은 한 번만 나와야 한다. Classic에서 같은 상황이면 게임 오버여야 한다. 보스를 폭발 범위에 넣으면 체력이 2 줄어야 한다. 미사일 4발이 가까운 과일부터 하나씩 쫓아가야 하고, 대상이 먼저 베어지면 다른 대상으로 방향을 바꿔야 한다. 미사일이 날아가는 중에 게임 오버 → 다시 하기를 누르면 화면에 미사일이 남아 있지 않아야 한다.
- [ ] **Step 4:** 체크포인트

---

### Task 8: 보급 연결과 연출

**Files:**
- Create: `src/supply.js`
- Modify: `src/main.js`, `index.html`, `src/style.css`
- Test: `tests/inventory.test.js`(Task 2에서 만든 파일에 추가)

**Interfaces:**
- Consumes: `Inventory`, `drawSupply`, `legendaryAllowed`, `SupplyTimer`(Task 2), `RARITY`, `SUPPLY`(Task 1)
- Produces: `showSupplyCard(def, key)` / `showAllOwned(bonus)` (supply.js, DOM만 다룸). `main.js`의 `giveSupply()`

- [ ] **Step 1: 실패하는 테스트 추가** — `supply sequence fills inventory then stops`: rng를 고정해서 `drawSupply` + `add`를 8번 반복하면 `allOwned`가 되고, 9번째는 null
- [ ] **Step 2:** `npm test` → FAIL이면 Task 2 구현을 고친다. 이미 PASS면 그대로 둔다.
- [ ] **Step 3:** `main.js`에 `giveSupply()` 구현: `legendaryAllowed({ timed: !!G.mode.time, wavesCleared: G.wave, supplyIndex: G.supplyCount })` → `drawSupply`. 결과가 있으면 `inventory.add`, 해당 무기의 behavior 생성, `renderWeaponbar()`, 새 버튼에 `.new` 클래스(4초 동안 반짝임), `showSupplyCard(def, key)`. 결과가 없으면 `G.score += SUPPLY.allOwnedBonus`와 `showAllOwned(50)`. `G.supplyCount++`. **자동으로 장착하지 않는다.**
- [ ] **Step 4:** 연결: Classic은 `waveClear()` 끝에서 `giveSupply()`를 부른다. 시간제 모드는 `updateGame()`에서 `G.supplyTimer.update(dt)`가 돌려준 수만큼 `giveSupply()`를 부르고, `waveClear()`에서는 부르지 않는다. `startGame()`에서 `inventory.reset()`, `supplyTimer.reset()`, `supplyCount = 0`, behavior 맵을 식칼만 남기고 다시 만든 뒤 식칼을 장착한다.
- [ ] **Step 5:** `src/supply.js`와 CSS: 화면 위 가운데에서 상자가 떨어지고(0.4초), 열리면서 카드가 `SUPPLY.cardSec`(1.5초) 동안 보인다. 카드에는 "새 무기!", 이름, 희귀도 이름(RARITY 색), 장점, 단점, `[키] 키로 장착`을 표시한다. `pointer-events: none`으로 입력을 막지 않는다. 메뉴의 도움말 문구는 "1~5 무기 교체" 대신 "웨이브를 깨면 무기 보급 · 숫자 키로 교체"로 바꾼다.
- [ ] **Step 6: 브라우저 확인** — Classic에서 웨이브 1을 클리어하면 카드가 뜨고 무기 바에 `2`번 무기가 반짝여야 한다. 장착은 바뀌지 않아야 한다. `__game.startWave(4)`부터 클리어하면 유도 미사일이 나올 수 있어야 한다(콘솔에서 `drawSupply` 결과로 확인). Arcade에서는 15·30·45초에 보급이 와야 하고, 일시정지 중에는 타이머가 멈춰야 한다. 9종을 모두 `grant`한 뒤 웨이브를 클리어하면 "+50" 보너스가 떠야 한다. 다시 하기를 누르면 식칼만 남아야 한다.
- [ ] **Step 7:** 체크포인트

---

### Task 9: 문서 갱신 + 전체 확인

**Files:**
- Modify: `../SPEC.md`(D 표에 무기 개편 결정 추가, 4장 무기 표를 9종으로 교체, 3장 조작 표, 8-1 현황에 v0.5 줄 추가, 상단 버전을 0.5로), `README.md`(조작 표, 구조 표에 `arsenal/`·`inventory.js`·`supply.js` 추가, 제목 v0.5), `index.html`(부제의 버전 표기 v0.5)

- [ ] **Step 1:** 위 문서를 spec §5·§6·§8 내용으로 갱신한다.
- [ ] **Step 2: 전체 확인** — 세 모드를 각각 1판씩 처음부터 끝까지 플레이한다(`__game.step`으로 빨리 감기 가능). 콘솔 에러가 없는지, 무기 9종이 모두 장착되고 발사되는지 확인하고, 스크린샷을 남긴다.
- [ ] **Step 3:** 체크포인트 — `npm test`, `npm run build` 통과
