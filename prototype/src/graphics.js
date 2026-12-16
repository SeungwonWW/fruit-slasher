import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { QUALITY } from './quality.js';

// =====================================================================
// 화질 적용: 실시간 그림자 · 후처리(블룸·GTAO·MSAA) · 하늘 환경 반사
// 메인 장면 위에 무기 뷰모델(별도 장면)을 깊이만 지우고 겹쳐 그린다.
// =====================================================================

// 하늘 환경맵: 광장 하늘·바닥 색을 반사에 쓰도록 작은 장면을 만들어 PMREM 으로 굽는다 (외부 HDRI 없음)
export function createSkyEnvironment(renderer) {
  const env = new THREE.Scene();
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(10, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { top: { value: new THREE.Color(0x3f7fcf) }, horizon: { value: new THREE.Color(0xcfe5f6) }, ground: { value: new THREE.Color(0x8a8a84) } },
      vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 top, horizon, ground; varying vec3 vDir;
        void main() { float y = vDir.y; vec3 c = y > 0.0 ? mix(horizon, top, pow(y, 0.6)) : mix(horizon, ground, pow(-y, 0.4));
        gl_FragColor = vec4(c, 1.0); }`,
    }),
  );
  env.add(sky);
  // 태양 원반 (금속·유리에 맺히는 밝은 하이라이트)
  const sun = new THREE.Mesh(new THREE.SphereGeometry(0.7, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.97, 0.9).multiplyScalar(14) }));
  sun.position.set(7, 12, 6).normalize().multiplyScalar(8);
  env.add(sun);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, 0.02).texture;
  pmrem.dispose();
  env.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  return tex;
}

// 그림자: 해(DirectionalLight)가 플레이 구역(플레이어~로봇 받침대)을 덮도록 그림자 카메라를 맞춘다
export function setupSunShadow(sun) {
  sun.target.position.set(0, 0, -12);
  const dir = new THREE.Vector3(7, 12, 6).normalize();
  sun.position.copy(sun.target.position).addScaledVector(dir, 40);
  const cam = sun.shadow.camera;
  cam.left = -20; cam.right = 20; cam.top = 20; cam.bottom = -20; cam.near = 5; cam.far = 90;
  cam.updateProjectionMatrix();
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
}

// GTAO 는 기본으로 점·선만 계산에서 뺀다. 조준 링·말풍선·블롭 그림자 같은 반투명 평면/스프라이트도 빼야
// 그 사각형 모양으로 어두운 음영이 생기지 않는다. 잘린 반쪽(클리핑 재질)도 빼야 한다:
// GTAO 의 법선 패스는 덮어쓰기 재질을 써서 클리핑·단면 셰이더가 무시되고 통째 과일로 그려지기 때문.
export class SceneAOPass extends GTAOPass {
  _overrideVisibility() {
    super._overrideVisibility();
    const cache = this._visibilityCache;
    this.scene.traverse(o => {
      if (!o.visible) return;
      const m = o.material;
      if (o.isSprite || (m && !Array.isArray(m) && (m.transparent || m.depthWrite === false || m.clippingPlanes?.length))) { o.visible = false; cache.push(o); }
    });
  }
}

// 무기 뷰모델 겹쳐 그리기: 읽기 버퍼를 먼저 바인딩한 뒤 깊이만 지운다
// (RenderPass 의 clearDepth 는 바인딩 전에 지워서 앞 패스 구성에 따라 엉뚱한 대상을 지울 수 있음)
class OverlayPass extends Pass {
  constructor(scene, camera) { super(); this.scene = scene; this.camera = camera; this.needsSwap = false; }
  render(renderer, writeBuffer, readBuffer) {
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    renderer.clear(false, true, false);
    renderer.render(this.scene, this.camera);
    renderer.autoClear = auto;
  }
}

export class Graphics {
  constructor({ renderer, scene, camera, overlay, sun }) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.overlay = overlay; // { scene, camera } 무기 뷰모델
    this.sun = sun;
    this.composer = null;
    this.q = null;
    this.w = 1; this.h = 1;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    setupSunShadow(sun);
    if (!sun.target.parent) scene.add(sun.target);
  }

  apply(id) {
    const q = QUALITY[id] ?? QUALITY.medium;
    const changedShadow = !this.q || this.q.shadows !== q.shadows;
    this.id = id; this.q = q;
    const r = this.renderer;
    r.setPixelRatio(Math.min(devicePixelRatio, q.pixelRatio));
    r.shadowMap.enabled = q.shadows;
    this.sun.castShadow = q.shadows;
    if (q.shadows) {
      const s = this.sun.shadow;
      if (s.mapSize.x !== q.shadowSize) { s.mapSize.set(q.shadowSize, q.shadowSize); s.map?.dispose(); s.map = null; }
    }
    if (changedShadow) { // 그림자를 켜고 끄면 셰이더가 달라지므로 재질을 다시 컴파일
      this.scene.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.needsUpdate = true; }); });
    }
    this.buildComposer();
    this.setSize(this.w, this.h);
  }

  buildComposer() {
    if (this.composer) {
      for (const p of this.composer.passes) {
        p.dispose?.();
        if (p instanceof GTAOPass) { p.gtaoMaterial?.dispose(); p.blendMaterial?.dispose(); } // three 의 dispose 가 빠뜨리는 재질
      }
      this.composer.dispose(); // 렌더 타깃 2개 + 내부 copyPass
    }
    this.composer = null;
    const q = this.q;
    if (!q.post) return;
    const r = this.renderer;
    const size = r.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: q.msaa });
    const c = new EffectComposer(r, rt);
    c.addPass(new RenderPass(this.scene, this.camera));
    if (q.ao) {
      const ao = new SceneAOPass(this.scene, this.camera, size.x, size.y);
      ao.blendIntensity = 0.85;
      ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1, scale: 1 });
      c.addPass(ao);
    }
    c.addPass(new OverlayPass(this.overlay.scene, this.overlay.camera));
    if (q.bloom) c.addPass(new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.45, 0.5, 1.0));
    c.addPass(new OutputPass()); // 톤매핑 + sRGB 변환
    this.composer = c;
  }

  setSize(w, h) {
    this.w = w; this.h = h;
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
    }
  }

  render() {
    const r = this.renderer;
    if (this.composer) { this.composer.render(); return; }
    r.clear();
    r.render(this.scene, this.camera);
    r.clearDepth();
    r.render(this.overlay.scene, this.overlay.camera);
  }
}
