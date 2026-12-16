# Fruit Slasher 3D — v1.0.0 (사내 배포판)

1인칭 과일 베기 게임 프로토타입입니다. LG전자 사이언스파크 광장에서 LG 로봇들이 던지는 과일을 FPS 시점 무기로 벱니다. 식칼 하나로 시작해 보급으로 무기 8종을 모읍니다. 기획은 [../SPEC.md](../SPEC.md)를 보세요.

## 실행
```powershell
cd prototype
npm install
npm run dev
```
브라우저에서 http://localhost:5173 을 엽니다.

## 사내 웹서버 배포
```powershell
cd prototype
npm ci
npm test
npm run build
```
1. `prototype/dist/` 폴더 **안의 내용 전부**(`index.html`, `assets/`, `models/`, `favicon.svg`)를 웹서버 문서 경로에 복사합니다.
2. 상대 경로(`base: './'`)로 빌드하므로 루트(`/`)든 하위 경로(`/game/`)든 그대로 동작합니다. 서버 쪽 rewrite 설정은 필요 없습니다.
3. 웹서버가 `.js`는 `text/javascript`, `.json`은 `application/json`, `.glb`는 `model/gltf-binary`로 응답하는지 확인합니다 (IIS는 `.glb`·`.json` MIME 등록이 필요할 수 있음).
4. 권장: `assets/` 아래 파일은 이름에 해시가 붙으므로 오래 캐시해도 되고(`Cache-Control: max-age=31536000, immutable`), `index.html`은 캐시하지 않습니다(`no-cache`). gzip/brotli 압축을 켜면 three.js(661KB)가 약 167KB로 줄어듭니다.
5. `index.html`을 파일 탐색기에서 더블클릭(`file://`)하면 브라우저 보안 정책 때문에 실행되지 않습니다. 반드시 웹서버로 엽니다.

- 지원 환경: PC 최신 Chrome·Edge, 가로 화면, 마우스. WebGL이 없으면 안내 화면이 나옵니다.
- 개발용 콘솔 훅(`__game`)은 `npm run dev`에서만 켜지고 배포 빌드에는 들어가지 않습니다.

## 조작
| 입력 | 동작 |
|---|---|
| 마우스 왼쪽 버튼을 누른 채 드래그 | 식칼·장검·뿅망치 베기(빠르게 그어야 판정됨) · 전기톱은 누르고 있기 |
| **위쪽으로** 베기 | 반격(식칼·장검): 조각이 던진 로봇에게 날아감 |
| 클릭 | 권총·샷건·바주카·유도 미사일 |
| `1`~`8` 또는 하단 버튼 | 무기 교체 (얻은 순서대로 번호) |
| `P` / `Esc` | 일시정지 |
| 메뉴·일시정지 화면의 **화질** 버튼 | 낮음 → 중간 → 높음 순환. 다음 실행에도 기억 |

### 화질
| 단계 | 내용 |
|---|---|
| 낮음 | 그림자·후처리 없음 (v1.0 이전 모습). 느린 PC용 |
| 중간 (기본) | 실시간 그림자(로봇·나무·가로등·벤치·조형물), 빛 번짐(블룸), 안티앨리어싱 |
| 높음 | 중간 + 모서리 음영(GTAO) + 더 선명한 그림자 |

과일은 실제 그림자 대신 거리감 신호용 블롭 그림자를 그대로 씁니다(SPEC D3).

