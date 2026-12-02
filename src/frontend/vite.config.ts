import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const apiProxy = {
  '/api': {
    target: 'http://127.0.0.1:5201',
    changeOrigin: true,
  },
}

export default defineConfig({
  plugins: [react()],

  server: {
    proxy: apiProxy,
  },

  preview: {
    allowedHosts: ['.trycloudflare.com'],
    proxy: apiProxy,
  },
})
