import { resolve } from 'node:path'
import { defineConfig } from 'vite'

export default defineConfig({
  root: 'src/web',
  publicDir: false, // model do server phục vụ từ public/models
  build: {
    outDir: '../../dist/web',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: {
        index: resolve(import.meta.dirname, 'src/web/index.html'),
        control: resolve(import.meta.dirname, 'src/web/control.html'),
      },
    },
  },
})
