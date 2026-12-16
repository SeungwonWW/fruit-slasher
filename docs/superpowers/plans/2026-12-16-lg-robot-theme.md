# LG 사이언스파크 + LG 로봇 테마 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 기사 4종과 중세 전쟁터를 LG 로봇 4종과 LG전자 사이언스파크 광장으로 바꾼다. 게임 규칙은 그대로 둔다.

**Architecture:** 로봇 외형은 `src/robots/`의 빌더 함수(모델별 1개)가 만들고, 모두 같은 **부품 객체(Parts)**를 돌려준다. `monsters.js`의 `Monster`는 상태 머신과 공개 API를 그대로 두고, 외형 생성은 빌더에 맡기며, 표정은 순수 함수 `expressionFor()`로 고른다. 배경은 `world.js`의 `createWorld()`를 다시 쓰되 반환 인터페이스와 판정 관련 요소는 유지한다.

**Tech Stack:** JavaScript(ES 모듈), three ^0.187, Vite ^8, vitest

**Spec:** `docs/superpowers/specs/2026-12-16-lg-robot-theme-design.md` (§ 번호는 이 문서 기준). 참고 이미지: `docs/superpowers/specs/assets/2026-12-16-lg-robot-theme/` — 외형 작업 전에 반드시 열어 본다.

## Global Constraints
- 모든 경로는 `prototype/` 기준이다. 명령도 `prototype/`에서 실행한다.
- 이 폴더는 git 저장소가 아니다. 각 Task의 마지막 단계는 커밋 대신 **체크포인트**(`npm test`와 `npm run build` 통과)로 한다. 시작 전에 `src/`, `index.html`, `README.md`, `../SPEC.md`를 `../.superpowers/sdd/2026-12-16-lg-robot-theme/baseline/`에 복사해 되돌리기 수단으로 둔다.
- 런타임 의존성 추가 금지. 외부 파일 다운로드 금지(폰트 포함, spec §8-1).
- 게임 규칙·밸런스 변경 금지: `MONSTER_TYPES`의 `scale`, `windup`, `pattern`, `boss`, 그리고 `PATTERNS`, `waveParams`, `lineupFor`, 무기 설정은 바꾸지 않는다 (spec C3).
- `Monster`의 공개 API는 그대로 유지한다: `constructor(scene, typeId, def, x, opts)`, `canThrow`, `busy`, `alive`, `removed`, `hp`, `maxHp`, `def`, `bodyWorldPos()`, `say()`, `setEmissive()`, `startThrow()`, `cancelThrow()`, `hit()`, `die()`, `exit()`, `update(dt, time)`, `remove()`.
- `createWorld(scene)`은 `{ setReach, update }`를 돌려준다. `CONFIG.platformY`, `CONFIG.monsterZ`, 베기 구간 가이드, 사정거리 게이트의 위치·크기는 바꾸지 않는다 (spec §8).
- 순수 로직 모듈(`src/robots/expression.js`)은 `three`를 import하지 않는다.
- 화면 문구는 한국어. 버전 표기는 v0.7.
- 브라우저 확인은 `.claude/launch.json`의 dev 서버(preview_start)와 `window.__game` 디버그 훅(`startWave(n)`, `step(n)`, `G.monsters`, `renderer`)으로 한다.

## Review Focus
1. **여러 웨이브를 지나도 메모리가 늘지 않아야 한다.** 로봇은 기사보다 부품이 많고 웨이브마다 새로 만든다. 지금 `remove()`는 지오메트리를 해제하지 않는다. → Task 2 Step 6: `remove()`가 자기 지오메트리와 인스턴스 전용 재질을 해제하고, 공유 재질·캐시 텍스처는 해제하지 않는다. 브라우저에서 `startWave` 10회 후 `renderer.info.memory.geometries` 증가가 한 웨이브 분량 이내인지 확인.
2. **반격 과일과 화살·바주카가 로봇 몸에 맞는 위치**: 판정 구 중심은 `body` 월드 위치(spec §5). 막내처럼 작은 로봇에서 `body`가 머리 위 허공에 있으면 반격이 빗나가 보인다. → Task 2·3 브라우저 확인: 각 로봇의 `bodyWorldPos()`를 화면에 투영해 몸통 안에 있는지 확인.
3. **폭탄을 든 로봇**: 몸체 빨간 점멸(`setEmissive`)과 화면 `panic` 표정이 동시에 나오고, 던진 뒤 둘 다 원래대로 돌아와야 한다. 화면 재질은 `flashMats`에 넣지 않는다. → Task 1 테스트 `windup with bomb is panic`, Task 2 브라우저 확인.
4. **과일 가독성**: 플레이어 시점에서 과일 비행 경로 뒤에 빨간 "Life's Good" 글자나 흰 받침대가 겹치지 않아야 한다(spec §2 실패 조건). → Task 4 브라우저 확인: 1웨이브 중 스크린샷으로 과일 경로 뒤 배경 확인.
5. **메뉴 배경(attract)과 재시작**: 메뉴 화면에도 로봇이 서 있고, 로봇이 쓰러지는(dying) 중이나 퇴장(exit) 중에 다시 하기·메뉴로 가도 에러 없이 정리된다. → Task 3 브라우저 확인.

