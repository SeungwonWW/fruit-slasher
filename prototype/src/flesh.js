import * as THREE from 'three';

// =====================================================================
// 단면(과육) 셰이더
// 절단된 반쪽의 뒷면(BackSide)을 그릴 때, 카메라 광선과 절단 평면의 교점을
// 과일 로컬 3D 좌표로 바꿔 과일별 무늬를 절차적으로 그린다.
// → 어느 각도로 잘라도 무늬가 일관되고, GLB 과일에도 그대로 적용된다.
// 설계: docs/superpowers/specs/2026-12-16-flesh-shader-design.md
// =====================================================================

export const FLESH_KINDS = ['melon', 'citrus', 'kiwi', 'pome', 'stone', 'coconut', 'pineapple', 'berry'];

// c0 껍질 · c1 속껍질/흰 막 · c2 과육 · c3 보조(심·씨 주변) · c4 씨/강조
// pit: 씨(타원체) 반지름 (정규화 좌표, stone 전용)
export const FLESH = {
  watermelon: { kind: 'melon', c: ['#1f5a1c', '#d9f0b0', '#ff2f4c', '#ff6a7a', '#1a0f0a'] },
  orange: { kind: 'citrus', segs: 10, c: ['#f08a14', '#fff3dc', '#ff8a10', '#ffb04a', '#fff0d0'] },
  lemon: { kind: 'citrus', segs: 9, c: ['#f2cc1a', '#fffbe6', '#ffde2a', '#fff09a', '#fffbe0'] },
  lime: { kind: 'citrus', segs: 9, c: ['#3f9a1c', '#f0f7d8', '#a8e05a', '#dcf7a6', '#f0ffd8'] },
  kiwi: { kind: 'kiwi', axis: 'x', c: ['#7a5a2e', '#a8dc60', '#5fb82a', '#f4f8d8', '#1a1208'] },
  apple: { kind: 'pome', c: ['#b0142a', '#fff8dc', '#fff1c6', '#d8c486', '#5a3014'] },
  greenapple: { kind: 'pome', c: ['#7cc030', '#fbffe4', '#f5fdd2', '#d6dc96', '#5a3014'] },
  pear: { kind: 'pome', c: ['#c0cc40', '#fdffe8', '#fbffe0', '#ddd49a', '#4a2a10'] },
  peach: { kind: 'stone', pit: [0.3, 0.38, 0.26], c: ['#e8503a', '#ffcf8a', '#ffc074', '#e8603a', '#8a4a2a'] },
  plum: { kind: 'stone', pit: [0.27, 0.34, 0.23], c: ['#4a1660', '#ffd860', '#ffcf4a', '#e88a3a', '#a0642a'] },
  mango: { kind: 'stone', pit: [0.2, 0.62, 0.42], c: ['#e8a020', '#ffc840', '#ffad18', '#ffd070', '#f0e2b8'] },
  coconut: { kind: 'coconut', c: ['#5b3a1e', '#8a5a30', '#fffaf0', '#dcd8cc', '#3a2410'] },
  pineapple: { kind: 'pineapple', c: ['#b07a1e', '#f0c850', '#ffd22a', '#fff1a8', '#6a4a10'] },
  strawberry: { kind: 'berry', c: ['#d81e36', '#f0304a', '#ff6a80', '#fff0f0', '#ffe060'] },
};

