import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    // background.html: histórico e avisos com o painel fechado. dados.html: dados 3D na mesa.
    rolldownOptions: { input: ["index.html", "background.html", "dados.html"] },
  },
  server: {
    // O Owlbear Rodeo (https) precisa buscar o manifest.json do dev server.
    // O Vite restringe CORS por padrão, então liberamos as origens do Owlbear.
    cors: {
      origin: [/\.owlbear\.rodeo$/, 'https://owlbear.rodeo', 'https://www.owlbear.rodeo'],
    },
  },
})
