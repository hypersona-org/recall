import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// BASE_PATH is set by the Pages workflow, so the app works at https://hypersona-org.github.io/recall/.
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [vue({ template: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('hypersona-') } } })],
  build: { target: 'es2022' },
})
