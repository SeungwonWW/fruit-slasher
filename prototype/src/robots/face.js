import * as THREE from 'three';

// 로봇 얼굴 화면: 표정별 캔버스 텍스처를 emissiveMap 으로 바꿔 끼운다 (spec §6-5)
const W = 256, H = 128;
const cache = new Map();
function cachedTex(key, paint) {
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  paint(ctx);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t);
  return t;
}

const L = W * 0.33, R = W * 0.67, CY = H * 0.5;

function eyesNormal(ctx, model, color) {
  ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineCap = 'round';
  if (model === 'mini') { // 흰 링 2개 + 청록 점
    ctx.lineWidth = 11;
    for (const x of [L, R]) { ctx.beginPath(); ctx.arc(x, CY, 24, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = '#2fd6c4'; ctx.beginPath(); ctx.arc(R + 46, CY + 26, 9, 0, Math.PI * 2); ctx.fill();
  } else if (model === 'cloid') { // 세로 타원 2개
    for (const x of [L + 8, R - 8]) { ctx.beginPath(); ctx.ellipse(x, CY, 17, 26, 0, 0, Math.PI * 2); ctx.fill(); }
  } else { // humanoid: 마주 보는 C 자 호 2개
    ctx.lineWidth = 12;
    ctx.beginPath(); ctx.arc(L, CY, 24, Math.PI * 0.3, Math.PI * 1.7); ctx.stroke();
    ctx.beginPath(); ctx.arc(R, CY, 24, -Math.PI * 0.7, Math.PI * 0.7); ctx.stroke();
    ctx.beginPath(); ctx.arc(R + 50, CY - 30, 6, 0, Math.PI * 2); ctx.fill();
  }
}

const PAINT = {
  normal: eyesNormal,
  closed(ctx, model, color) { // 자연 깜빡임
    ctx.strokeStyle = color; ctx.lineWidth = 9; ctx.lineCap = 'round';
    for (const x of [L, R]) { ctx.beginPath(); ctx.moveTo(x - 22, CY + 4); ctx.lineTo(x + 22, CY + 4); ctx.stroke(); }
  },
  aim(ctx, model, color) { // > <
    ctx.strokeStyle = color; ctx.lineWidth = 11; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(L - 18, CY - 20); ctx.lineTo(L + 16, CY); ctx.lineTo(L - 18, CY + 20); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(R + 18, CY - 20); ctx.lineTo(R - 16, CY); ctx.lineTo(R + 18, CY + 20); ctx.stroke();
  },
  panic(ctx, model, color) { // 빨간 화면 + ◎ ◎
    ctx.fillStyle = '#5a0000'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#ffffff'; ctx.fillStyle = '#ffffff'; ctx.lineWidth = 7;
    for (const x of [L, R]) {
      ctx.beginPath(); ctx.arc(x, CY, 30, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, CY, 9, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#ff4040'; ctx.font = 'bold 34px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('!', W * 0.5, CY + 12);
  },
  panicDim(ctx) { // 점멸의 어두운 쪽 프레임: 같은 ◎ ◎ 를 어둡게
    ctx.fillStyle = '#1c0000'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#8a3a3a'; ctx.fillStyle = '#8a3a3a'; ctx.lineWidth = 7;
    for (const x of [L, R]) {
      ctx.beginPath(); ctx.arc(x, CY, 30, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, CY, 9, 0, Math.PI * 2); ctx.fill();
    }
  },
  hit(ctx, model, color) { // X X
    ctx.strokeStyle = color; ctx.lineWidth = 11; ctx.lineCap = 'round';
    for (const x of [L, R]) {
      ctx.beginPath(); ctx.moveTo(x - 20, CY - 20); ctx.lineTo(x + 20, CY + 20);
      ctx.moveTo(x + 20, CY - 20); ctx.lineTo(x - 20, CY + 20); ctx.stroke();
    }
  },
  surrender(ctx, model, color) { // T T + 눈물
    ctx.strokeStyle = color; ctx.lineWidth = 10; ctx.lineCap = 'round';
    for (const x of [L, R]) {
      ctx.beginPath(); ctx.moveTo(x - 22, CY - 18); ctx.lineTo(x + 22, CY - 18);
      ctx.moveTo(x, CY - 18); ctx.lineTo(x, CY + 16); ctx.stroke();
    }
    ctx.fillStyle = '#6ec8ff';
    for (const x of [L + 12, R + 12]) { ctx.beginPath(); ctx.ellipse(x, CY + 30, 5, 9, 0, 0, Math.PI * 2); ctx.fill(); }
  },
};

const offTex = () => cachedTex('off', () => {});
const noiseTex = () => cachedTex('noise', (ctx) => {
  for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) {
    const v = Math.floor(Math.random() * 200);
    ctx.fillStyle = `rgb(${v},${v},${v})`; ctx.fillRect(x, y, 4, 4);
  }
});
const exprTex = (model, color, key) => cachedTex(`${model}:${color}:${key}`, (ctx) => PAINT[key](ctx, model, color));

const rnd = (a, b) => a + Math.random() * (b - a);

/** @returns {{mesh: THREE.Mesh, set(expr: string): void, update(dt: number, time: number): void, dispose(): void}} */
export function createFace({ model, eyeColor, w, h }) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x050608, roughness: 0.15, metalness: 0.2,
    emissive: 0xffffff, emissiveMap: exprTex(model, eyeColor, 'normal'),
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, // 바이저와 겹쳐 깜빡이는 z-fighting 방지
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  const phase = Math.random() * 10;
  let expr = 'normal', blinkTimer = rnd(3, 5), blinkLeft = 0, deadT = 0, baseX = null;

  const show = (tex) => { if (mat.emissiveMap !== tex) mat.emissiveMap = tex; };

  return {
    mesh,
    get expr() { return expr; },
    set(e) {
      if (e === expr) return;
      expr = e;
      if (e === 'dead') deadT = 0;
    },
    update(dt, time) {
      if (baseX === null) baseX = mesh.position.x;
      if (expr === 'normal') {
        blinkTimer -= dt;
        if (blinkTimer <= 0) { blinkLeft = 0.12; blinkTimer = rnd(3, 5); }
        if (blinkLeft > 0) { blinkLeft -= dt; show(exprTex(model, eyeColor, 'closed')); }
        else show(exprTex(model, eyeColor, 'normal'));
      } else if (expr === 'dead') {
        deadT += dt;
        show(deadT < 0.5 && Math.floor(deadT * 20) % 2 === 0 ? noiseTex() : offTex());
      } else if (expr === 'blink') {
        show(offTex());
      } else if (expr === 'panic') { // 폭탄 windup: 빨간 화면이 점멸
        show(exprTex(model, eyeColor, Math.floor(time * 6) % 2 === 0 ? 'panic' : 'panicDim'));
      } else {
        show(exprTex(model, eyeColor, expr));
      }
      // 눈알 굴리기 대신 화면을 아주 살짝 흔든다
      mesh.position.x = baseX + Math.sin(time * 1.3 + phase) * w * 0.02;
    },
    dispose() { mat.dispose(); mesh.geometry.dispose(); },
  };
}