---

## 파일 구조
| 파일 | 책임 |
|---|---|
| `src/config.js` (수정) | `MONSTER_TYPES`의 `name`, `color`, `look` (로봇용 옵션) |
| `src/robots/expression.js` (신규, 순수) | `EXPRESSIONS`, `ROBOT_MODELS`, `expressionFor(snapshot)` |
| `src/robots/materials.js` (신규) | 공유 재질 `RMAT`, `shellMat()`, `accentMat(color)` |
| `src/robots/face.js` (신규) | 얼굴 화면 메시 + 표정 텍스처 캐시 + 눈 움직임·노이즈 |
| `src/robots/mini.js` (신규) | `buildMini(s, look)` — 막내 홈봇 / 정찰 막내 |
| `src/robots/cloid.js` (신규) | `buildCloid(s, look)` — 클로이 선배 |
| `src/robots/humanoid.js` (신규) | `buildHumanoid(s, look)` — 대장 휴머노이드 |
| `src/robots/index.js` (신규) | `buildRobot(model, s, look)` 디스패치 |
| `src/monsters.js` (수정) | 기사 생성 코드 삭제, 빌더 사용, 공통 부품(alert·bubble·stars·백기), 표정 연결, `LINES`, 지오메트리 해제 |
| `src/world.js` (수정) | 사이언스파크 배경 |
| `index.html`, `src/main.js` (수정) | 화면 문구 '기사' → '로봇', v0.7 |
| `tests/robots.test.js` (신규) | `expressionFor`, 로봇 설정 |
| `README.md`, `../SPEC.md` (수정) | 문서 갱신 |

### Parts 계약 (모든 빌더의 반환값, spec §7)
```js
/** @typedef {Object} Parts
 * @property {THREE.Group} root     전체. root 원점 = 발바닥 중앙
 * @property {THREE.Group} body     원점 = 몸통의 보이는 중심 (판정·반격 목표)
 * @property {THREE.Group} head
 * @property {THREE.Group} helmet   stagger 때 튀어 오르는 그룹 (머리 전체 / 손잡이 아치 / 안테나)
 * @property {{pivot: THREE.Group, anchor: THREE.Group}} armR  어깨 피벗 rotation.x: 0 아래, 2.4 뒤, 4.4 앞, π 위
 * @property {{pivot: THREE.Group, anchor: THREE.Group}} armL
 * @property {Face} face
 * @property {THREE.Material[]} flashMats  인스턴스 전용 재질(몸체 shell, 포인트 색). 화면 제외
 * @property {number} topY          로봇 머리 꼭대기 높이(root 기준, s 반영). alert·bubble·stars 배치 기준
 * @property {number} [panOffset]   과일을 손 앞쪽으로 띄우는 거리
 * @property {(time:number, phase:number, state:string) => void} idle   모델별 상시 동작(통통, 굴러다님, 안테나 흔들림)
 * @property {(dt:number, t:number) => void} dying                       모델별 격파 연출(상하체 분리 등). 공통 회전·하강은 Monster가 함
 * @property {(dt:number, t:number) => void} [exiting]                   모델별 퇴장 연출(클로이 뒤로 굴러감)
 */
```

---

### Task 1: 로봇 설정 + 표정 선택 로직

**Files:**
- Modify: `src/config.js`
- Create: `src/robots/expression.js`, `tests/robots.test.js`