// ---------------------------------------------------------------------
const GLSL_HEAD = /* glsl */`
uniform vec4 uPlane;        // 월드 절단 평면 (normal.xyz, constant)
uniform mat4 uInvVisual;    // 월드 → 과일 비주얼 로컬
uniform vec3 uScale;        // 로컬 → 정규화(반지름 1) 나눗셈 값
uniform float uKind;
uniform float uAxisX;
uniform float uSegs;
uniform vec3 uPit;
uniform vec3 uC0, uC1, uC2, uC3, uC4;
uniform mat4 projectionMatrix;
varying vec3 vFleshWorld;

float fHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float fNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(fHash(i), fHash(i + vec3(1,0,0)), f.x), mix(fHash(i + vec3(0,1,0)), fHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(fHash(i + vec3(0,0,1)), fHash(i + vec3(1,0,1)), f.x), mix(fHash(i + vec3(0,1,1)), fHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
// 가장 가까운 씨(셀마다 무작위 점 1개)까지 거리, w = 그 씨의 난수
vec2 fCells(vec3 p) {
  vec3 i = floor(p); float best = 9.0; float w = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 c = i + vec3(float(x), float(y), float(z));
    vec3 o = vec3(fHash(c), fHash(c + 17.3), fHash(c + 41.7));
    float d = length(c + o - p);
    if (d < best) { best = d; w = fHash(c + 7.1); }
  }
  return vec2(best, w);
}
const float F_TAU = 6.2831853;

vec3 fleshPattern(vec3 q) {
  float rad = length(q);
  float cyl = length(q.xz);
  float th = atan(q.z, q.x);
  float grain = fNoise(q * 22.0);
  vec3 col = uC2;

  if (uKind < 0.5) { // melon (수박)
    col = mix(uC3, uC2, smoothstep(0.0, 0.55, rad)) * (0.92 + 0.14 * grain);
    vec2 s = fCells(q * 4.2);
    float band = smoothstep(0.3, 0.42, rad) * (1.0 - smoothstep(0.7, 0.8, rad));
    if (s.y < 0.75 && band > 0.5) col = mix(col, uC4, 1.0 - smoothstep(0.1, 0.15, s.x));
    col = mix(col, uC1, smoothstep(0.85, 0.89, rad));
    col = mix(col, uC0, smoothstep(0.95, 0.97, rad));
  } else if (uKind < 1.5) { // citrus (오렌지·레몬·라임)
    float a = fract(th / F_TAU * uSegs + 0.25 + 0.04 * sin(q.y * 9.0));
    float edge = min(a, 1.0 - a) * cyl * F_TAU / uSegs; // 막까지 실제 거리
    float ves = fNoise(vec3(cyl * 30.0, th * uSegs * 1.3, q.y * 30.0));
    col = mix(uC2, uC3, ves * 0.55);
    col = mix(col, uC3, (1.0 - smoothstep(0.0, 0.85, cyl)) * 0.35);
    col = mix(uC4, col, smoothstep(0.012, 0.03, edge));
    col = mix(uC4, col, smoothstep(0.08, 0.12, cyl));
    col = mix(col, uC1, smoothstep(0.86, 0.89, rad));
    col = mix(col, uC0, smoothstep(0.95, 0.97, rad));
  } else if (uKind < 2.5) { // kiwi (축 = 정규화 후 y)
    float streak = fNoise(vec3(th * 18.0, cyl * 3.0, q.y * 4.0));
    col = mix(uC1, uC2, smoothstep(0.25, 0.75, cyl)) * (0.9 + 0.2 * streak);
    vec2 sd = fCells(vec3(q.x * 26.0, q.y * 9.0, q.z * 26.0));
    float band = smoothstep(0.2, 0.24, cyl) * (1.0 - smoothstep(0.36, 0.4, cyl));
    if (sd.y < 0.8) col = mix(col, uC4, (1.0 - smoothstep(0.22, 0.32, sd.x)) * band);
    col = mix(uC3, col, smoothstep(0.12, 0.17, cyl));
    col = mix(col, uC0, smoothstep(0.95, 0.975, rad));
  } else if (uKind < 3.5) { // pome (사과·배): 별 모양 씨방
    col = mix(uC1, uC2, smoothstep(0.0, 0.8, rad)) * (0.95 + 0.08 * grain);
    float ring = abs(cyl - 0.42 - 0.03 * cos(5.0 * th));
    col = mix(uC3, col, smoothstep(0.0, 0.02, ring) * 0.6 + 0.4);
    float yk = 1.0 - smoothstep(0.35, 0.55, abs(q.y));
    float star = 0.2 + 0.08 * cos(5.0 * th);
    float core = (1.0 - smoothstep(star - 0.015, star, cyl)) * yk;
    col = mix(col, uC3, core);
    vec2 lobe = vec2(cos(th) * cyl, sin(th) * cyl);
    float la = floor(th / F_TAU * 5.0 + 0.5) / 5.0 * F_TAU;
    vec2 sc = vec2(cos(la), sin(la)) * 0.13;
    float sd = length(vec2(dot(lobe - sc, vec2(cos(la), sin(la))) / 0.06, dot(lobe - sc, vec2(-sin(la), cos(la))) / 0.035));
    sd = length(vec2(sd, q.y / 0.14));
    col = mix(uC4, col, smoothstep(0.85, 1.0, sd));
    col = mix(col, uC0, smoothstep(0.96, 0.98, rad));
  } else if (uKind < 4.5) { // stone (복숭아·자두·망고): 가운데 씨
    float d = length(q / uPit);
    col = mix(uC1, uC2, smoothstep(0.0, 0.9, rad)) * (0.95 + 0.08 * grain);
    col = mix(uC3, col, smoothstep(1.0, 1.6, d + 0.15 * fNoise(q * 14.0)));
    float ridge = fNoise(q * 30.0);
    vec3 pit = uC4 * (0.75 + 0.45 * ridge);
    col = mix(pit, col, smoothstep(0.96, 1.0, d));
    col = mix(col, uC0, smoothstep(0.965, 0.985, rad));
  } else if (uKind < 5.5) { // coconut: 갈색 껍질 + 흰 과육 링 + 빈 속
    float fib = fNoise(vec3(th * 20.0, rad * 40.0, q.y * 20.0));
    col = uC3 * (0.85 + 0.1 * grain);
    col = mix(col, uC2, smoothstep(0.66, 0.69, rad));
    col = mix(col, mix(uC1, uC0, fib), smoothstep(0.84, 0.86, rad));
    col = mix(col, uC4, smoothstep(0.97, 0.99, rad));
  } else if (uKind < 6.5) { // pineapple: 심 + 섬유질
    float fib = fNoise(vec3(th * 40.0, cyl * 4.0, q.y * 6.0));
    col = mix(uC3, uC2, smoothstep(0.2, 0.6, cyl)) * (0.88 + 0.22 * fib);
    col = mix(uC3 * 1.02, col, smoothstep(0.17, 0.21, cyl));
    vec2 eye = fCells(q * 7.0);
    float rind = smoothstep(0.86, 0.9, rad);
    col = mix(col, uC1, smoothstep(0.8, 0.86, rad));
    col = mix(col, mix(uC0, uC4, 1.0 - smoothstep(0.15, 0.3, eye.x)), rind);
  } else { // berry (딸기): 흰 심 → 분홍 → 빨강, 방사형 흰 줄
    col = mix(uC3, uC2, smoothstep(0.1, 0.45, cyl));
    col = mix(col, uC1, smoothstep(0.5, 0.75, rad));
    float a = fract(th / F_TAU * 14.0);
    float line = min(a, 1.0 - a) * cyl * F_TAU / 14.0;
    float lk = smoothstep(0.25, 0.4, cyl) * (1.0 - smoothstep(0.85, 0.95, rad));
    col = mix(col, uC3, (1.0 - smoothstep(0.006, 0.016, line)) * lk * 0.8);
    col = mix(col, uC0, smoothstep(0.85, 0.95, rad));
    vec2 ach = fCells(q * 9.0);
    col = mix(col, uC4, (1.0 - smoothstep(0.1, 0.16, ach.x)) * smoothstep(0.95, 0.98, rad));
  }
  // ACES 톤매핑이 밝은 과육을 하얗게 날리므로 채도를 살짝 올리고 밝기를 낮춤
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  return max(mix(vec3(lum), col, 1.2) * 0.82, 0.0);
}
`;

