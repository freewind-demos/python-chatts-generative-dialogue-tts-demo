import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/** 与 package.json 里 `backend`、wait-on 保持一致 */
const DEV_API_PORT = 28491
/** 避免占用 5173 等常见端口 */
const DEV_WEB_PORT = 28492

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    open: true,
    port: DEV_WEB_PORT,
    strictPort: true,
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${DEV_API_PORT}`,
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'Server/static',
    emptyOutDir: true,
  },
})