**Interfaces:**
- Produces:
  - `EXPRESSIONS = ['normal','aim','panic','hit','blink','surrender','dead']`
  - `ROBOT_MODELS = ['humanoid','cloid','mini']`
  - `expressionFor({ state: string, hasBomb: boolean, blinkT: number }) => string` (EXPRESSIONS 중 하나)
  - `MONSTER_TYPES[*].look.model` ∈ `ROBOT_MODELS`; `look.variant` (sniper만 `'scout'`); `look.eyeColor` (CSS 색 문자열); `look.accent` (숫자 색); lobber만 `look.blinkOnThrow: true`

- [ ] **Step 1: 실패하는 테스트 작성** — `tests/robots.test.js`

```js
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
  expect(e('windup', true)).toBe('panic');      // windup with bomb is panic
  expect(e('windup')).toBe('aim');
  expect(e('swing')).toBe('aim');
  expect(e('idle', false, 0.2)).toBe('blink');
  expect(e('idle')).toBe('normal');
  expect(e('enter')).toBe('normal');
  expect(e('recover')).toBe('normal');
  for (const s of ['enter','idle','windup','swing','recover','stagger','dying','exit']) expect(EXPRESSIONS).toContain(e(s));
});
```

- [ ] **Step 2: 실패 확인** — `npm test` → `robots.test.js` FAIL (모듈 없음 / `look.model` undefined)
- [ ] **Step 3: `src/robots/expression.js` 구현** — 우선순위: `dying`→dead, `exit`→surrender, `stagger`→hit, `windup`&&hasBomb→panic, `windup`|`swing`→aim, `blinkT > 0`→blink, 그 외 normal.
- [ ] **Step 4: `config.js` 수정** — `name`은 spec §5(대장 휴머노이드, 클로이 선배, 막내 홈봇, 정찰 막내). `color`는 포인트 색으로 재사용: lobber `0x3f8a3a`, sniper `0x8a4fd0`, sprayer `0x46c3f0`, boss `0xd0202e`. `look`은 기사용 키(torsoR, belly, plume, horse, beret, cape, chefHat, apron, pan, crossbow, helmetScale, visorSlam)를 모두 지우고 `model`, `variant`, `eyeColor`(boss `'#ff4a4a'`, sprayer `'#7fe3ff'`, lobber `'#ffffff'`, sniper `'#ff7ac8'`), `accent`(= color), `blinkOnThrow`만 둔다. 주석 '기사' → '로봇'.
- [ ] **Step 5: 통과 확인** — `npm test` → 전체 PASS
- [ ] **Step 6: 체크포인트** — `npm run build` 성공. (이 시점에서 `monsters.js`는 아직 기사 키를 읽으므로 화면은 깨질 수 있다. Task 2에서 고친다.)

---

### Task 2: 로봇 공통 기반 + 막내 홈봇 / 정찰 막내

**Files:**
- Create: `src/robots/materials.js`, `src/robots/face.js`, `src/robots/mini.js`, `src/robots/index.js`
- Modify: `src/monsters.js`

**Interfaces:**
- Consumes: `expressionFor`, `MONSTER_TYPES[*].look` (Task 1)
- Produces:
  - `RMAT: { joint, glass, black, sensor }` (공유, 해제하지 않음), `shellMat(): MeshStandardMaterial` (인스턴스용 흰 몸체, `0xf2efea`, roughness 0.35), `accentMat(color: number): MeshStandardMaterial` (인스턴스용)
  - `createFace({ model: string, eyeColor: string, w: number, h: number }) => Face`, `Face = { mesh: THREE.Mesh, set(expr: string): void, update(dt: number, time: number): void, dispose(): void }`. 텍스처 캐시 키 `${model}:${eyeColor}:${expr}`. 화면 재질은 `MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.1, emissive: 0xffffff, emissiveMap })` 인스턴스 전용(텍스처는 공유). `normal`일 때 3~5초마다 0.12초 자연 깜빡임. 눈알 굴리기(기존 `pupils`)는 텍스처를 공유하므로 `map.offset`을 건드리지 않고, 화면 메시의 `position.x`를 ±0.01·s 천천히 흔드는 것으로 대신한다. `dead`는 0.5초 동안 노이즈 텍스처(캐시 1장)를 깜빡이다가 꺼진 화면(검정).
  - `buildMini(s: number, look: object) => Parts` — `look.variant === 'scout'`이면 정찰 막내.
  - `buildRobot(model: string, s: number, look: object) => Parts` — Task 2에서는 `mini`만 구현하고, `cloid`·`humanoid`는 임시로 `buildMini`를 호출한다(Task 3에서 교체).