const COLOR_PART = /* glsl */`
#include <color_fragment>
{
  vec3 rd = normalize(vFleshWorld - cameraPosition);
  float dn = dot(uPlane.xyz, rd);
  dn = abs(dn) < 1e-5 ? 1e-5 : dn;
  float tHit = -(dot(uPlane.xyz, cameraPosition) + uPlane.w) / dn;
  vec3 hitW = cameraPosition + rd * tHit;
  vec3 q = (uInvVisual * vec4(hitW, 1.0)).xyz / uScale;
  if (uAxisX > 0.5) q = q.yxz;
  diffuseColor.rgb = fleshPattern(q);
  // 깊이를 뒷면 대신 실제 절단면 위치로 → 꼭지·잎이 단면을 뚫고 비치지 않음
  vec4 cp = projectionMatrix * viewMatrix * vec4(hitW, 1.0);
  gl_FragDepth = clamp(cp.z / cp.w * 0.5 + 0.5, 0.0, 1.0);
}
`;

const NORMAL_PART = /* glsl */`
#include <normal_fragment_maps>
{
  // 단면은 평면 → 법선을 절단 평면 법선(카메라 쪽)으로 고정
  vec3 nv = normalize(mat3(viewMatrix) * uPlane.xyz);
  if (dot(nv, vViewPosition) < 0.0) nv = -nv;
  normal = nv;
}
`;

