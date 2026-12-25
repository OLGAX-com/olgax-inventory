import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { enableManagerPreview } from './src/app/managerPreview.ts'

const apiProxy = {
  '/api': { target: 'http://127.0.0.1:5201', changeOrigin: true },
}

export default defineConfig(({ command, mode, isPreview }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const preview =
    process.env.NODE_ENV !== 'production' &&
    enableManagerPreview(
      command,
      mode,
      !!isPreview,
      env.VITE_APP_MODE,
      env.VITE_BRANCH_MANAGER_UI_PREVIEW,
    )
  return {
    define: { __AUREVIX_MANAGER_PREVIEW__: JSON.stringify(preview) },
    plugins: [react()],
    server: { proxy: apiProxy },
    preview: { allowedHosts: ['.trycloudflare.com'], proxy: apiProxy },
  }
})