- [ ] **Step 1: 시작 전 baseline 복사** (Global Constraints 참고) 후 참고 이미지 4장을 연다.
- [ ] **Step 2: `materials.js`, `face.js` 작성** — 표정별 눈 모양은 spec §6-5 표. 모델별 눈 기본형: mini = 흰 링 2개 + 오른쪽 아래 청록 점, cloid = 가로 타원 2개, humanoid = `C C` 모양 호 2개. 캔버스 256×128.
- [ ] **Step 3: `mini.js` 작성** — spec §6-3·§6-4. 보이는 키(scale 1 기준): 막내 ≈ 1.4m(땅딸막한 몸통 블록 + 짧은 다리 + 손잡이 아치), 정찰 막내 ≈ 1.6m(몸통 좁고 길게, 다리 길게, 긴 안테나, 한쪽 팔 발사관, 몸통 옆면·다리를 `accentMat`). 둘 다 작은 캡슐 팔 2개(spec §6-3, U3). `body` 원점 = 몸통 블록 중심. `helmet` = 손잡이 아치(막내) / 안테나(정찰). `idle`: 바퀴발로 통통(막내), 안테나 흔들림 + 끝 구 깜빡임(정찰). `dying`: 뒤로 넘어짐(`root` 기준이 아닌 내부 그룹 rotation.x).
- [ ] **Step 4: `monsters.js` 수정**
  - `build()`: `buildRobot(def.look.model, s, def.look)`의 Parts를 `this`에 옮긴다(`root`, `body`, `head`, `helmet`, `armR`, `armL`, `face`, `flashMats`, `panOffset`, `parts`). 기존 기사 생성 코드, `buildHorse`, `MAT`의 기사 전용 재질, `stripeTex`, `tabardMat`/`armorMat`를 삭제한다.
  - 공통 부품(백기, alert, bubble, stars)은 지금 코드를 그대로 쓰되 높이를 `parts.topY` 기준으로 계산한다.
  - `update()`: 면갑(`visor`, `visorHold`, `visorOpen`, `visorAngle`), 눈알(`pupils`), 깃털, 망토, 말 탈 코드를 삭제한다. idle 상태의 "왼손으로 면갑 밀어 올리기"도 삭제. 대신 `this.face.set(expressionFor({ state, hasBomb, blinkT: this.blinkT }))`, `this.face.update(dt, time)`, `this.parts.idle(time, this.phase, this.state)`, dying일 때 `this.parts.dying(dt, this.t)`, exit일 때 `this.parts.exiting?.(dt, this.t)`. `blinkT`는 `look.blinkOnThrow`이면 recover→idle 전환 때 0.35로 두고 dt만큼 줄인다. `helmet` 튀어 오르기·기절 별·말풍선·플래시는 유지.
  - `hasBomb`는 `cancelThrow()`와 swing 완료 후 `false`로 되돌린다(다음 표정 계산에 이전 폭탄이 남지 않게).
  - `def.color`는 `monsters.js` 밖에서 쓰이지 않는다(확인함). 빌더의 `accentMat(look.accent)`만 쓴다.
- [ ] **Step 5: 확인** — `npm test` PASS, `npm run build` 성공. 브라우저: 메뉴 화면과 `__game.startWave(1)`에서 막내 3대, `startWave(2)`에서 가운데 정찰 막내. 던지기 전 `aim`, 폭탄이면 몸체 빨간 점멸 + `panic`, 던진 뒤 막내 화면 깜빡임, 반격 맞으면 손잡이 아치가 튀고 `hit` + 별, 웨이브 전환 때 백기 + `surrender`. 각 로봇의 `bodyWorldPos()`를 `project()`해 몸통 안인지 확인(Review Focus 2). 콘솔 에러 0.
- [ ] **Step 6: 지오메트리 해제** — `remove()`에서 `root.traverse`로 메시의 `geometry.dispose()`, `flashMats`와 화면 재질 `dispose()`. `RMAT`와 캐시 텍스처는 해제하지 않는다. 브라우저: `startWave(1)`→`step(300)`를 10회 반복한 뒤 `renderer.info.memory.geometries`가 첫 회 이후 거의 일정한지(증가 ≤ 한 웨이브 로봇 지오메트리 수) 확인(Review Focus 1).
- [ ] **Step 7: 체크포인트** — `npm test`, `npm run build`