## 구조
| 파일 | 내용 |
|---|---|
| `src/config.js` | **튜닝 값 전부**: 무기 8종 스탯·희귀도, 보급 설정, 로봇 타입·외형 옵션, 과일 크기, 투척 패턴, 웨이브 난이도 |
| `src/main.js` | 게임 루프, 투척 궤도, 맞힌 결과 처리(`hitProjectile`·`hitMonster`), 점수·콤보·반격, 웨이브·보스, 보급 연결, 무기 바 |
| `src/arsenal/` | 무기 조작 방식(behavior): `melee.js` 긋기·전기톱, `ranged.js` 총·활, `explosive.js` 바주카·유도 미사일, `logic.js` 탄약·연료·대상 선택(순수 로직), `index.js` 레지스트리·플레이어 투사체 |
| `src/inventory.js` | 보유 무기·단축키, 보급 추첨, 전설 조건, 시간 보급 타이머 (순수 로직) |
| `src/supply.js` | 보급 상자·무기 카드 연출 |
| `src/fruits.js` | 과일 14종 절차적 모델, 포탄, **GLB 교체 로더**, 절단(클리핑 평면 트릭) |
| `src/quality.js` | 화질 프리셋(낮음·중간·높음)과 저장 (순수 로직) |
| `src/graphics.js` | 화질 적용: 실시간 그림자, 후처리(블룸·GTAO·MSAA), 하늘 환경 반사, 무기 뷰모델 겹쳐 그리기 |
| `src/models.js` | GLB 교체 공용 로더 (`public/models/<fruits·robots·weapons>/manifest.json`) |
| `src/robots/glb.js` | GLB 로봇을 부품 계약(Parts)으로 변환 |
| `src/flesh.js` | **단면 셰이더**: 과일별 단면 무늬 파라미터(`FLESH`, 색·씨 크기)와 셰이더 재질. 무늬를 바꾸려면 여기만 고치면 됨 |
| `src/weapons.js` | FPS 뷰모델(별도 씬으로 렌더), 무기 8종 메시, 근접 "내리고 휘두르기" 모션, 원거리 조준 자세·반동·재장전 |
| `src/monsters.js` | 로봇 상태 머신(등장·투척·경직·격파·퇴장), 포탄 예고, 말풍선·기절 별·백기, 얼굴 표정 연결, 사라질 때 지오메트리 해제 |
| `src/robots/` | 로봇 4종 외형: `mini.js` 막내 홈봇·정찰 막내, `cloid.js` 클로이 선배, `humanoid.js` 대장 휴머노이드, `face.js` 얼굴 화면 표정, `expression.js` 표정 선택(순수 로직), `materials.js` 공용 재질·팔 |
| `src/effects.js` | 블롭 그림자, 과즙 파티클, 바닥 얼룩, 칼 궤적, 팝업, 화면 흔들림 |
| `src/world.js` | LG전자 사이언스파크 광장(보도블록·흰 받침대·소나무·가로등·"Life's Good" 조형물·유리 외벽 건물), 공격 가능 구간 바닥 가이드 |

## 고품질 과일 모델로 교체하기
1. Blender 등에서 만든 과일을 `public/models/fruits/<id>.glb`로 저장합니다.
   - id 예: `watermelon`, `orange`, `apple`, `greenapple`, `lemon`, `lime`, `peach`, `coconut`, `kiwi`, `plum`, `pineapple`, `strawberry`, `pear`, `mango`
2. `public/models/fruits/manifest.json`의 `models` 배열에 id를 추가합니다.
   예: `{ "models": ["orange", "apple"] }`
3. 새로고침하면 크기와 중심이 자동으로 맞춰집니다.
   - 메시 이름에 `leaf`, `stem`, `crown`이 들어간 부분은 단면(과육) 처리에서 제외됩니다.
   - 모델은 **닫힌(watertight) 메시**여야 단면이 자연스럽게 보입니다.
   - 단면 무늬는 셰이더가 그리므로 모델에 과육을 넣을 필요가 없습니다. 원점 = 과일 중심, 과일의 세로축 = Y(키위는 X)로 맞춰 주세요.

제작 도구와 파이프라인은 [../과일_모델링_도구_조사.md](../과일_모델링_도구_조사.md)를 참고하세요.

