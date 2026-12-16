# 단면(과육) 셰이더 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 잘린 과일 단면을 과일별 3D 절차적 무늬 셰이더로 그린다.

**Architecture:** 기존 뒷면(BackSide) 과육 메시를 유지하되 재질을 `onBeforeCompile`로 확장한 MeshStandardMaterial로 바꾼다. 프래그먼트에서 카메라 광선 × 절단 평면 교점을 과일 비주얼 로컬 좌표로 바꿔 무늬를 계산한다. 반쪽마다 uniform(`uPlane`, `uInvVisual`)을 `updateHalfPlane`에서 갱신한다.

**Tech Stack:** Three.js r187, Vite, vitest

**Spec:** `docs/superpowers/specs/2026-12-16-flesh-shader-design.md`

## Global Constraints
- 절단 방식(반쪽 2개 + 클리핑 평면), 판정·점수, 원거리 "터짐" 연출은 바꾸지 않는다.
- 외부 파일 다운로드 없음. 새 의존성 없음.
- 무늬 종류(`kind`)는 `melon | citrus | kiwi | pome | stone | coconut | pineapple | berry` 중 하나.

## Review Focus
1. 과일이 회전·축소(`h.obj.scale` 사라짐 연출, `visual.scale = r / type.r`)될 때 무늬가 과일에 붙어 있어야 한다 → `uInvVisual`을 매 프레임 갱신, Task 2 브라우저 확인.
2. GLB 과일(`type.model`)도 단면이 나와야 한다 → body 메시마다 같은 재질을 쓰므로 동작, `normalizeModel` 경로를 Task 2에서 코드로 확인.
3. 정면·사선·축 방향 등 어느 각도로 잘라도 무늬가 깨지지 않아야 한다 → Task 3에서 여러 각도 스크린샷.
4. 한 화면에 반쪽이 수십 개여도 프레임이 떨어지지 않아야 한다 → 셰이더 프로그램은 재질 키가 같으면 공유(`customProgramCacheKey` = `'flesh'`), Task 3 확인.
5. `FLESH` 표에 빠진 과일이 있으면 단면이 깨진다 → Task 1 테스트.

---

### Task 1: `src/flesh.js` — 과일별 단면 파라미터와 셰이더 재질

**Files:**
- Create: `prototype/src/flesh.js`
- Test: `prototype/tests/flesh.test.js`

**Interfaces:**
- Produces:
  - `export const FLESH_KINDS: string[]` (위 8종)
  - `export const FLESH: Record<fruitId, { kind, axis?: 'x'|'y', colors: {a,b,c,d}, ... }>` — 14종 id 전부
  - `export function makeFleshMaterial(type, planeVec4: THREE.Vector4, invVisual: THREE.Matrix4, clipPlane: THREE.Plane): THREE.MeshStandardMaterial` — uniform 값으로 전달받은 객체를 그대로 참조(호출자가 값을 갱신)
- Consumes: `FRUIT_TYPES`(id, r, scale)

- [ ] **Step 1: 실패 테스트 작성** — `tests/flesh.test.js`

```js
import { FLESH, FLESH_KINDS } from '../src/flesh.js';
import { FRUIT_TYPES } from '../src/fruits.js';
test('모든 과일에 단면 파라미터가 있다', () => {
  for (const t of FRUIT_TYPES) expect(FLESH[t.id], t.id).toBeTruthy();
});
test('kind 는 정해진 8종 중 하나', () => {
  for (const [id, f] of Object.entries(FLESH)) expect(FLESH_KINDS, id).toContain(f.kind);
});
test('키위만 x 축, 나머지는 y 축', () => {
  expect(FLESH.kiwi.axis).toBe('x');
  expect(FLESH.orange.axis ?? 'y').toBe('y');
});
```
(`fruits.js`가 node에서 import 가능한지 확인. three 는 node에서 import 가능, 캔버스는 `prepareFruitAssets` 호출 전엔 쓰지 않음.)

- [ ] **Step 2: 실패 확인** — `npm test` → `flesh.js` 없음으로 FAIL

- [ ] **Step 3: 구현**
  - 매핑: watermelon=melon, orange·lemon·lime=citrus, kiwi=kiwi(axis x), apple·greenapple·pear=pome, peach·plum·mango=stone, coconut=coconut, pineapple=pineapple, strawberry=berry.
  - 셰이더: `onBeforeCompile`에서 `vWorldPos` varying 추가, 프래그먼트 `#include <color_fragment>` 뒤에 교점 계산 + 무늬로 `diffuseColor.rgb` 교체, `#include <normal_fragment_maps>` 뒤에서 `normal = normalize(mat3(viewMatrix) * -uPlane.xyz)`(카메라 쪽으로 뒤집기). 정규화 좌표 `q = (uInvVisual * hit).xyz / (r * scale)`. 무늬 함수는 `rad`, `cyl`, `θ`, 3D 해시 노이즈로 구성. 재질: `side: BackSide`, roughness 0.3, emissive 약하게(과육색 × 0.25).

- [ ] **Step 4: 통과 확인** — `npm test` → 전부 PASS

### Task 2: `makeHalves`·`updateHalfPlane` 연결, 옛 과육 텍스처 삭제

**Files:**
- Modify: `prototype/src/fruits.js`

**Interfaces:**
- Consumes: `makeFleshMaterial` (Task 1)
- Produces: 반쪽 객체 `h`에 `visual`, `fleshU: { plane: Vector4, inv: Matrix4 }` 추가. `updateHalfPlane(h)`가 둘을 갱신.

- [ ] **Step 1:** `makeHalves`의 과육 재질을 `makeFleshMaterial(type, fleshU.plane, fleshU.inv, plane)`로 교체(반쪽당 1개, 모든 body 뒷면 메시가 공유).
- [ ] **Step 2:** `updateHalfPlane`: 월드 평면 갱신 후 `fleshU.plane.set(n.x, n.y, n.z, constant)`, `fleshU.inv.copy(v.matrixWorld).invert()`.
- [ ] **Step 3:** `fleshPaint`·`_fleshMap`와 쓰이지 않게 된 캔버스 도우미(`segments` 등) 삭제. `flesh`(색)는 main.js가 쓰므로 유지.
- [ ] **Step 4:** `npm test` PASS, `npm run build` 성공.

### Task 3: 브라우저 확인·조정, 문서 갱신

**Files:**
- Modify: `prototype/src/flesh.js`(조정), `SPEC.md`, `prototype/README.md`

- [ ] **Step 1:** 개발 서버에서 과일 14종을 정면·사선으로 잘라(`__game` 디버그 훅으로 생성·절단) 스크린샷, 무늬·색 조정. 콘솔 셰이더 에러 없음 확인.
- [ ] **Step 2:** 반쪽 다수 상황에서 프레임 확인.
- [ ] **Step 3:** SPEC D5·8-1 표(단면 셰이더 ✅), README 알려진 한계에서 단면 항목 삭제·구조 표에 `src/flesh.js` 추가.
- [ ] **Step 4:** `npm test`, `npm run build` 최종 통과.
