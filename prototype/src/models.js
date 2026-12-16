import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// =====================================================================
// GLB 교체 공용 로더
// public/models/<kind>/manifest.json 의 models 배열에 있는 id 마다
// public/models/<kind>/<id>.glb 를 불러온다. 없거나 실패하면 그 id 는 건너뛰고
// 호출 쪽은 지금의 절차적 모델을 그대로 쓴다.
// kind: 'fruits' | 'robots' | 'weapons'
// =====================================================================

export function parseManifest(json) {
  const list = Array.isArray(json?.models) ? json.models : [];
  return [...new Set(list.filter(id => typeof id === 'string' && id.length > 0))];
}

const loader = new GLTFLoader();

/** @returns {Promise<Map<string, import('three').Object3D>>} id → gltf.scene (템플릿, 직접 쓰지 말고 복제해서 사용) */
export async function loadModelSet(kind, knownIds) {
  const base = import.meta.env.BASE_URL;
  const out = new Map();
  let ids = [];
  try {
    const res = await fetch(`${base}models/${kind}/manifest.json`);
    if (res.ok) ids = parseManifest(await res.json());
  } catch { /* manifest 없음 → 전부 절차적 모델 */ }
  await Promise.all(ids.map(async (id) => {
    if (knownIds && !knownIds.includes(id)) { console.warn(`[${kind}] 알 수 없는 id: ${id}`); return; }
    try {
      const gltf = await loader.loadAsync(`${base}models/${kind}/${id}.glb`);
      out.set(id, gltf.scene);
    } catch (e) { console.warn(`[${kind}] ${id}.glb 로드 실패 → 기본 모델 사용`, e); }
  }));
  return out;
}
