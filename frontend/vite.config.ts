import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig } from 'vitest/config'
import tailwindcss from '@tailwindcss/vite'

// Aspire inyecta la URL del backend; fuera de Aspire se usa la API local (5084).
// El frontend siempre llama a `/api` y Vite hace de proxy: así no dependemos de CORS
// ni de que el puerto del backend coincida con el que ve el navegador.
const apiTarget =
  process.env['services__webapi__http__0'] ||
  process.env['services__webapi__https__0'] ||
  'http://localhost:5084'

const proxy = {
  '/api': { target: apiTarget, changeOrigin: true, secure: false },
  '/openapi': { target: apiTarget, changeOrigin: true, secure: false },
  '/scalar': { target: apiTarget, changeOrigin: true, secure: false },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    babel({ presets: [reactCompilerPreset()] }),
  ],
  server: {
    port: Number(process.env.PORT) || 5173,
    proxy,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
  },
})