---

### Task 3: 클로이 선배 + 대장 휴머노이드

**Files:**
- Create: `src/robots/cloid.js`, `src/robots/humanoid.js`
- Modify: `src/robots/index.js`

**Interfaces:**
- Consumes: `RMAT`, `shellMat`, `accentMat`, `createFace` (Task 2), Parts 계약
- Produces: `buildCloid(s, look) => Parts`, `buildHumanoid(s, look) => Parts`; `buildRobot`이 두 모델을 실제 빌더로 연결

- [ ] **Step 1: `cloid.js`** — spec §6-2. 보이는 키 ≈ 1.9m(scale 1). 둥근 바퀴 베이스(앞면 작은 검은 패널, 둘레 하늘색 LED 띠 = `accentMat`) + 앞으로 기운 하체 캡슐 2개 + 상체(가슴 검은 세로 타원) + 둥근 헬멧과 화면 얼굴. 두 팔은 팔꿈치 관절 표현. `panOffset` ≈ 0.3·s(과일 3개를 손 앞에 올림). `helmet` = 머리 그룹. `idle`: 베이스가 x로 ±0.08·s 천천히 굴러다님(`root.position.x`는 Monster가 매 프레임 `baseX`로 덮어쓰므로 내부 그룹을 움직인다). `dying`: 상체가 앞으로 꺾이며 베이스가 반대로 굴러감. `exiting`: 베이스가 뒤(−z)로 굴러감.
- [ ] **Step 2: `humanoid.js`** — spec §6-1. 보이는 키 ≈ 2.4m(scale 1, boss scale 1.45 반영 전). 마디 팔다리(구 관절), 손(손바닥 박스 + 캡슐 3개), 가로 캡슐 헬멧 + 화면 얼굴, 흉부 가운데 검은 타원 카메라 + 빨간 링(`accentMat`), 옆구리 세로 통풍 그릴(어두운 줄무늬 캔버스 텍스처, 캐시), 짙은 회색 골반 + 원형 커버, 정강이 뒤 검은 지지대, 흰 신발. `idle`: 좌우 무게 이동(골반·다리). `dying`: 상체 그룹과 하체 그룹이 위아래로 분리(상체는 위·뒤로 튀고 하체는 주저앉음) + 화면은 `dead`.
- [ ] **Step 3: `index.js`** — 임시 연결 제거.
- [ ] **Step 4: 확인** — `npm test`, `npm run build`. 브라우저: `startWave(3)`과 `startWave(7)`에서 가운데 클로이(과일 3개 퍼 올려 던지기), `startWave(5)`에서 대장 + 양옆 막내·정찰 막내. 네 종이 플레이어 시점 스크린샷에서 실루엣으로 구별되는지(spec §2). 대장에게 반격을 HP만큼 맞혀 상하체 분리 연출과 `BOSS 격파!`. 대장이 쓰러지는 중에 Esc → 메뉴, 다시 하기, 퇴장 중 재시작에서 콘솔 에러 0(Review Focus 5). `bodyWorldPos()` 투영 확인(Review Focus 2). Task 2 Step 6 메모리 확인을 `startWave(5)`로 한 번 더.
- [ ] **Step 5: 체크포인트** — `npm test`, `npm run build`

---

### Task 4: 사이언스파크 배경

**Files:**
- Modify: `src/world.js`

**Interfaces:**
- Consumes: `CONFIG.platformY`, `CONFIG.monsterZ`, `CONFIG.zoneHalfWidth`, `CONFIG.sliceNear`, `CONFIG.sliceFar`
- Produces: `createWorld(scene) => { setReach(reach: number): void, update(t: number): void }` (변경 없음)

