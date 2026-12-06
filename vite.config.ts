import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Librerías grandes en archivos aparte: el navegador las guarda en caché
// y un deploy del CRM no obliga a bajarlas de nuevo.
const VENDOR: Record<string, string[]> = {
  react: ['react', 'react-dom', 'scheduler'],
  red: ['axios', 'socket.io-client', 'engine.io-client', 'socket.io-parser', 'engine.io-parser'],
  iconos: ['lucide-react'],
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          for (const [chunk, paquetes] of Object.entries(VENDOR)) {
            if (paquetes.some((p) => id.includes(`/node_modules/${p}/`) || id.includes(`\\node_modules\\${p}\\`))) return chunk
          }
          return undefined
        },
      },
    },
  },
})
