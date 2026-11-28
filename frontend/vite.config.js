import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The Go gateway has no CORS middleware, so in dev every backend call goes
// through /gw and Vite forwards it to the gateway (default :8080).
const target = process.env.GATEWAY_URL || 'http://localhost:8080'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/gw': { target, changeOrigin: true, rewrite: (p) => p.replace(/^\/gw/, '') } },
  },
})
