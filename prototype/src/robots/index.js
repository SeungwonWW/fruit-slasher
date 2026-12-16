import { buildMini } from './mini.js';
import { buildCloid } from './cloid.js';
import { buildHumanoid } from './humanoid.js';
import { buildRobotFromGLB } from './glb.js';
import { loadModelSet } from '../models.js';

// 모든 빌더는 같은 Parts 객체를 돌려준다 (docs/superpowers/plans/2026-12-16-lg-robot-theme.md "Parts 계약")
const BUILDERS = { mini: buildMini, cloid: buildCloid, humanoid: buildHumanoid };

// GLB 교체: public/models/robots/<로봇 id>.glb (id = config.js MONSTER_TYPES 의 키)
const GLB = new Map();
export async function loadRobotModels(ids) {
  for (const [id, scene] of await loadModelSet('robots', ids)) GLB.set(id, scene);
  return GLB.size;
}

export function buildRobot(model, s, look, typeId) {
  if (typeId && GLB.has(typeId)) return buildRobotFromGLB(GLB.get(typeId), s, look);
  const b = BUILDERS[model];
  if (!b) throw new Error(`unknown robot model: ${model}`);
  return b(s, look);
}
