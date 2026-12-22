import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: '책꾸',
        short_name: '책꾸',
        description: '교재 사진과 PDF를 읽기 좋게 꾸며 책장에 꽂아 두는 앱',
        lang: 'ko',
        start_url: '.',
        display: 'standalone',
        background_color: '#e2e8ec',
        theme_color: '#ffffff',
        // 안드로이드 설치용 PNG(192·512)와 SVG. 아이콘을 바꿀 때는 파일 이름도 바꾼다 (폰에 저장된 옛 아이콘을 피하려고)
        icons: [
          { src: 'chaekku-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'chaekku-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'chaekku-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'chaekku.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
      workbox: {
        // 제목 글꼴은 조각이 많아 미리 받지 않고, 쓰인 조각만 저장해 오프라인에서도 보이게 한다
        runtimeCaching: [{ urlPattern: /\.woff2$/, handler: 'CacheFirst', options: { cacheName: 'fonts' } }],
        globPatterns: ['**/*.{js,mjs,css,html,svg,png}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024, // pdf.js 작업 파일이 커서
      },
    }),
  ],
});
