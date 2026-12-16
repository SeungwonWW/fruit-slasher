import { defineConfig } from 'vite';

export default defineConfig({
  // 상대 경로로 빌드: 사내 웹서버의 어느 경로(루트든 /game/ 같은 하위 경로든)에 dist 를 올려도 동작
  base: './',
  build: {
    // three.js 는 별도 파일로 분리해 게임 코드만 바뀌어도 브라우저 캐시를 재사용
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three';
        },
      },
    },
    chunkSizeWarningLimit: 800,
  },
});