const EMISSIVE_PART = /* glsl */`
#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * 0.1; // 과육이 그늘에서도 밝고 촉촉해 보이게
`;

/**
 * 반쪽 하나의 단면 재질. planeVec4 / invVisual 은 호출자가 매 프레임 값을 갱신한다.
 * @param {object} type FRUIT_TYPES 항목 (id, r, scale)
 * @param {THREE.Vector4} planeVec4 월드 절단 평면 (normal, constant)
 * @param {THREE.Matrix4} invVisual 월드 → 과일 비주얼 로컬
 * @param {THREE.Plane} clipPlane 클리핑 평면 (기존 절단과 같은 객체)
 * @param {number[]} [fleshHalf] GLB 과일 몸통 반지름(축별). 없으면 type.r × type.scale
 */
export function makeFleshMaterial(type, planeVec4, invVisual, clipPlane, fleshHalf) {
  const f = FLESH[type.id] ?? { kind: 'pome', c: [type.flesh, type.flesh, type.flesh, type.flesh, '#333333'] };
  const [sx, sy, sz] = type.scale ?? [1, 1, 1];
  // GLB 과일은 그 비주얼의 몸통 크기(normalizeModel 이 계산), 절차적 과일은 반지름 × 비율
  // (GLB 로드 전에 만든 절차적 과일도 있으므로 type.model 이 아니라 비주얼 기준)
  const half = fleshHalf;
  const uniforms = {
    uPlane: { value: planeVec4 },
    uInvVisual: { value: invVisual },
    uScale: { value: half ? new THREE.Vector3(...half) : new THREE.Vector3(type.r * sx, type.r * sy, type.r * sz) },
    uKind: { value: FLESH_KINDS.indexOf(f.kind) },
    uAxisX: { value: f.axis === 'x' ? 1 : 0 },
    uSegs: { value: f.segs ?? 10 },
    uPit: { value: new THREE.Vector3(...(f.pit ?? [0.3, 0.38, 0.26])) },
  };
  f.c.forEach((hex, i) => { uniforms[`uC${i}`] = { value: new THREE.Color(hex) }; });

  const mat = new THREE.MeshStandardMaterial({
    side: THREE.BackSide,
    roughness: 0.55,
    envMapIntensity: 0.35,
    metalness: 0,
    clippingPlanes: [clipPlane],
  });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFleshWorld;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvFleshWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + GLSL_HEAD)
      .replace('#include <color_fragment>', COLOR_PART)
      .replace('#include <normal_fragment_maps>', NORMAL_PART)
      .replace('#include <emissivemap_fragment>', EMISSIVE_PART);
  };
  mat.customProgramCacheKey = () => 'flesh-v3';
  mat.userData.disposable = true;
  mat.userData.fleshUniforms = uniforms;
  return mat;
}