## 로봇·무기 GLB로 교체하기
과일과 같은 방식입니다. 파일을 넣고 `manifest.json`에 id를 적으면 그 모델을 쓰고, 없거나 불러오기에 실패하면 지금 모델을 그대로 씁니다. 로봇은 GLB를 불러온 **다음 등장부터**, 무기는 바로 바뀝니다.

### 로봇 — `public/models/robots/<id>.glb`
- id: `lobber`(막내 홈봇), `sniper`(정찰 막내), `sprayer`(클로이 선배), `boss`(대장 휴머노이드). 예: `{ "models": ["boss"] }`
- 단위 m, **게임 크기 1 기준**(게임이 로봇별 `scale`을 곱함), 발바닥 = 원점(y=0), 정면 = +Z
- 노드 이름 (Blender 오브젝트 이름 그대로 사용):

| 이름 | 필수 | 역할 |
|---|---|---|
| `body` | 권장 | 몸통. 대기 중 살짝 흔들림, 반격 탄도 목표 |
| `head` | 권장 | 머리 (없으면 `body`) |
| `helmet` | 선택 | 반격에 맞으면 튀어 오르는 부분 (없으면 `head`) |
| `armR`, `armL` | 권장 | **어깨 위치의 피벗**. 팔을 아래(-Y)로 늘어뜨린 자세가 회전 0. 게임이 rotation.x를 직접 돌림(0 아래 · 2.4 뒤 · 4.4 앞으로 던짐 · π 위). 없으면 보이지 않는 팔로 대신함 |
| `handR`, `handL` | 선택 | 과일·백기가 붙는 손 위치. **반드시 `armR`/`armL`의 자식**이어야 던질 때 과일이 따라감 (없으면 팔 아래쪽 추정 위치) |
| `face` | 선택 | 얼굴 화면 위치. 평면 메시면 그 크기·방향(가장 얇은 축 = 화면 법선)에 맞춰 표정 화면을 붙이고 원래 메시는 숨김. 없으면 머리 앞면 |

- `helmet`과 팔 노드에 준 위치·회전은 그대로 유지됩니다(게임은 그 위에 튀어 오름·팔 회전을 더함). 팔 계층에는 회전된 부모 아래 비균일 배율을 피하세요(손에 붙는 과일이 찌그러질 수 있음).
- 피격 점멸은 모든 `MeshStandardMaterial`에 자동 적용되고, 원래 발광색(LED 등)은 점멸 후 복귀합니다. 리깅 애니메이션 클립은 아직 재생하지 않습니다(위 노드를 코드가 직접 움직임).

### 무기 — `public/models/weapons/<id>.glb`
- id: `knife`, `katana`, `hammer`, `chainsaw`, `revolver`, `shotgun`, `bazooka`, `homing`
- 단위 m(`config.js`의 `viewScale`이 곱해짐), **손잡이 중심 = 원점, 칼날·총구 방향 = +Y, 날(edge) = +X**
- 선택 노드: `muzzle`(총구 섬광 위치, 총은 없으면 모델 꼭대기) · `chain`(전기톱 체인, 누르는 동안 움직임) · `warhead`(바주카 탄두) · `tips`(유도 미사일 탄두). 손·소매는 게임 것을 그대로 씁니다.

## 테스트
```powershell
npm test
```
순수 로직(보급 추첨, 탄약·연료, 대상 선택, 폭발 판정, 로봇 표정 선택)을 vitest로 검사합니다. 개발 서버(`npm run dev`)의 브라우저 콘솔에서 `__game.grant('bazooka')`로 무기를 바로 받을 수 있습니다.

## 알려진 한계 (v1.0.0)
- 사운드가 없습니다.
- 로봇·무기는 GLB로 교체할 수 있는 구조만 있고, 실제 고품질 모델은 아직 없습니다. GLB 리깅 애니메이션 클립은 재생하지 않습니다.
- 모바일·터치 최적화를 하지 않았습니다.
- 세로로 긴 창에서는 무기가 크게 보입니다. 가로 화면 기준으로 조정했습니다.
