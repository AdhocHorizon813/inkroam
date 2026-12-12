import { fileURLToPath } from 'node:url'
import { DARK_DEFAULTS } from './app/utils/appearance-defaults'
import { glassFirstPaint } from './app/utils/glass-first-paint'
import { assertEncryptedNotes } from './scripts/lib/encrypted-notes-guard'

const projectRoot = fileURLToPath(new URL('.', import.meta.url))
assertEncryptedNotes(projectRoot)

export default defineNuxtConfig({
  modules: ['@nuxt/content'],
  css: ['katex/dist/katex.min.css', '~/assets/css/site.css', '~/assets/css/depth.css'],
  devtools: { enabled: false },
  hooks: {
    'build:before'() { assertEncryptedNotes(projectRoot) },
    'build:manifest'(manifest) {
      // Nuxt prefetches dynamic entries even when the opt-in branch never ran.
      // Readers who stay on the web page don't need the 3D room or glass engine.
      for (const chunk of Object.values(manifest)) {
        const src = chunk.src?.replaceAll('\\', '/') || ''
        if (src.endsWith('vendor/liquidglass/liquid-glass.js') || src.includes('components/inkroom/') || src.includes('node_modules/three/')) {
          chunk.prefetch = false
          chunk.preload = false
        }
      }
    },
  },
  content: {
    experimental: { sqliteConnector: 'native' },
    build: {
      markdown: {
        highlight: {
          theme: { default: 'github-light', dark: 'github-dark' },
          langs: ['c', 'cpp', 'python', 'matlab', 'js', 'jsx', 'json', 'ts', 'tsx', 'vue', 'css', 'html', 'bash', 'md', 'mdc', 'yaml', 'diff'],
        },
        remarkPlugins: {
          'remark-math': {},
          [new URL('./scripts/lib/remark-code-diff.mjs', import.meta.url).href]: {},
        },
        rehypePlugins: {
          'rehype-katex': {},
          [new URL('./scripts/lib/rehype-equation-refs.mjs', import.meta.url).href]: {},
          [new URL('./scripts/lib/rehype-interactive-lab.mjs', import.meta.url).href]: {},
          [new URL('./scripts/lib/rehype-article-resources.mjs', import.meta.url).href]: {},
        },
      },
    },
  },
  runtimeConfig: {
    public: {
      siteUrl: 'http://localhost:3000',
    },
  },
  nitro: {
    hooks: {
      'prerender:generate'(route) {
        if (route.route !== '/404.html' || typeof route.contents !== 'string') return
        const base = ((globalThis as any)?.process?.env?.BASE_PATH || '/') as string
        const escape = (value: string) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
        // Nuxt's static 404 is a client fallback. Keep a way out without JS.
        const fallback = `<noscript><div class="site-shell"><main class="standard-page"><header class="page-intro"><p class="eyebrow">404 / PAGE NOT FOUND</p><h1>这一页不在这里。</h1><p>可以从首页、归档或搜索继续浏览。</p></header><p><a class="text-link" href="${escape(base)}">返回首页</a></p><p><a class="text-link" href="${escape(base)}archive/">浏览归档</a></p><p><a class="text-link" href="${escape(base)}search/">搜索文章与笔记</a></p></main></div></noscript>`
        route.contents = route.contents.replace('</body>', `${fallback}</body>`)
      },
    },
    prerender: {
      failOnError: true,
    },
  },
  app: {
    // GitHub Pages 子路径部署时由 Actions 注入 BASE_PATH（如 /仓库名/）；本地默认 '/'
    baseURL: (globalThis as any)?.process?.env?.BASE_PATH || '/',
    head: {
      script: [{ key: 'glass-first-paint', innerHTML: glassFirstPaint, tagPosition: 'head' }],
      htmlAttrs: {
        lang: 'zh-CN',
        /* 服务端使用深色出厂值。已启用正文漫光玻璃的访客在首次绘制前恢复卡片和底图，
           挂载后由 AppearancePanel 接管全部外观设置。 */
        'data-visual': 'modern',
        'data-background-tint': 'on',
        'data-material': DARK_DEFAULTS.contentMaterial,
        'data-nav-material': DARK_DEFAULTS.navMaterial,
        'data-dropdown-material': DARK_DEFAULTS.dropdownMaterial,
        'data-code-material': DARK_DEFAULTS.codeMaterial,
        'data-background': 'flat',
        'data-color-mode': 'dark',
      },
      titleTemplate: '%s · 纸上漫游',
      meta: [
        { name: 'description', content: '关于技术、生活与长期思考的个人博客。' },
        { name: 'theme-color', content: '#0a0d1b' },
        { name: 'color-scheme', content: 'light dark' },
      ],
    },
  },
  vite: {
    optimizeDeps: {
      include: ['zod/v4', 'html-to-image', 'katex', 'mermaid', 'three', 'three/examples/jsm/geometries/RoundedBoxGeometry.js'],
    },
    server: {
      // Git ignore does not protect Vite's /@fs endpoint, including phone-preview tunnels.
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.private/**'] },
      // Allow access over temporary tunnels (cloudflared / localtunnel / ngrok) for phone preview.
      // A leading dot matches the domain and all its subdomains.
      allowedHosts: ['.trycloudflare.com', '.loca.lt', '.ngrok-free.app', '.ngrok.io'],
    },
  },
  compatibilityDate: '2026-08-01',
})
