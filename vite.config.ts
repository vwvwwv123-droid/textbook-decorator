import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: '교재꾸미기',
        short_name: '교재꾸미기',
        lang: 'ko',
        start_url: '.',
        display: 'standalone',
        background_color: '#fffaf3',
        theme_color: '#e4572e',
        // 안드로이드 설치용 PNG(192·512)와 SVG
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,svg,png}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024, // pdf.js 작업 파일이 커서
      },
    }),
  ],
});