- [ ] **Step 1: 조명·하늘·안개** — 배경색과 안개를 하늘색 계열(예: `0xbfdcf2`, 안개 32~110 유지), 해는 흰빛(`0xffffff` 근처, 강도는 흰 로봇이 하얗게 날아가지 않게 조절), 반구광(하늘 하늘색 / 바닥 회색).
- [ ] **Step 2: 바닥** — 보도블록 캔버스 텍스처(회색 계열 직사각 블록 격자, repeat), 플레이어→로봇 방향 붉은(테라코타) 블록 띠 1줄은 x ≈ −4 근처(과일 경로 정중앙을 피함).
- [ ] **Step 3: 단상** — 기존 나무 단상과 같은 위치·크기의 흰 받침대(윗면 연회색) + 앞쪽(기존 개비온 자리) 낮은 화단과 짙은 녹색 관목.
- [ ] **Step 4: 양옆** — 기존 방책·횃불 자리에 소나무(굽은 줄기 + 납작한 잎 덩어리 여러 개 + 지지목 3개)와 가로등. 사이프러스 자리도 소나무. LG 레드(`0xc8102e` 근처) 세로 배너 2~4개를 가로등에 매달고 기존 깃발 펄럭임 로직 재사용.
- [ ] **Step 5: "Life's Good" 글자** — spec §8-1. 캔버스(굵은 세리프, 2줄)로 그린 텍스처를 `alphaTest`로 오린 평면 8장 정도를 z로 겹쳐 두께 표현(앞면 빨강, 뒤 장들은 짙은 빨강). 흰 받침대 위. 위치는 x ≈ +11, z ≈ `monsterZ − 4` 근처에서 시작해 Step 8 스크린샷으로 조정.
- [ ] **Step 6: 원경** — 기존 언덕·장창·성벽 도시·돔·종탑 삭제. 유리 외벽 오피스 동 3~5개(창 격자 캔버스 텍스처: 청록 유리 + 흰 가로 띠, metalness 약간), 한 동은 계단식 꼭대기. 천막·대포·포연·포탄 더미·건초·술통·성문 삭제, 벤치·화단·둥근 바위로 일부 대체.
- [ ] **Step 7: `update(t)`** — 횃불·포연 코드 삭제, 배너 펄럭임만 남김. 베기 구간 가이드·사정거리 게이트 코드는 그대로.
- [ ] **Step 8: 확인** — `npm run build`. 브라우저: 메뉴와 1웨이브 플레이어 시점 스크린샷. 과일 비행 경로 뒤에 빨간 글자·흰 받침대가 겹치지 않는지, 베기 구간 가이드·게이트가 밝은 바닥에서 보이는지(안 보이면 불투명도만 조절), 흰 로봇이 배경에 묻히지 않는지(Review Focus 4). 무기 3종(식칼, 장궁 `__game.grant('longbow')`, 바주카)으로 몇 초 플레이해 프레임 저하·콘솔 에러 없음.
- [ ] **Step 9: 체크포인트** — `npm test`, `npm run build`

---

### Task 5: 대사·문구·문서

**Files:**
- Modify: `src/monsters.js` (`LINES`), `index.html`, `src/main.js`, `README.md`, `../SPEC.md`

- [ ] **Step 1: `LINES`** — spec §6-7 문구로 교체 (throw / bomb / hit / exit / boss 다섯 키 유지).
- [ ] **Step 2: 화면 문구** — `index.html` 부제를 `로봇들이 던지는 과일을 베어라! — 프로토타입 v0.7`로. 화면에 나오는 다른 '기사' 문구가 있으면 '로봇'으로(`grep -n 기사 index.html src/*.js src/arsenal/*.js`). 주석은 `main.js`·`arsenal`의 '기사' → '로봇' 정도만.
- [ ] **Step 3: 문서** — `README.md`: 소개 문장(사이언스파크, LG 로봇), 파일 표에 `src/robots/` 추가, `monsters.js` 설명을 로봇 4종으로. `../SPEC.md`: 버전 0.7, 콘셉트, 결정 사항 표에 D11 행(이 설계 문서 링크), 6-1 표를 로봇 4종과 웃음 포인트(표정·화면 깜빡임·상하체 분리)로, 7장 비주얼·8장 에셋 계획을 배경·로봇 기준으로.
- [ ] **Step 4: 최종 확인** — `npm test` PASS, `npm run build` 성공. 브라우저: Classic·Arcade·Zen 각 1판 자동/수동 플레이, 콘솔 에러 0, 말풍선이 새 대사로 나오는지.
- [ ] **Step 5: 체크포인트** — `npm test`, `npm run build`
